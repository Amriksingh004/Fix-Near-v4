import { ISSUE_STATUSES, ROLES, SOCKET_EVENTS } from '../config/constants.js';
import { Issue } from '../models/Issue.js';
import { Task } from '../models/Task.js';
import { User } from '../models/User.js';
import { emitToDepartment, emitToIssue, emitToUser } from '../sockets/socketServer.js';
import { ApiError } from '../utils/ApiError.js';
import { recordAuditLog } from './auditService.js';
import { assertValidTransition, recordIssueHistory } from './issueService.js';
import { notifyRoles, notifyUsers } from './notificationService.js';

export async function createTaskService({ issueId, assignedTo, instructions, deadline, user, ipAddress }) {
  const [issue, worker] = await Promise.all([
    Issue.findById(issueId),
    User.findById(assignedTo),
  ]);

  if (!issue) throw new ApiError(404, 'Issue not found');
  if (!worker || worker.role !== ROLES.FIELD_WORKER || !worker.isActive) {
    throw new ApiError(400, 'Target assignee must be an active field worker');
  }

  const departmentId = issue.assignedDepartment || worker.department;
  if (!departmentId) {
    throw new ApiError(400, 'Issue must be assigned to a department before assigning a worker');
  }

  if (user.role === ROLES.DEPARTMENT_ADMIN) {
    const adminDeptId = String(user.department?._id || user.department);
    if (String(departmentId) !== adminDeptId) {
      throw new ApiError(403, 'Department Admin can only assign tasks within their department');
    }
    if (worker.department && String(worker.department) !== adminDeptId) {
      throw new ApiError(403, 'Worker belongs to a different department');
    }
  }

  const fromStatus = issue.status;
  if ([ISSUE_STATUSES.SUBMITTED, ISSUE_STATUSES.UNDER_REVIEW, ISSUE_STATUSES.REOPENED].includes(fromStatus)) {
    issue.status = ISSUE_STATUSES.VERIFIED;
    issue.verifiedAt = issue.verifiedAt || new Date();
  }
  assertValidTransition(issue.status, ISSUE_STATUSES.ASSIGNED);

  const task = await Task.create({
    issue: issue._id,
    department: departmentId,
    assignedTo: worker._id,
    assignedBy: user._id,
    status: 'ASSIGNED',
    instructions: instructions || '',
    deadline: deadline ? new Date(deadline) : issue.slaDeadline,
  });

  issue.status = ISSUE_STATUSES.ASSIGNED;
  issue.assignedDepartment = departmentId;
  issue.assignedWorker = worker._id;
  await issue.save();

  await recordIssueHistory({
    issueId: issue._id,
    actorId: user._id,
    actorRole: user.role,
    action: 'TASK_ASSIGNED',
    fromStatus,
    toStatus: ISSUE_STATUSES.ASSIGNED,
    remarks: `Assigned to field worker ${worker.name}`,
    metadata: { taskId: task._id, workerId: worker._id },
  });

  await recordAuditLog({
    actor: user._id,
    actorRole: user.role,
    action: 'TASK_ASSIGNED',
    resourceType: 'Task',
    resourceId: task._id,
    details: { issueCode: issue.issueCode, workerId: worker._id },
    ipAddress,
  });

  emitToUser(worker._id, SOCKET_EVENTS.TASK_ASSIGNED, {
    taskId: task._id,
    issueId: issue._id,
    issueCode: issue.issueCode,
    title: issue.title,
  });
  emitToIssue(issue._id, SOCKET_EVENTS.ISSUE_UPDATED, {
    issueId: issue._id,
    status: ISSUE_STATUSES.ASSIGNED,
    assignedWorker: worker._id,
  });

  await notifyUsers([worker._id], {
    type: 'TASK_ASSIGNED',
    title: `New Task Assigned: ${issue.issueCode}`,
    message: `${issue.title} — Priority: ${issue.priority}`,
    issue: issue._id,
    task: task._id,
  });

  await notifyUsers([issue.reportedBy], {
    type: 'ISSUE_ASSIGNED',
    title: `Worker Assigned: ${issue.issueCode}`,
    message: `A field worker has been assigned to resolve your issue.`,
    issue: issue._id,
  });

  return Task.findById(task._id)
    .populate('issue', 'issueCode title category priority status address location slaDeadline')
    .populate('assignedTo', 'name email phone')
    .populate('department', 'name code');
}

export async function acceptTaskService({ taskId, user, ipAddress }) {
  const task = await Task.findById(taskId);
  if (!task) throw new ApiError(404, 'Task not found');
  if (String(task.assignedTo) !== String(user._id)) {
    throw new ApiError(403, 'You can only accept tasks assigned to you');
  }
  if (task.status !== 'ASSIGNED') {
    throw new ApiError(400, 'Task is not in ASSIGNED state');
  }

  const issue = await Issue.findById(task.issue);
  if (!issue) throw new ApiError(404, 'Related issue not found');

  const fromStatus = issue.status;
  assertValidTransition(fromStatus, ISSUE_STATUSES.ACCEPTED);

  task.status = 'ACCEPTED';
  task.acceptedAt = new Date();
  await task.save();

  issue.status = ISSUE_STATUSES.ACCEPTED;
  await issue.save();

  await recordIssueHistory({
    issueId: issue._id,
    actorId: user._id,
    actorRole: user.role,
    action: 'TASK_ACCEPTED',
    fromStatus,
    toStatus: ISSUE_STATUSES.ACCEPTED,
    remarks: `Accepted by ${user.name}`,
  });

  await recordAuditLog({
    actor: user._id,
    actorRole: user.role,
    action: 'TASK_ACCEPTED',
    resourceType: 'Task',
    resourceId: task._id,
    ipAddress,
  });

  emitToDepartment(task.department, SOCKET_EVENTS.TASK_ACCEPTED, {
    taskId: task._id,
    issueId: issue._id,
    issueCode: issue.issueCode,
  });

  await notifyRoles(
    [ROLES.DEPARTMENT_ADMIN],
    {
      type: 'TASK_ACCEPTED',
      title: `Task Accepted: ${issue.issueCode}`,
      message: `${user.name} accepted the task.`,
      issue: issue._id,
      task: task._id,
    },
    task.department
  );

  return task;
}

export async function rejectTaskService({ taskId, reason, user, ipAddress }) {
  const task = await Task.findById(taskId);
  if (!task) throw new ApiError(404, 'Task not found');
  if (String(task.assignedTo) !== String(user._id)) {
    throw new ApiError(403, 'You can only reject tasks assigned to you');
  }
  if (!['ASSIGNED', 'ACCEPTED'].includes(task.status)) {
    throw new ApiError(400, 'Task cannot be rejected in its current state');
  }

  const issue = await Issue.findById(task.issue);
  if (!issue) throw new ApiError(404, 'Related issue not found');

  const fromStatus = issue.status;
  task.status = 'REJECTED';
  task.rejectedAt = new Date();
  task.rejectionReason = reason;
  await task.save();

  issue.status = ISSUE_STATUSES.UNDER_REVIEW;
  issue.assignedWorker = null;
  await issue.save();

  await recordIssueHistory({
    issueId: issue._id,
    actorId: user._id,
    actorRole: user.role,
    action: 'TASK_REJECTED',
    fromStatus,
    toStatus: ISSUE_STATUSES.UNDER_REVIEW,
    remarks: reason,
  });

  await recordAuditLog({
    actor: user._id,
    actorRole: user.role,
    action: 'TASK_REJECTED',
    resourceType: 'Task',
    resourceId: task._id,
    details: { reason },
    ipAddress,
  });

  await notifyRoles(
    [ROLES.DEPARTMENT_ADMIN],
    {
      type: 'TASK_REJECTED',
      title: `Task Rejected: ${issue.issueCode}`,
      message: `${user.name} rejected the task: ${reason}`,
      issue: issue._id,
      task: task._id,
    },
    task.department
  );

  return task;
}

export async function updateTaskProgressService({
  taskId,
  message,
  progressPercent,
  beforeFiles = [],
  user,
  ipAddress,
}) {
  const task = await Task.findById(taskId);
  if (!task) throw new ApiError(404, 'Task not found');
  if (String(task.assignedTo) !== String(user._id)) {
    throw new ApiError(403, 'You can only update your own tasks');
  }
  if (!['ACCEPTED', 'IN_PROGRESS'].includes(task.status)) {
    throw new ApiError(400, 'Task must be ACCEPTED or IN_PROGRESS to post progress');
  }

  const issue = await Issue.findById(task.issue);
  if (!issue) throw new ApiError(404, 'Related issue not found');

  const fromStatus = issue.status;
  if (task.status === 'ACCEPTED') {
    assertValidTransition(fromStatus, ISSUE_STATUSES.IN_PROGRESS);
    task.status = 'IN_PROGRESS';
    task.startedAt = new Date();
    issue.status = ISSUE_STATUSES.IN_PROGRESS;
  }

  if (beforeFiles.length > 0) {
    task.beforePhotos.push(...beforeFiles);
    issue.beforePhotos.push(...beforeFiles);
  }

  task.progressUpdates.push({
    message,
    progressPercent: Number(progressPercent) || 50,
    updatedBy: user._id,
    updatedAt: new Date(),
  });

  await task.save();
  await issue.save();

  await recordIssueHistory({
    issueId: issue._id,
    actorId: user._id,
    actorRole: user.role,
    action: 'WORK_PROGRESS_UPDATED',
    fromStatus,
    toStatus: issue.status,
    remarks: message,
  });

  await recordAuditLog({
    actor: user._id,
    actorRole: user.role,
    action: 'TASK_PROGRESS_UPDATED',
    resourceType: 'Task',
    resourceId: task._id,
    details: { progressPercent, message },
    ipAddress,
  });

  emitToIssue(issue._id, SOCKET_EVENTS.ISSUE_UPDATED, {
    issueId: issue._id,
    status: issue.status,
  });

  await notifyUsers([issue.reportedBy], {
    type: 'ISSUE_UPDATED',
    title: `Work In Progress: ${issue.issueCode}`,
    message,
    issue: issue._id,
  });

  return task;
}

export async function completeTaskService({
  taskId,
  repairRemarks,
  afterFiles = [],
  user,
  ipAddress,
}) {
  const task = await Task.findById(taskId);
  if (!task) throw new ApiError(404, 'Task not found');
  if (String(task.assignedTo) !== String(user._id)) {
    throw new ApiError(403, 'You can only complete tasks assigned to you');
  }
  if (!['ACCEPTED', 'IN_PROGRESS'].includes(task.status)) {
    throw new ApiError(400, 'Task must be ACCEPTED or IN_PROGRESS to complete');
  }

  const issue = await Issue.findById(task.issue);
  if (!issue) throw new ApiError(404, 'Related issue not found');

  const fromStatus = issue.status;
  // Move issue to CITIZEN_VERIFICATION (field workers cannot directly close issues)
  if (fromStatus === ISSUE_STATUSES.ACCEPTED) {
    assertValidTransition(fromStatus, ISSUE_STATUSES.IN_PROGRESS);
    issue.status = ISSUE_STATUSES.IN_PROGRESS;
  }
  assertValidTransition(issue.status, ISSUE_STATUSES.CITIZEN_VERIFICATION);

  task.status = 'COMPLETED';
  task.completedAt = new Date();
  task.repairRemarks = repairRemarks;
  if (afterFiles.length > 0) {
    task.afterPhotos.push(...afterFiles);
    issue.afterPhotos.push(...afterFiles);
  }
  await task.save();

  issue.status = ISSUE_STATUSES.CITIZEN_VERIFICATION;
  issue.resolutionRemarks = repairRemarks;
  issue.resolvedAt = new Date();
  issue.slaStatus = issue.slaBreachedAt ? 'BREACHED' : 'MET';
  await issue.save();

  await recordIssueHistory({
    issueId: issue._id,
    actorId: user._id,
    actorRole: user.role,
    action: 'TASK_COMPLETED',
    fromStatus,
    toStatus: ISSUE_STATUSES.CITIZEN_VERIFICATION,
    remarks: repairRemarks,
  });

  await recordAuditLog({
    actor: user._id,
    actorRole: user.role,
    action: 'TASK_COMPLETED',
    resourceType: 'Task',
    resourceId: task._id,
    details: { repairRemarks },
    ipAddress,
  });

  emitToDepartment(task.department, SOCKET_EVENTS.TASK_COMPLETED, {
    taskId: task._id,
    issueId: issue._id,
    issueCode: issue.issueCode,
  });
  emitToIssue(issue._id, SOCKET_EVENTS.ISSUE_UPDATED, {
    issueId: issue._id,
    status: ISSUE_STATUSES.CITIZEN_VERIFICATION,
  });

  await notifyUsers([issue.reportedBy], {
    type: 'CITIZEN_VERIFICATION_NEEDED',
    title: `Repair Completed: ${issue.issueCode}`,
    message: `Please inspect the repair and verify resolution or reopen if unresolved.`,
    issue: issue._id,
    task: task._id,
  });

  await notifyRoles(
    [ROLES.DEPARTMENT_ADMIN],
    {
      type: 'TASK_COMPLETED',
      title: `Task Completed: ${issue.issueCode}`,
      message: `${user.name} completed repair: ${repairRemarks}`,
      issue: issue._id,
      task: task._id,
    },
    task.department
  );

  return { task, issue };
}
