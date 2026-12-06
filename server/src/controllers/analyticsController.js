import { ISSUE_STATUSES, ROLES } from '../config/constants.js';
import { AuditLog } from '../models/AuditLog.js';
import { Department } from '../models/Department.js';
import { Issue } from '../models/Issue.js';
import { Task } from '../models/Task.js';
import { User } from '../models/User.js';
import { Ward } from '../models/Ward.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const RESOLVED_STATUSES = [
  ISSUE_STATUSES.RESOLVED,
  ISSUE_STATUSES.CITIZEN_VERIFICATION,
  ISSUE_STATUSES.CLOSED,
];

const OPEN_STATUSES = [
  ISSUE_STATUSES.SUBMITTED,
  ISSUE_STATUSES.UNDER_REVIEW,
  ISSUE_STATUSES.VERIFIED,
  ISSUE_STATUSES.ASSIGNED,
  ISSUE_STATUSES.ACCEPTED,
  ISSUE_STATUSES.IN_PROGRESS,
  ISSUE_STATUSES.REOPENED,
];

async function computeSummaryMetrics(matchFilter = {}) {
  const [
    total,
    resolved,
    pending,
    inProgress,
    critical,
    overdue,
    avgResolutionAgg,
    byCategory,
    byPriority,
    byStatus,
  ] = await Promise.all([
    Issue.countDocuments(matchFilter),
    Issue.countDocuments({ ...matchFilter, status: { $in: RESOLVED_STATUSES } }),
    Issue.countDocuments({
      ...matchFilter,
      status: { $in: [ISSUE_STATUSES.SUBMITTED, ISSUE_STATUSES.UNDER_REVIEW, ISSUE_STATUSES.VERIFIED, ISSUE_STATUSES.REOPENED] },
    }),
    Issue.countDocuments({
      ...matchFilter,
      status: { $in: [ISSUE_STATUSES.ASSIGNED, ISSUE_STATUSES.ACCEPTED, ISSUE_STATUSES.IN_PROGRESS] },
    }),
    Issue.countDocuments({ ...matchFilter, priority: 'CRITICAL', status: { $in: OPEN_STATUSES } }),
    Issue.countDocuments({
      ...matchFilter,
      status: { $in: OPEN_STATUSES },
      $or: [{ slaStatus: 'BREACHED' }, { slaDeadline: { $lt: new Date() } }],
    }),
    Issue.aggregate([
      { $match: { ...matchFilter, resolvedAt: { $ne: null } } },
      {
        $project: {
          resolutionHours: {
            $divide: [{ $subtract: ['$resolvedAt', '$createdAt'] }, 1000 * 60 * 60],
          },
        },
      },
      { $group: { _id: null, avgHours: { $avg: '$resolutionHours' } } },
    ]),
    Issue.aggregate([
      { $match: matchFilter },
      { $group: { _id: '$category', count: { $sum: 1 } } },
      { $project: { _id: 0, category: '$_id', count: 1 } },
      { $sort: { count: -1 } },
    ]),
    Issue.aggregate([
      { $match: matchFilter },
      { $group: { _id: '$priority', count: { $sum: 1 } } },
      { $project: { _id: 0, priority: '$_id', count: 1 } },
    ]),
    Issue.aggregate([
      { $match: matchFilter },
      { $group: { _id: '$status', count: { $sum: 1 } } },
      { $project: { _id: 0, status: '$_id', count: 1 } },
    ]),
  ]);

  const avgResolutionHours = avgResolutionAgg[0]?.avgHours
    ? Math.round(avgResolutionAgg[0].avgHours * 10) / 10
    : 0;

  return {
    total,
    resolved,
    pending,
    inProgress,
    critical,
    overdue,
    avgResolutionHours,
    byCategory,
    byPriority,
    byStatus,
  };
}

async function computeDepartmentAndWardPerformance() {
  const [departments, wards, deptAgg, wardAgg] = await Promise.all([
    Department.find({ isActive: true }).select('name code'),
    Ward.find({ isActive: true }).select('name code zone'),
    Issue.aggregate([
      { $match: { assignedDepartment: { $ne: null } } },
      {
        $group: {
          _id: '$assignedDepartment',
          total: { $sum: 1 },
          resolved: {
            $sum: { $cond: [{ $in: ['$status', RESOLVED_STATUSES] }, 1, 0] },
          },
          overdue: {
            $sum: { $cond: [{ $eq: ['$slaStatus', 'BREACHED'] }, 1, 0] },
          },
        },
      },
    ]),
    Issue.aggregate([
      { $match: { ward: { $ne: null } } },
      {
        $group: {
          _id: '$ward',
          total: { $sum: 1 },
          resolved: {
            $sum: { $cond: [{ $in: ['$status', RESOLVED_STATUSES] }, 1, 0] },
          },
          pending: {
            $sum: { $cond: [{ $in: ['$status', OPEN_STATUSES] }, 1, 0] },
          },
        },
      },
    ]),
  ]);

  const deptMap = new Map(deptAgg.map((d) => [String(d._id), d]));
  const wardMap = new Map(wardAgg.map((w) => [String(w._id), w]));

  const departmentPerformance = departments.map((d) => {
    const stat = deptMap.get(String(d._id)) || { total: 0, resolved: 0, overdue: 0 };
    const resolutionRate = stat.total ? Math.round((stat.resolved / stat.total) * 100) : 0;
    return {
      departmentId: d._id,
      name: d.name,
      code: d.code,
      total: stat.total,
      resolved: stat.resolved,
      overdue: stat.overdue,
      resolutionRate,
    };
  });

  const wardPerformance = wards.map((w) => {
    const stat = wardMap.get(String(w._id)) || { total: 0, resolved: 0, pending: 0 };
    const resolutionRate = stat.total ? Math.round((stat.resolved / stat.total) * 100) : 0;
    return {
      wardId: w._id,
      name: w.name,
      code: w.code,
      zone: w.zone,
      total: stat.total,
      resolved: stat.resolved,
      pending: stat.pending,
      resolutionRate,
    };
  });

  return { departmentPerformance, wardPerformance };
}

async function computeTrends(days = 14) {
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const [reportedAgg, resolvedAgg] = await Promise.all([
    Issue.aggregate([
      { $match: { createdAt: { $gte: since } } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
          reported: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]),
    Issue.aggregate([
      { $match: { resolvedAt: { $gte: since } } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$resolvedAt' } },
          resolved: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]),
  ]);

  const map = new Map();
  for (const r of reportedAgg) {
    map.set(r._id, { date: r._id, reported: r.reported, resolved: 0 });
  }
  for (const r of resolvedAgg) {
    const existing = map.get(r._id) || { date: r._id, reported: 0, resolved: 0 };
    existing.resolved = r.resolved;
    map.set(r._id, existing);
  }
  return Array.from(map.values()).sort((a, b) => a.date.localeCompare(b.date));
}

export const getPublicAnalytics = asyncHandler(async (_req, res) => {
  const [summary, perf, trends, mapIssues] = await Promise.all([
    computeSummaryMetrics({}),
    computeDepartmentAndWardPerformance(),
    computeTrends(14),
    // Strictly omit private citizen data (reportedBy, phone, email)
    Issue.find({ status: { $ne: ISSUE_STATUSES.REJECTED } })
      .sort({ createdAt: -1 })
      .limit(150)
      .select('issueCode title category status priority location address createdAt resolvedAt ward assignedDepartment')
      .populate('ward', 'name code')
      .populate('assignedDepartment', 'name code'),
  ]);

  return sendSuccess(res, {
    data: {
      summary,
      ...perf,
      trends,
      mapIssues,
    },
  });
});

export const getCitizenAnalytics = asyncHandler(async (req, res) => {
  const summary = await computeSummaryMetrics({ reportedBy: req.user._id });
  return sendSuccess(res, { data: { summary } });
});

export const getDepartmentAnalytics = asyncHandler(async (req, res) => {
  const deptId = req.user.role === ROLES.DEPARTMENT_ADMIN
    ? req.user.department?._id || req.user.department
    : req.query.departmentId;

  const match = deptId ? { assignedDepartment: deptId } : {};
  const [summary, taskStats, workerCount] = await Promise.all([
    computeSummaryMetrics(match),
    Task.aggregate([
      { $match: deptId ? { department: deptId } : {} },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    User.countDocuments({
      role: ROLES.FIELD_WORKER,
      isActive: true,
      ...(deptId ? { department: deptId } : {}),
    }),
  ]);

  return sendSuccess(res, {
    data: {
      summary,
      workerCount,
      taskStats: Object.fromEntries(taskStats.map((t) => [t._id, t.count])),
    },
  });
});

export const getMunicipalAnalytics = asyncHandler(async (_req, res) => {
  const [summary, perf, trends, slaStats] = await Promise.all([
    computeSummaryMetrics({}),
    computeDepartmentAndWardPerformance(),
    computeTrends(30),
    Issue.aggregate([
      { $group: { _id: '$slaStatus', count: { $sum: 1 } } },
    ]),
  ]);

  return sendSuccess(res, {
    data: {
      summary,
      ...perf,
      trends,
      slaDistribution: Object.fromEntries(slaStats.map((s) => [s._id, s.count])),
    },
  });
});

export const getSuperAdminAnalytics = asyncHandler(async (_req, res) => {
  const [summary, perf, usersByRole, totalUsers, activeUsers, recentAuditCount] = await Promise.all([
    computeSummaryMetrics({}),
    computeDepartmentAndWardPerformance(),
    User.aggregate([{ $group: { _id: '$role', count: { $sum: 1 } } }]),
    User.countDocuments(),
    User.countDocuments({ isActive: true }),
    AuditLog.countDocuments({ createdAt: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) } }),
  ]);

  return sendSuccess(res, {
    data: {
      summary,
      ...perf,
      system: {
        totalUsers,
        activeUsers,
        inactiveUsers: totalUsers - activeUsers,
        usersByRole: Object.fromEntries(usersByRole.map((u) => [u._id, u.count])),
        auditEventsLast24h: recentAuditCount,
      },
    },
  });
});

export const exportIssuesCsv = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  if (req.query.priority) filter.priority = req.query.priority;
  if (req.query.department) filter.assignedDepartment = req.query.department;

  const issues = await Issue.find(filter)
    .sort({ createdAt: -1 })
    .limit(1000)
    .populate('assignedDepartment', 'name')
    .populate('ward', 'name')
    .populate('assignedWorker', 'name');

  const escapeCsv = (val) => {
    const str = String(val ?? '').replace(/"/g, '""');
    return `"${str}"`;
  };

  const headers = [
    'Issue Code',
    'Title',
    'Category',
    'Status',
    'Priority',
    'Priority Score',
    'SLA Status',
    'Department',
    'Ward',
    'Assigned Worker',
    'Votes',
    'Reports',
    'Created At',
    'Resolved At',
  ];

  const rows = issues.map((i) =>
    [
      i.issueCode,
      i.title,
      i.category,
      i.status,
      i.priority,
      i.priorityScore,
      i.slaStatus,
      i.assignedDepartment?.name || 'Unassigned',
      i.ward?.name || 'Unassigned',
      i.assignedWorker?.name || 'Unassigned',
      i.voteCount,
      i.reportCount,
      i.createdAt?.toISOString() || '',
      i.resolvedAt?.toISOString() || '',
    ]
      .map(escapeCsv)
      .join(',')
  );

  const csv = [headers.join(','), ...rows].join('\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="fixnear-issues-export.csv"');
  return res.status(200).send(csv);
});
