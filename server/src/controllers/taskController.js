import { ROLES } from '../config/constants.js';
import { Task } from '../models/Task.js';
import { mapUploadedFiles } from '../middleware/upload.js';
import { ApiError } from '../utils/ApiError.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { buildPaginationMeta, parsePagination } from '../utils/pagination.js';
import {
  acceptTaskService,
  completeTaskService,
  createTaskService,
  rejectTaskService,
  updateTaskProgressService,
} from '../services/taskService.js';

export const listTasks = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query);
  const filter = {};

  if (req.query.status) filter.status = req.query.status;

  if (req.user.role === ROLES.FIELD_WORKER) {
    filter.assignedTo = req.user._id;
  } else if (req.user.role === ROLES.DEPARTMENT_ADMIN) {
    filter.department = req.user.department?._id || req.user.department;
  } else if (req.query.department) {
    filter.department = req.query.department;
  }

  if (req.query.assignedTo && req.user.role !== ROLES.FIELD_WORKER) {
    filter.assignedTo = req.query.assignedTo;
  }

  const [tasks, total] = await Promise.all([
    Task.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('issue', 'issueCode title description category priority status address location slaDeadline photos')
      .populate('assignedTo', 'name email phone')
      .populate('assignedBy', 'name role')
      .populate('department', 'name code'),
    Task.countDocuments(filter),
  ]);

  return sendSuccess(res, {
    data: { tasks },
    meta: buildPaginationMeta({ total, page, limit }),
  });
});

export const getTaskById = asyncHandler(async (req, res) => {
  const task = await Task.findById(req.params.id)
    .populate('issue')
    .populate('assignedTo', 'name email phone')
    .populate('assignedBy', 'name role')
    .populate('department', 'name code');

  if (!task) throw new ApiError(404, 'Task not found');

  if (req.user.role === ROLES.FIELD_WORKER && String(task.assignedTo._id) !== String(req.user._id)) {
    throw new ApiError(403, 'Unauthorized access to this task');
  }
  if (
    req.user.role === ROLES.DEPARTMENT_ADMIN &&
    String(task.department._id) !== String(req.user.department?._id || req.user.department)
  ) {
    throw new ApiError(403, 'Unauthorized access to task outside your department');
  }

  return sendSuccess(res, { data: { task } });
});

export const createTask = asyncHandler(async (req, res) => {
  const task = await createTaskService({
    ...req.body,
    user: req.user,
    ipAddress: req.ip,
  });
  return sendSuccess(res, { statusCode: 201, message: 'Task assigned to field worker', data: { task } });
});

export const acceptTask = asyncHandler(async (req, res) => {
  const task = await acceptTaskService({
    taskId: req.params.id,
    user: req.user,
    ipAddress: req.ip,
  });
  return sendSuccess(res, { message: 'Task accepted', data: { task } });
});

export const rejectTask = asyncHandler(async (req, res) => {
  const task = await rejectTaskService({
    taskId: req.params.id,
    reason: req.body.reason,
    user: req.user,
    ipAddress: req.ip,
  });
  return sendSuccess(res, { message: 'Task rejected', data: { task } });
});

export const updateTaskProgress = asyncHandler(async (req, res) => {
  const beforeFiles = mapUploadedFiles(req.files, req.user._id);
  const task = await updateTaskProgressService({
    taskId: req.params.id,
    message: req.body.message,
    progressPercent: req.body.progressPercent,
    beforeFiles,
    user: req.user,
    ipAddress: req.ip,
  });
  return sendSuccess(res, { message: 'Progress updated', data: { task } });
});

export const completeTask = asyncHandler(async (req, res) => {
  const afterFiles = mapUploadedFiles(req.files, req.user._id);
  const data = await completeTaskService({
    taskId: req.params.id,
    repairRemarks: req.body.repairRemarks,
    afterFiles,
    user: req.user,
    ipAddress: req.ip,
  });
  return sendSuccess(res, { message: 'Task completed and sent for citizen verification', data });
});
