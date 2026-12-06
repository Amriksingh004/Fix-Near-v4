import { ROLES } from '../config/constants.js';
import { Comment } from '../models/Comment.js';
import { Issue } from '../models/Issue.js';
import { IssueHistory } from '../models/IssueHistory.js';
import { IssueReport } from '../models/IssueReport.js';
import { Task } from '../models/Task.js';
import { Vote } from '../models/Vote.js';
import { mapUploadedFiles } from '../middleware/upload.js';
import { ApiError } from '../utils/ApiError.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { buildPaginationMeta, parsePagination } from '../utils/pagination.js';
import {
  addCommentService,
  assignDepartmentService,
  citizenVerifyIssueService,
  createIssueService,
  linkDuplicateService,
  reopenIssueService,
  separateDuplicateService,
  toggleVoteService,
  updateIssueStatusService,
  verifyIssueService,
} from '../services/issueService.js';

export const listIssues = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query);
  const filter = {};

  if (req.query.status) filter.status = req.query.status;
  if (req.query.category) filter.category = req.query.category;
  if (req.query.priority) filter.priority = req.query.priority;
  if (req.query.ward) filter.ward = req.query.ward;
  if (req.query.department) filter.assignedDepartment = req.query.department;
  if (req.query.slaStatus) filter.slaStatus = req.query.slaStatus;
  if (req.query.duplicateOnly === 'true') {
    filter.duplicateClassification = { $in: ['STRONG_DUPLICATE', 'ADMIN_REVIEW'] };
  }
  if (req.query.mine === 'true' && req.user) {
    filter.reportedBy = req.user._id;
  }

  if (req.user?.role === ROLES.DEPARTMENT_ADMIN && req.query.scope === 'department') {
    filter.assignedDepartment = req.user.department?._id || req.user.department;
  }
  if (req.user?.role === ROLES.FIELD_WORKER && req.query.scope === 'worker') {
    filter.assignedWorker = req.user._id;
  }

  if (req.query.search) {
    const regex = new RegExp(req.query.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ title: regex }, { description: regex }, { issueCode: regex }, { address: regex }];
  }

  const sortField = req.query.sortBy === 'priority' ? { priorityScore: -1, createdAt: -1 } : { createdAt: -1 };

  const [issues, total] = await Promise.all([
    Issue.find(filter)
      .sort(sortField)
      .skip(skip)
      .limit(limit)
      .populate('reportedBy', 'name role')
      .populate('assignedDepartment', 'name code')
      .populate('assignedWorker', 'name email')
      .populate('ward', 'name code zone'),
    Issue.countDocuments(filter),
  ]);

  return sendSuccess(res, {
    data: { issues },
    meta: buildPaginationMeta({ total, page, limit }),
  });
});

export const getNearbyIssues = asyncHandler(async (req, res) => {
  const lat = Number(req.query.lat);
  const lng = Number(req.query.lng);
  const radiusMeters = Math.min(25000, Math.max(100, Number(req.query.radius) || 3000));

  if (Number.isNaN(lat) || Number.isNaN(lng)) {
    throw new ApiError(400, 'Valid lat and lng query parameters are required');
  }

  const issues = await Issue.find({
    location: {
      $nearSphere: {
        $geometry: { type: 'Point', coordinates: [lng, lat] },
        $maxDistance: radiusMeters,
      },
    },
  })
    .limit(50)
    .populate('assignedDepartment', 'name code')
    .populate('ward', 'name code');

  return sendSuccess(res, { data: { issues } });
});

export const getIssueById = asyncHandler(async (req, res) => {
  const issue = await Issue.findById(req.params.id)
    .populate('reportedBy', 'name email role')
    .populate('assignedDepartment', 'name code')
    .populate('assignedWorker', 'name email phone')
    .populate('ward', 'name code zone')
    .populate('linkedParentIssue', 'issueCode title status')
    .populate('linkedDuplicates', 'issueCode title status createdAt')
    .populate('duplicateCandidates.candidateIssue', 'issueCode title category status createdAt address');

  if (!issue) throw new ApiError(404, 'Issue not found');

  const commentFilter = { issue: issue._id };
  if (!req.user || req.user.role === ROLES.CITIZEN) {
    commentFilter.isInternal = false;
  }

  const [history, reports, comments, tasks, userVote] = await Promise.all([
    IssueHistory.find({ issue: issue._id })
      .sort({ createdAt: 1 })
      .populate('actor', 'name role'),
    IssueReport.find({ issue: issue._id })
      .sort({ createdAt: 1 })
      .populate('reporter', 'name'),
    Comment.find(commentFilter)
      .sort({ createdAt: -1 })
      .populate('author', 'name role'),
    Task.find({ issue: issue._id })
      .sort({ createdAt: -1 })
      .populate('assignedTo', 'name email')
      .populate('assignedBy', 'name'),
    req.user ? Vote.findOne({ issue: issue._id, user: req.user._id }) : null,
  ]);

  return sendSuccess(res, {
    data: {
      issue,
      history,
      reports,
      comments,
      tasks,
      hasVoted: Boolean(userVote),
    },
  });
});

export const createIssue = asyncHandler(async (req, res) => {
  const photos = mapUploadedFiles(req.files, req.user._id);
  const issue = await createIssueService({
    payload: req.body,
    files: photos,
    user: req.user,
    ipAddress: req.ip,
  });

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Issue reported successfully',
    data: { issue },
  });
});

export const verifyIssue = asyncHandler(async (req, res) => {
  const issue = await verifyIssueService({
    issueId: req.params.id,
    ...req.body,
    user: req.user,
    ipAddress: req.ip,
  });
  return sendSuccess(res, { message: 'Issue verification updated', data: { issue } });
});

export const assignDepartment = asyncHandler(async (req, res) => {
  const issue = await assignDepartmentService({
    issueId: req.params.id,
    ...req.body,
    user: req.user,
    ipAddress: req.ip,
  });
  return sendSuccess(res, { message: 'Department assigned', data: { issue } });
});

export const updateIssueStatus = asyncHandler(async (req, res) => {
  const issue = await updateIssueStatusService({
    issueId: req.params.id,
    ...req.body,
    user: req.user,
    ipAddress: req.ip,
  });
  return sendSuccess(res, { message: 'Issue status updated', data: { issue } });
});

export const citizenVerifyIssue = asyncHandler(async (req, res) => {
  const issue = await citizenVerifyIssueService({
    issueId: req.params.id,
    ...req.body,
    user: req.user,
    ipAddress: req.ip,
  });
  return sendSuccess(res, { message: 'Citizen verification recorded', data: { issue } });
});

export const reopenIssue = asyncHandler(async (req, res) => {
  const issue = await reopenIssueService({
    issueId: req.params.id,
    reason: req.body.reason,
    user: req.user,
    ipAddress: req.ip,
  });
  return sendSuccess(res, { message: 'Issue reopened', data: { issue } });
});

export const getIssueDuplicates = asyncHandler(async (req, res) => {
  const issue = await Issue.findById(req.params.id).populate(
    'duplicateCandidates.candidateIssue',
    'issueCode title description category status priority address location createdAt'
  );
  if (!issue) throw new ApiError(404, 'Issue not found');

  return sendSuccess(res, {
    data: {
      duplicateClassification: issue.duplicateClassification,
      highestDuplicateScore: issue.highestDuplicateScore,
      candidates: issue.duplicateCandidates,
    },
  });
});

export const linkDuplicate = asyncHandler(async (req, res) => {
  const { parentIssueId } = req.body;
  if (!parentIssueId) throw new ApiError(400, 'parentIssueId is required');

  const data = await linkDuplicateService({
    issueId: req.params.id,
    parentIssueId,
    user: req.user,
    ipAddress: req.ip,
  });
  return sendSuccess(res, { message: 'Duplicate issue linked to parent', data });
});

export const separateDuplicate = asyncHandler(async (req, res) => {
  const { candidateIssueId } = req.body;
  if (!candidateIssueId) throw new ApiError(400, 'candidateIssueId is required');

  const issue = await separateDuplicateService({
    issueId: req.params.id,
    candidateIssueId,
    user: req.user,
    ipAddress: req.ip,
  });
  return sendSuccess(res, { message: 'Duplicate candidate marked as separate', data: { issue } });
});

export const toggleVote = asyncHandler(async (req, res) => {
  const data = await toggleVoteService({ issueId: req.params.id, user: req.user });
  return sendSuccess(res, { message: data.voted ? 'Upvoted' : 'Upvote removed', data });
});

export const listComments = asyncHandler(async (req, res) => {
  const filter = { issue: req.params.id };
  if (!req.user || req.user.role === ROLES.CITIZEN) {
    filter.isInternal = false;
  }
  const comments = await Comment.find(filter)
    .sort({ createdAt: -1 })
    .populate('author', 'name role');
  return sendSuccess(res, { data: { comments } });
});

export const createComment = asyncHandler(async (req, res) => {
  const comment = await addCommentService({
    issueId: req.params.id,
    content: req.body.content,
    isInternal: req.body.isInternal,
    user: req.user,
  });
  return sendSuccess(res, { statusCode: 201, message: 'Comment added', data: { comment } });
});
