import { ISSUE_STATUSES, ROLES, SOCKET_EVENTS } from '../config/constants.js';
import { Issue } from '../models/Issue.js';
import { SLAConfiguration } from '../models/SLAConfiguration.js';
import { Task } from '../models/Task.js';
import { emitToDepartment, emitToIssue, emitToRoles, emitToUser } from '../sockets/socketServer.js';
import { notifyRoles, notifyUsers } from './notificationService.js';

const DEFAULT_SLA_HOURS = {
  CRITICAL: { responseHours: 2, resolutionHours: 12, warningThresholdPercent: 75 },
  HIGH: { responseHours: 4, resolutionHours: 24, warningThresholdPercent: 80 },
  MEDIUM: { responseHours: 12, resolutionHours: 72, warningThresholdPercent: 80 },
  LOW: { responseHours: 24, resolutionHours: 120, warningThresholdPercent: 85 },
};

export async function resolveSLAPolicy(priority, departmentId = null) {
  if (departmentId) {
    const deptPolicy = await SLAConfiguration.findOne({
      department: departmentId,
      priority,
      isActive: true,
    });
    if (deptPolicy) return deptPolicy;
  }

  const globalPolicy = await SLAConfiguration.findOne({
    department: null,
    priority,
    isActive: true,
  });
  if (globalPolicy) return globalPolicy;

  return DEFAULT_SLA_HOURS[priority] || DEFAULT_SLA_HOURS.MEDIUM;
}

export async function applySLAToIssue(issue, { save = true } = {}) {
  const policy = await resolveSLAPolicy(issue.priority, issue.assignedDepartment);
  const baseTime = issue.createdAt ? new Date(issue.createdAt).getTime() : Date.now();
  issue.slaResponseDeadline = new Date(baseTime + policy.responseHours * 60 * 60 * 1000);
  issue.slaDeadline = new Date(baseTime + policy.resolutionHours * 60 * 60 * 1000);
  issue.slaWarningThresholdPercent = policy.warningThresholdPercent || 80;

  if (save) {
    await issue.save();
  }
  return issue;
}

export async function runSLACheck(now = new Date()) {
  const activeStatuses = [
    ISSUE_STATUSES.SUBMITTED,
    ISSUE_STATUSES.UNDER_REVIEW,
    ISSUE_STATUSES.VERIFIED,
    ISSUE_STATUSES.ASSIGNED,
    ISSUE_STATUSES.ACCEPTED,
    ISSUE_STATUSES.IN_PROGRESS,
    ISSUE_STATUSES.REOPENED,
  ];

  const openIssues = await Issue.find({
    status: { $in: activeStatuses },
    slaDeadline: { $ne: null },
  });

  const summary = {
    checkedIssues: openIssues.length,
    warningsTriggered: 0,
    breachesTriggered: 0,
    taskDeadlinesWarned: 0,
  };

  for (const issue of openIssues) {
    const startMs = new Date(issue.createdAt).getTime();
    const deadlineMs = new Date(issue.slaDeadline).getTime();
    const nowMs = now.getTime();
    const totalWindow = Math.max(1, deadlineMs - startMs);
    const elapsedPercent = ((nowMs - startMs) / totalWindow) * 100;
    const warnThreshold = issue.slaWarningThresholdPercent || 80;

    if (nowMs >= deadlineMs) {
      if (!issue.slaBreachedAt) {
        issue.slaStatus = 'BREACHED';
        issue.slaBreachedAt = now;
        await issue.save();
        summary.breachesTriggered += 1;

        const payload = {
          issueId: issue._id,
          issueCode: issue.issueCode,
          title: issue.title,
          priority: issue.priority,
          slaDeadline: issue.slaDeadline,
        };

        emitToRoles([ROLES.MUNICIPAL_ADMIN, ROLES.SUPER_ADMIN], SOCKET_EVENTS.SLA_BREACHED, payload);
        if (issue.assignedDepartment) {
          emitToDepartment(issue.assignedDepartment, SOCKET_EVENTS.SLA_BREACHED, payload);
        }
        if (issue.assignedWorker) {
          emitToUser(issue.assignedWorker, SOCKET_EVENTS.SLA_BREACHED, payload);
        }
        emitToIssue(issue._id, SOCKET_EVENTS.SLA_BREACHED, payload);

        await notifyRoles(
          [ROLES.DEPARTMENT_ADMIN, ROLES.MUNICIPAL_ADMIN, ROLES.SUPER_ADMIN],
          {
            type: 'SLA_BREACHED',
            title: `SLA Breached: ${issue.issueCode}`,
            message: `Issue "${issue.title}" (${issue.priority}) has exceeded its SLA deadline.`,
            issue: issue._id,
            metadata: payload,
          },
          issue.assignedDepartment
        );

        if (issue.assignedWorker) {
          await notifyUsers([issue.assignedWorker], {
            type: 'SLA_BREACHED',
            title: `Task SLA Breached: ${issue.issueCode}`,
            message: `Assigned issue "${issue.title}" has breached its SLA deadline.`,
            issue: issue._id,
          });
        }
      }
    } else if (elapsedPercent >= warnThreshold && !issue.slaWarningSentAt) {
      issue.slaStatus = 'WARNING';
      issue.slaWarningSentAt = now;
      await issue.save();
      summary.warningsTriggered += 1;

      const payload = {
        issueId: issue._id,
        issueCode: issue.issueCode,
        title: issue.title,
        priority: issue.priority,
        slaDeadline: issue.slaDeadline,
        elapsedPercent: Math.round(elapsedPercent),
      };

      emitToRoles([ROLES.MUNICIPAL_ADMIN], SOCKET_EVENTS.SLA_WARNING, payload);
      if (issue.assignedDepartment) {
        emitToDepartment(issue.assignedDepartment, SOCKET_EVENTS.SLA_WARNING, payload);
      }
      if (issue.assignedWorker) {
        emitToUser(issue.assignedWorker, SOCKET_EVENTS.SLA_WARNING, payload);
      }

      await notifyRoles(
        [ROLES.DEPARTMENT_ADMIN, ROLES.MUNICIPAL_ADMIN],
        {
          type: 'SLA_WARNING',
          title: `SLA Warning: ${issue.issueCode}`,
          message: `Issue "${issue.title}" has reached ${Math.round(elapsedPercent)}% of its SLA window.`,
          issue: issue._id,
          metadata: payload,
        },
        issue.assignedDepartment
      );

      if (issue.assignedWorker) {
        await notifyUsers([issue.assignedWorker], {
          type: 'SLA_WARNING',
          title: `Deadline Approaching: ${issue.issueCode}`,
          message: `Assigned issue "${issue.title}" is nearing its SLA deadline.`,
          issue: issue._id,
        });
      }
    }
  }

  // Also check task deadlines approaching within 4 hours
  const soon = new Date(now.getTime() + 4 * 60 * 60 * 1000);
  const dueSoonTasks = await Task.find({
    status: { $in: ['ASSIGNED', 'ACCEPTED', 'IN_PROGRESS'] },
    deadline: { $ne: null, $lte: soon },
    deadlineWarningSentAt: null,
  }).populate('issue', 'issueCode title');

  for (const task of dueSoonTasks) {
    task.deadlineWarningSentAt = now;
    await task.save();
    summary.taskDeadlinesWarned += 1;

    await notifyUsers([task.assignedTo], {
      type: 'TASK_DEADLINE_WARNING',
      title: `Task Deadline Approaching`,
      message: `Task for ${task.issue?.issueCode || 'issue'} is due by ${new Date(task.deadline).toLocaleString()}.`,
      issue: task.issue?._id || null,
      task: task._id,
    });
  }

  return summary;
}
