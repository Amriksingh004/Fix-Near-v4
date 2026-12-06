import {
  ALLOWED_STATUS_TRANSITIONS,
  DUPLICATE_CLASSIFICATION,
  ISSUE_STATUSES,
  ROLES,
  SOCKET_EVENTS,
} from '../config/constants.js';
import { Comment } from '../models/Comment.js';
import { Department } from '../models/Department.js';
import { Issue } from '../models/Issue.js';
import { IssueCategory } from '../models/IssueCategory.js';
import { IssueHistory } from '../models/IssueHistory.js';
import { IssueReport } from '../models/IssueReport.js';
import { Vote } from '../models/Vote.js';
import { Ward } from '../models/Ward.js';
import { emitToDepartment, emitToIssue, emitToRoles, emitToUser } from '../sockets/socketServer.js';
import { ApiError } from '../utils/ApiError.js';
import { recordAuditLog } from './auditService.js';
import { detectDuplicateCandidates } from './duplicateService.js';
import { notifyRoles, notifyUsers } from './notificationService.js';
import {
  calculatePriorityMetrics,
  computeLocationRiskScore,
  getPriorityConfig,
  recalculateIssuePriority,
} from './priorityService.js';
import { applySLAToIssue } from './slaService.js';

async function generateIssueCode() {
  const year = new Date().getFullYear();
  const count = await Issue.countDocuments();
  const suffix = String(count + 1).padStart(5, '0');
  const random = Math.floor(100 + Math.random() * 900);
  return `FN-${year}-${suffix}-${random}`;
}

export async function recordIssueHistory({
  issueId,
  actorId = null,
  actorRole = 'SYSTEM',
  action,
  fromStatus = null,
  toStatus = null,
  remarks = '',
  metadata = {},
}) {
  return IssueHistory.create({
    issue: issueId,
    actor: actorId,
    actorRole,
    action,
    fromStatus,
    toStatus,
    remarks,
    metadata,
  });
}

export function assertValidTransition(fromStatus, toStatus) {
  if (fromStatus === toStatus) return;
  const allowed = ALLOWED_STATUS_TRANSITIONS[fromStatus] || [];
  if (!allowed.includes(toStatus)) {
    throw new ApiError(400, `Invalid status transition from ${fromStatus} to ${toStatus}`);
  }
}

async function resolveWardFromCoordinates(coordinates, explicitWardId = null) {
  if (explicitWardId) return explicitWardId;
  const nearestWard = await Ward.findOne({
    isActive: true,
    centerLocation: {
      $nearSphere: {
        $geometry: { type: 'Point', coordinates },
        $maxDistance: 25000,
      },
    },
  }).select('_id');
  return nearestWard?._id || null;
}

async function resolveDefaultDepartment(categoryName) {
  const cat = await IssueCategory.findOne({ name: categoryName }).select('defaultDepartment');
  if (cat?.defaultDepartment) return cat.defaultDepartment;
  const dept = await Department.findOne({ categories: categoryName, isActive: true }).select('_id');
  return dept?._id || null;
}

export async function createIssueService({ payload, files = [], user, ipAddress = '' }) {
  const coordinates = [Number(payload.longitude), Number(payload.latitude)];
  const wardId = await resolveWardFromCoordinates(coordinates, payload.ward || user.ward?._id || user.ward);
  const locationRiskScore = await computeLocationRiskScore({
    category: payload.category,
    wardId,
    explicitRiskScore: payload.locationRiskScore,
  });

  const config = await getPriorityConfig();
  const priorityMetrics = calculatePriorityMetrics({
    severity: payload.severity || 'MEDIUM',
    reportCount: 1,
    voteCount: 0,
    locationRiskScore,
    createdAt: new Date(),
    config,
  });

  const duplicateResult = await detectDuplicateCandidates({
    coordinates,
    category: payload.category,
    title: payload.title,
    description: payload.description,
    createdAt: new Date(),
  });

  const defaultDeptId = await resolveDefaultDepartment(payload.category);
  const issueCode = await generateIssueCode();

  const issue = new Issue({
    issueCode,
    title: payload.title,
    description: payload.description,
    category: payload.category,
    status: ISSUE_STATUSES.SUBMITTED,
    severity: payload.severity || 'MEDIUM',
    priority: priorityMetrics.priority,
    priorityScore: priorityMetrics.priorityScore,
    priorityBreakdown: priorityMetrics.priorityBreakdown,
    locationRiskScore,
    location: {
      type: 'Point',
      coordinates,
    },
    address: payload.address || '',
    ward: wardId,
    reportedBy: user._id,
    assignedDepartment: defaultDeptId,
    photos: files,
    duplicateClassification: duplicateResult.classification,
    highestDuplicateScore: duplicateResult.highestScore,
    duplicateCandidates: duplicateResult.candidates,
  });

  await applySLAToIssue(issue, { save: false });
  await issue.save();

  await IssueReport.create({
    issue: issue._id,
    reporter: user._id,
    title: issue.title,
    description: issue.description,
    category: issue.category,
    location: issue.location,
    address: issue.address,
    photos: files.map((f) => ({ url: f.url, filename: f.filename })),
    similarityScore: 100,
    isPrimary: true,
  });

  await recordIssueHistory({
    issueId: issue._id,
    actorId: user._id,
    actorRole: user.role,
    action: 'ISSUE_CREATED',
    fromStatus: null,
    toStatus: ISSUE_STATUSES.SUBMITTED,
    remarks: 'Issue submitted by citizen',
  });

  await recordAuditLog({
    actor: user._id,
    actorRole: user.role,
    action: 'ISSUE_CREATED',
    resourceType: 'Issue',
    resourceId: issue._id,
    details: { issueCode: issue.issueCode, category: issue.category, priority: issue.priority },
    ipAddress,
  });

  emitToRoles([ROLES.MUNICIPAL_ADMIN, ROLES.SUPER_ADMIN], SOCKET_EVENTS.ISSUE_CREATED, {
    issueId: issue._id,
    issueCode: issue.issueCode,
    title: issue.title,
    priority: issue.priority,
    category: issue.category,
  });

  if (issue.assignedDepartment) {
    emitToDepartment(issue.assignedDepartment, SOCKET_EVENTS.ISSUE_CREATED, {
      issueId: issue._id,
      issueCode: issue.issueCode,
      title: issue.title,
      priority: issue.priority,
    });
  }

  await notifyRoles(
    [ROLES.MUNICIPAL_ADMIN, ROLES.DEPARTMENT_ADMIN],
    {
      type: 'ISSUE_CREATED',
      title: `New Issue Reported: ${issue.issueCode}`,
      message: `${issue.title} (${issue.category}) — Priority: ${issue.priority}`,
      issue: issue._id,
    },
    issue.assignedDepartment
  );

  if (duplicateResult.classification !== DUPLICATE_CLASSIFICATION.SEPARATE) {
    const dupPayload = {
      issueId: issue._id,
      issueCode: issue.issueCode,
      classification: duplicateResult.classification,
      highestScore: duplicateResult.highestScore,
      candidateCount: duplicateResult.candidates.length,
    };
    emitToRoles([ROLES.MUNICIPAL_ADMIN, ROLES.DEPARTMENT_ADMIN], SOCKET_EVENTS.ISSUE_DUPLICATE_DETECTED, dupPayload);

    await notifyRoles(
      [ROLES.MUNICIPAL_ADMIN, ROLES.DEPARTMENT_ADMIN],
      {
        type: 'DUPLICATE_DETECTED',
        title: `Duplicate Candidate Flagged: ${issue.issueCode}`,
        message: `Similarity score ${duplicateResult.highestScore}% (${duplicateResult.classification}). Admin review required.`,
        issue: issue._id,
        metadata: dupPayload,
      },
      issue.assignedDepartment
    );
  }

  return Issue.findById(issue._id)
    .populate('reportedBy', 'name email role')
    .populate('assignedDepartment', 'name code')
    .populate('ward', 'name code zone');
}

export async function verifyIssueService({ issueId, approved, remarks, departmentId, severity, user, ipAddress }) {
  const issue = await Issue.findById(issueId);
  if (!issue) throw new ApiError(404, 'Issue not found');

  if (
    user.role === ROLES.DEPARTMENT_ADMIN &&
    issue.assignedDepartment &&
    String(issue.assignedDepartment) !== String(user.department?._id || user.department)
  ) {
    throw new ApiError(403, 'Department Admin can only verify issues in their own department');
  }

  const fromStatus = issue.status;
  const targetStatus = approved ? ISSUE_STATUSES.VERIFIED : ISSUE_STATUSES.REJECTED;
  assertValidTransition(fromStatus, targetStatus);

  issue.status = targetStatus;
  if (approved) {
    issue.verifiedAt = new Date();
    if (departmentId) {
      issue.assignedDepartment = departmentId;
    }
    if (severity) {
      issue.severity = severity;
    }
    await recalculateIssuePriority(issue, { save: false });
    await applySLAToIssue(issue, { save: false });
  } else {
    issue.rejectionReason = remarks || 'Rejected during verification';
  }

  await issue.save();

  await recordIssueHistory({
    issueId: issue._id,
    actorId: user._id,
    actorRole: user.role,
    action: approved ? 'ISSUE_VERIFIED' : 'ISSUE_REJECTED',
    fromStatus,
    toStatus: targetStatus,
    remarks,
  });

  await recordAuditLog({
    actor: user._id,
    actorRole: user.role,
    action: approved ? 'ISSUE_VERIFIED' : 'ISSUE_REJECTED',
    resourceType: 'Issue',
    resourceId: issue._id,
    details: { fromStatus, toStatus: targetStatus, remarks },
    ipAddress,
  });

  emitToIssue(issue._id, SOCKET_EVENTS.ISSUE_UPDATED, { issueId: issue._id, status: issue.status });
  await notifyUsers([issue.reportedBy], {
    type: 'ISSUE_UPDATED',
    title: `Issue ${issue.issueCode} ${approved ? 'Verified' : 'Rejected'}`,
    message: remarks || `Your issue status is now ${issue.status}.`,
    issue: issue._id,
  });

  return issue;
}

export async function assignDepartmentService({ issueId, departmentId, remarks, user, ipAddress }) {
  const issue = await Issue.findById(issueId);
  if (!issue) throw new ApiError(404, 'Issue not found');

  const department = await Department.findById(departmentId);
  if (!department || !department.isActive) {
    throw new ApiError(404, 'Target department not found or inactive');
  }

  const fromStatus = issue.status;
  if ([ISSUE_STATUSES.SUBMITTED, ISSUE_STATUSES.REOPENED].includes(fromStatus)) {
    assertValidTransition(fromStatus, ISSUE_STATUSES.UNDER_REVIEW);
    issue.status = ISSUE_STATUSES.UNDER_REVIEW;
  }

  issue.assignedDepartment = department._id;
  await applySLAToIssue(issue, { save: false });
  await issue.save();

  await recordIssueHistory({
    issueId: issue._id,
    actorId: user._id,
    actorRole: user.role,
    action: 'DEPARTMENT_ASSIGNED',
    fromStatus,
    toStatus: issue.status,
    remarks: remarks || `Assigned to ${department.name}`,
    metadata: { departmentId: department._id, departmentName: department.name },
  });

  await recordAuditLog({
    actor: user._id,
    actorRole: user.role,
    action: 'DEPARTMENT_ASSIGNED',
    resourceType: 'Issue',
    resourceId: issue._id,
    details: { departmentId: department._id, departmentName: department.name },
    ipAddress,
  });

  emitToDepartment(department._id, SOCKET_EVENTS.ISSUE_ASSIGNED, {
    issueId: issue._id,
    issueCode: issue.issueCode,
    departmentId: department._id,
  });
  emitToIssue(issue._id, SOCKET_EVENTS.ISSUE_UPDATED, {
    issueId: issue._id,
    assignedDepartment: department._id,
    status: issue.status,
  });

  await notifyRoles(
    [ROLES.DEPARTMENT_ADMIN],
    {
      type: 'ISSUE_ASSIGNED',
      title: `Issue Assigned to ${department.name}`,
      message: `${issue.issueCode}: ${issue.title} requires review and worker assignment.`,
      issue: issue._id,
    },
    department._id
  );

  return issue;
}

export async function updateIssueStatusService({ issueId, status, remarks, user, ipAddress }) {
  const issue = await Issue.findById(issueId);
  if (!issue) throw new ApiError(404, 'Issue not found');

  if (user.role === ROLES.FIELD_WORKER && status === ISSUE_STATUSES.CLOSED) {
    throw new ApiError(403, 'Field workers cannot directly close issues');
  }

  if (
    user.role === ROLES.DEPARTMENT_ADMIN &&
    String(issue.assignedDepartment) !== String(user.department?._id || user.department)
  ) {
    throw new ApiError(403, 'Unauthorized for issues outside your department');
  }

  const fromStatus = issue.status;
  assertValidTransition(fromStatus, status);

  issue.status = status;
  if (status === ISSUE_STATUSES.RESOLVED || status === ISSUE_STATUSES.CITIZEN_VERIFICATION) {
    issue.resolvedAt = new Date();
    issue.slaStatus = issue.slaBreachedAt ? 'BREACHED' : 'MET';
  }
  if (status === ISSUE_STATUSES.CLOSED) {
    issue.closedAt = new Date();
    issue.slaStatus = issue.slaBreachedAt ? 'BREACHED' : 'MET';
  }

  await issue.save();

  await recordIssueHistory({
    issueId: issue._id,
    actorId: user._id,
    actorRole: user.role,
    action: 'STATUS_UPDATED',
    fromStatus,
    toStatus: status,
    remarks,
  });

  await recordAuditLog({
    actor: user._id,
    actorRole: user.role,
    action: 'ISSUE_STATUS_UPDATED',
    resourceType: 'Issue',
    resourceId: issue._id,
    details: { fromStatus, toStatus: status, remarks },
    ipAddress,
  });

  emitToIssue(issue._id, SOCKET_EVENTS.ISSUE_UPDATED, { issueId: issue._id, status });
  await notifyUsers([issue.reportedBy], {
    type: 'ISSUE_UPDATED',
    title: `Issue ${issue.issueCode} Updated`,
    message: `Status changed from ${fromStatus} to ${status}.${remarks ? ` Note: ${remarks}` : ''}`,
    issue: issue._id,
  });

  return issue;
}

export async function citizenVerifyIssueService({ issueId, satisfied, remarks, user, ipAddress }) {
  const issue = await Issue.findById(issueId);
  if (!issue) throw new ApiError(404, 'Issue not found');

  if (String(issue.reportedBy) !== String(user._id) && user.role !== ROLES.SUPER_ADMIN) {
    throw new ApiError(403, 'Only the reporting citizen can verify resolution');
  }

  if (![ISSUE_STATUSES.RESOLVED, ISSUE_STATUSES.CITIZEN_VERIFICATION].includes(issue.status)) {
    throw new ApiError(400, 'Issue is not awaiting citizen verification');
  }

  const fromStatus = issue.status;
  const targetStatus = satisfied ? ISSUE_STATUSES.CLOSED : ISSUE_STATUSES.REOPENED;
  assertValidTransition(fromStatus, targetStatus);

  issue.status = targetStatus;
  issue.citizenVerificationRemarks = remarks || '';
  if (satisfied) {
    issue.closedAt = new Date();
    issue.slaStatus = issue.slaBreachedAt ? 'BREACHED' : 'MET';
  } else {
    issue.reopenCount += 1;
    issue.reopenReason = remarks || 'Citizen marked issue as unresolved';
  }

  await issue.save();

  await recordIssueHistory({
    issueId: issue._id,
    actorId: user._id,
    actorRole: user.role,
    action: satisfied ? 'CITIZEN_VERIFIED_CLOSED' : 'CITIZEN_REOPENED',
    fromStatus,
    toStatus: targetStatus,
    remarks,
  });

  await recordAuditLog({
    actor: user._id,
    actorRole: user.role,
    action: satisfied ? 'ISSUE_CLOSED' : 'ISSUE_REOPENED',
    resourceType: 'Issue',
    resourceId: issue._id,
    details: { remarks },
    ipAddress,
  });

  emitToIssue(issue._id, SOCKET_EVENTS.ISSUE_UPDATED, { issueId: issue._id, status: targetStatus });
  if (issue.assignedDepartment) {
    emitToDepartment(issue.assignedDepartment, SOCKET_EVENTS.ISSUE_UPDATED, {
      issueId: issue._id,
      status: targetStatus,
    });
  }

  await notifyRoles(
    [ROLES.DEPARTMENT_ADMIN, ROLES.MUNICIPAL_ADMIN],
    {
      type: satisfied ? 'ISSUE_CLOSED' : 'ISSUE_REOPENED',
      title: `Issue ${issue.issueCode} ${satisfied ? 'Closed by Citizen' : 'Reopened by Citizen'}`,
      message: remarks || `Citizen marked resolution as ${satisfied ? 'verified' : 'unsatisfactory'}.`,
      issue: issue._id,
    },
    issue.assignedDepartment
  );

  return issue;
}

export async function reopenIssueService({ issueId, reason, user, ipAddress }) {
  const issue = await Issue.findById(issueId);
  if (!issue) throw new ApiError(404, 'Issue not found');

  const isOwner = String(issue.reportedBy) === String(user._id);
  const isAdmin = [ROLES.MUNICIPAL_ADMIN, ROLES.SUPER_ADMIN, ROLES.DEPARTMENT_ADMIN].includes(user.role);
  if (!isOwner && !isAdmin) {
    throw new ApiError(403, 'Not authorized to reopen this issue');
  }

  const fromStatus = issue.status;
  assertValidTransition(fromStatus, ISSUE_STATUSES.REOPENED);

  issue.status = ISSUE_STATUSES.REOPENED;
  issue.reopenCount += 1;
  issue.reopenReason = reason;
  issue.closedAt = null;
  await recalculateIssuePriority(issue, { save: false });
  await issue.save();

  await recordIssueHistory({
    issueId: issue._id,
    actorId: user._id,
    actorRole: user.role,
    action: 'ISSUE_REOPENED',
    fromStatus,
    toStatus: ISSUE_STATUSES.REOPENED,
    remarks: reason,
  });

  await recordAuditLog({
    actor: user._id,
    actorRole: user.role,
    action: 'ISSUE_REOPENED',
    resourceType: 'Issue',
    resourceId: issue._id,
    details: { reason, reopenCount: issue.reopenCount },
    ipAddress,
  });

  emitToIssue(issue._id, SOCKET_EVENTS.ISSUE_UPDATED, {
    issueId: issue._id,
    status: ISSUE_STATUSES.REOPENED,
  });

  await notifyRoles(
    [ROLES.DEPARTMENT_ADMIN, ROLES.MUNICIPAL_ADMIN],
    {
      type: 'ISSUE_REOPENED',
      title: `Issue Reopened: ${issue.issueCode}`,
      message: `Reason: ${reason}`,
      issue: issue._id,
    },
    issue.assignedDepartment
  );

  return issue;
}

export async function linkDuplicateService({ issueId, parentIssueId, user, ipAddress }) {
  if (String(issueId) === String(parentIssueId)) {
    throw new ApiError(400, 'Cannot link an issue to itself');
  }

  const [duplicateIssue, parentIssue] = await Promise.all([
    Issue.findById(issueId),
    Issue.findById(parentIssueId),
  ]);

  if (!duplicateIssue || !parentIssue) {
    throw new ApiError(404, 'Issue or parent issue not found');
  }

  duplicateIssue.linkedParentIssue = parentIssue._id;
  duplicateIssue.status = ISSUE_STATUSES.CLOSED;
  duplicateIssue.closedAt = new Date();
  for (const cand of duplicateIssue.duplicateCandidates) {
    if (String(cand.candidateIssue) === String(parentIssue._id)) {
      cand.reviewStatus = 'LINKED';
      cand.reviewedBy = user._id;
      cand.reviewedAt = new Date();
    }
  }
  await duplicateIssue.save();

  if (!parentIssue.linkedDuplicates.some((id) => String(id) === String(duplicateIssue._id))) {
    parentIssue.linkedDuplicates.push(duplicateIssue._id);
    parentIssue.reportCount += 1;
  }
  await recalculateIssuePriority(parentIssue, { save: true });

  await IssueReport.create({
    issue: parentIssue._id,
    reporter: duplicateIssue.reportedBy,
    title: duplicateIssue.title,
    description: duplicateIssue.description,
    category: duplicateIssue.category,
    location: duplicateIssue.location,
    address: duplicateIssue.address,
    photos: duplicateIssue.photos.map((p) => ({ url: p.url, filename: p.filename })),
    similarityScore: duplicateIssue.highestDuplicateScore || 85,
    isPrimary: false,
  });

  await recordIssueHistory({
    issueId: duplicateIssue._id,
    actorId: user._id,
    actorRole: user.role,
    action: 'LINKED_AS_DUPLICATE',
    fromStatus: duplicateIssue.status,
    toStatus: ISSUE_STATUSES.CLOSED,
    remarks: `Linked to parent issue ${parentIssue.issueCode}`,
  });

  await recordIssueHistory({
    issueId: parentIssue._id,
    actorId: user._id,
    actorRole: user.role,
    action: 'DUPLICATE_REPORT_MERGED',
    remarks: `Linked duplicate ${duplicateIssue.issueCode}; reportCount=${parentIssue.reportCount}`,
  });

  await recordAuditLog({
    actor: user._id,
    actorRole: user.role,
    action: 'DUPLICATE_LINKED',
    resourceType: 'Issue',
    resourceId: duplicateIssue._id,
    details: { parentIssueId: parentIssue._id, parentIssueCode: parentIssue.issueCode },
    ipAddress,
  });

  await notifyUsers([duplicateIssue.reportedBy], {
    type: 'DUPLICATE_LINKED',
    title: `Report Linked to ${parentIssue.issueCode}`,
    message: `Your report ${duplicateIssue.issueCode} was linked to existing issue ${parentIssue.issueCode} to boost its priority.`,
    issue: parentIssue._id,
  });

  return { duplicateIssue, parentIssue };
}

export async function separateDuplicateService({ issueId, candidateIssueId, user, ipAddress }) {
  const issue = await Issue.findById(issueId);
  if (!issue) throw new ApiError(404, 'Issue not found');

  let updated = false;
  for (const cand of issue.duplicateCandidates) {
    if (String(cand.candidateIssue) === String(candidateIssueId)) {
      cand.reviewStatus = 'SEPARATED';
      cand.reviewedBy = user._id;
      cand.reviewedAt = new Date();
      updated = true;
    }
  }
  if (!updated) {
    throw new ApiError(404, 'Duplicate candidate not found on this issue');
  }

  const hasPending = issue.duplicateCandidates.some((c) => c.reviewStatus === 'PENDING');
  if (!hasPending) {
    issue.duplicateClassification = DUPLICATE_CLASSIFICATION.SEPARATE;
  }

  await issue.save();

  await recordAuditLog({
    actor: user._id,
    actorRole: user.role,
    action: 'DUPLICATE_SEPARATED',
    resourceType: 'Issue',
    resourceId: issue._id,
    details: { candidateIssueId },
    ipAddress,
  });

  return issue;
}

export async function toggleVoteService({ issueId, user }) {
  const issue = await Issue.findById(issueId);
  if (!issue) throw new ApiError(404, 'Issue not found');

  const existing = await Vote.findOne({ issue: issue._id, user: user._id });
  let voted;
  if (existing) {
    await existing.deleteOne();
    voted = false;
  } else {
    await Vote.create({ issue: issue._id, user: user._id });
    voted = true;
  }

  const voteCount = await Vote.countDocuments({ issue: issue._id });
  issue.voteCount = voteCount;
  await recalculateIssuePriority(issue, { save: true });

  emitToIssue(issue._id, SOCKET_EVENTS.ISSUE_UPDATED, {
    issueId: issue._id,
    voteCount: issue.voteCount,
    priority: issue.priority,
    priorityScore: issue.priorityScore,
  });

  return { voted, voteCount, priority: issue.priority, priorityScore: issue.priorityScore };
}

export async function addCommentService({ issueId, content, isInternal = false, user }) {
  const issue = await Issue.findById(issueId);
  if (!issue) throw new ApiError(404, 'Issue not found');

  const internalAllowed = user.role !== ROLES.CITIZEN;
  const comment = await Comment.create({
    issue: issue._id,
    author: user._id,
    content,
    isInternal: internalAllowed ? Boolean(isInternal) : false,
  });

  issue.commentCount = await Comment.countDocuments({ issue: issue._id });
  await issue.save();

  await comment.populate('author', 'name role');

  if (String(issue.reportedBy) !== String(user._id) && !comment.isInternal) {
    await notifyUsers([issue.reportedBy], {
      type: 'NEW_COMMENT',
      title: `New Comment on ${issue.issueCode}`,
      message: `${user.name}: ${content.slice(0, 120)}`,
      issue: issue._id,
    });
  }

  return comment;
}
