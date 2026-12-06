import bcrypt from 'bcrypt';
import { ROLES } from '../config/constants.js';
import { AuditLog } from '../models/AuditLog.js';
import { Department } from '../models/Department.js';
import { Issue } from '../models/Issue.js';
import { IssueCategory } from '../models/IssueCategory.js';
import { PriorityConfiguration } from '../models/PriorityConfiguration.js';
import { SLAConfiguration } from '../models/SLAConfiguration.js';
import { User } from '../models/User.js';
import { Ward } from '../models/Ward.js';
import { recordAuditLog } from '../services/auditService.js';
import { recalculateIssuePriority } from '../services/priorityService.js';
import { runSLACheck } from '../services/slaService.js';
import { ApiError } from '../utils/ApiError.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { buildPaginationMeta, parsePagination } from '../utils/pagination.js';

// --- Departments ---
export const listDepartments = asyncHandler(async (_req, res) => {
  const departments = await Department.find().sort({ name: 1 });
  return sendSuccess(res, { data: { departments } });
});

export const createDepartment = asyncHandler(async (req, res) => {
  const dept = await Department.create(req.body);
  await recordAuditLog({
    actor: req.user._id,
    actorRole: req.user.role,
    action: 'DEPARTMENT_CREATED',
    resourceType: 'Department',
    resourceId: dept._id,
    details: { name: dept.name, code: dept.code },
    ipAddress: req.ip,
  });
  return sendSuccess(res, { statusCode: 201, message: 'Department created', data: { department: dept } });
});

export const updateDepartment = asyncHandler(async (req, res) => {
  const dept = await Department.findByIdAndUpdate(req.params.id, req.body, {
    new: true,
    runValidators: true,
  });
  if (!dept) throw new ApiError(404, 'Department not found');
  await recordAuditLog({
    actor: req.user._id,
    actorRole: req.user.role,
    action: 'DEPARTMENT_UPDATED',
    resourceType: 'Department',
    resourceId: dept._id,
    details: req.body,
    ipAddress: req.ip,
  });
  return sendSuccess(res, { message: 'Department updated', data: { department: dept } });
});

// --- Wards ---
export const listWards = asyncHandler(async (_req, res) => {
  const wards = await Ward.find().sort({ name: 1 });
  return sendSuccess(res, { data: { wards } });
});

export const createWard = asyncHandler(async (req, res) => {
  const payload = { ...req.body };
  if (payload.latitude !== undefined && payload.longitude !== undefined) {
    payload.centerLocation = {
      type: 'Point',
      coordinates: [Number(payload.longitude), Number(payload.latitude)],
    };
  }
  const ward = await Ward.create(payload);
  await recordAuditLog({
    actor: req.user._id,
    actorRole: req.user.role,
    action: 'WARD_CREATED',
    resourceType: 'Ward',
    resourceId: ward._id,
    details: { name: ward.name, code: ward.code },
    ipAddress: req.ip,
  });
  return sendSuccess(res, { statusCode: 201, message: 'Ward created', data: { ward } });
});

export const updateWard = asyncHandler(async (req, res) => {
  const payload = { ...req.body };
  if (payload.latitude !== undefined && payload.longitude !== undefined) {
    payload.centerLocation = {
      type: 'Point',
      coordinates: [Number(payload.longitude), Number(payload.latitude)],
    };
  }
  const ward = await Ward.findByIdAndUpdate(req.params.id, payload, {
    new: true,
    runValidators: true,
  });
  if (!ward) throw new ApiError(404, 'Ward not found');
  await recordAuditLog({
    actor: req.user._id,
    actorRole: req.user.role,
    action: 'WARD_UPDATED',
    resourceType: 'Ward',
    resourceId: ward._id,
    details: payload,
    ipAddress: req.ip,
  });
  return sendSuccess(res, { message: 'Ward updated', data: { ward } });
});

// --- Issue Categories ---
export const listCategories = asyncHandler(async (_req, res) => {
  const categories = await IssueCategory.find()
    .populate('defaultDepartment', 'name code')
    .sort({ name: 1 });
  return sendSuccess(res, { data: { categories } });
});

export const createCategory = asyncHandler(async (req, res) => {
  const slug =
    req.body.slug ||
    req.body.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
  const category = await IssueCategory.create({ ...req.body, slug });
  await recordAuditLog({
    actor: req.user._id,
    actorRole: req.user.role,
    action: 'CATEGORY_CREATED',
    resourceType: 'IssueCategory',
    resourceId: category._id,
    details: { name: category.name },
    ipAddress: req.ip,
  });
  return sendSuccess(res, { statusCode: 201, message: 'Category created', data: { category } });
});

export const updateCategory = asyncHandler(async (req, res) => {
  const category = await IssueCategory.findByIdAndUpdate(req.params.id, req.body, {
    new: true,
    runValidators: true,
  }).populate('defaultDepartment', 'name code');
  if (!category) throw new ApiError(404, 'Category not found');
  return sendSuccess(res, { message: 'Category updated', data: { category } });
});

// --- Users ---
export const listUsers = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query);
  const filter = {};

  if (req.query.role) filter.role = req.query.role;
  if (req.query.isActive !== undefined) filter.isActive = req.query.isActive === 'true';

  if (req.user.role === ROLES.DEPARTMENT_ADMIN) {
    filter.department = req.user.department?._id || req.user.department;
    filter.role = ROLES.FIELD_WORKER;
  } else if (req.query.department) {
    filter.department = req.query.department;
  }

  if (req.query.search) {
    const regex = new RegExp(req.query.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ name: regex }, { email: regex }];
  }

  const [users, total] = await Promise.all([
    User.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('department', 'name code')
      .populate('ward', 'name code'),
    User.countDocuments(filter),
  ]);

  return sendSuccess(res, {
    data: { users: users.map((u) => u.toSafeJSON()) },
    meta: buildPaginationMeta({ total, page, limit }),
  });
});

export const createUserByAdmin = asyncHandler(async (req, res) => {
  const existing = await User.findOne({ email: req.body.email });
  if (existing) throw new ApiError(409, 'Email is already registered');

  if (req.user.role === ROLES.DEPARTMENT_ADMIN) {
    if (req.body.role !== ROLES.FIELD_WORKER) {
      throw new ApiError(403, 'Department Admin can only create Field Worker accounts');
    }
    req.body.department = req.user.department?._id || req.user.department;
  }

  const passwordHash = await bcrypt.hash(req.body.password, 10);
  const user = await User.create({
    name: req.body.name,
    email: req.body.email,
    passwordHash,
    role: req.body.role,
    department: req.body.department || null,
    ward: req.body.ward || null,
    phone: req.body.phone || '',
    address: req.body.address || '',
    isActive: true,
  });

  await user.populate('department', 'name code');
  await user.populate('ward', 'name code');

  await recordAuditLog({
    actor: req.user._id,
    actorRole: req.user.role,
    action: 'USER_CREATED_BY_ADMIN',
    resourceType: 'User',
    resourceId: user._id,
    details: { role: user.role, email: user.email },
    ipAddress: req.ip,
  });

  return sendSuccess(res, { statusCode: 201, message: 'User created', data: { user: user.toSafeJSON() } });
});

export const updateUserStatus = asyncHandler(async (req, res) => {
  const target = await User.findById(req.params.id);
  if (!target) throw new ApiError(404, 'User not found');

  if (String(target._id) === String(req.user._id) && req.body.isActive === false) {
    throw new ApiError(400, 'Cannot deactivate your own account');
  }

  if (req.user.role === ROLES.DEPARTMENT_ADMIN) {
    const myDept = String(req.user.department?._id || req.user.department);
    if (target.role !== ROLES.FIELD_WORKER || String(target.department) !== myDept) {
      throw new ApiError(403, 'Department Admin can only manage field workers in their own department');
    }
  }

  target.isActive = Boolean(req.body.isActive);
  if (!target.isActive) target.refreshTokenHash = null;
  await target.save();

  await recordAuditLog({
    actor: req.user._id,
    actorRole: req.user.role,
    action: target.isActive ? 'USER_ACTIVATED' : 'USER_DEACTIVATED',
    resourceType: 'User',
    resourceId: target._id,
    ipAddress: req.ip,
  });

  return sendSuccess(res, { message: 'User status updated', data: { user: target.toSafeJSON() } });
});

export const updateUserAssignment = asyncHandler(async (req, res) => {
  const target = await User.findById(req.params.id);
  if (!target) throw new ApiError(404, 'User not found');

  if (req.body.role !== undefined) target.role = req.body.role;
  if (req.body.department !== undefined) target.department = req.body.department || null;
  if (req.body.ward !== undefined) target.ward = req.body.ward || null;
  await target.save();
  await target.populate('department', 'name code');
  await target.populate('ward', 'name code');

  await recordAuditLog({
    actor: req.user._id,
    actorRole: req.user.role,
    action: 'USER_UPDATED_BY_ADMIN',
    resourceType: 'User',
    resourceId: target._id,
    details: req.body,
    ipAddress: req.ip,
  });

  return sendSuccess(res, { message: 'User updated', data: { user: target.toSafeJSON() } });
});

// --- SLA Configuration ---
export const listSLAConfigs = asyncHandler(async (_req, res) => {
  const configs = await SLAConfiguration.find()
    .populate('department', 'name code')
    .sort({ department: 1, priority: 1 });
  return sendSuccess(res, { data: { slaConfigs: configs } });
});

export const upsertSLAConfig = asyncHandler(async (req, res) => {
  const { name, department = null, priority, responseHours, resolutionHours, warningThresholdPercent, isActive = true } =
    req.body;

  const config = await SLAConfiguration.findOneAndUpdate(
    { department: department || null, priority },
    {
      name: name || `${priority} SLA`,
      department: department || null,
      priority,
      responseHours,
      resolutionHours,
      warningThresholdPercent: warningThresholdPercent || 80,
      isActive,
    },
    { new: true, upsert: true, runValidators: true }
  ).populate('department', 'name code');

  await recordAuditLog({
    actor: req.user._id,
    actorRole: req.user.role,
    action: 'SLA_CONFIG_UPSERTED',
    resourceType: 'SLAConfiguration',
    resourceId: config._id,
    details: req.body,
    ipAddress: req.ip,
  });

  return sendSuccess(res, { message: 'SLA configuration saved', data: { slaConfig: config } });
});

export const triggerSLACheck = asyncHandler(async (req, res) => {
  const summary = await runSLACheck();
  await recordAuditLog({
    actor: req.user._id,
    actorRole: req.user.role,
    action: 'SLA_CHECK_TRIGGERED',
    resourceType: 'SLAConfiguration',
    details: summary,
    ipAddress: req.ip,
  });
  return sendSuccess(res, { message: 'SLA check completed', data: summary });
});

// --- Priority Configuration ---
export const getPriorityConfigHandler = asyncHandler(async (_req, res) => {
  let config = await PriorityConfiguration.findOne({ key: 'default' });
  if (!config) {
    config = await PriorityConfiguration.create({ key: 'default' });
  }
  return sendSuccess(res, { data: { priorityConfig: config } });
});

export const updatePriorityConfigHandler = asyncHandler(async (req, res) => {
  const config = await PriorityConfiguration.findOneAndUpdate(
    { key: 'default' },
    { ...req.body, updatedBy: req.user._id },
    { new: true, upsert: true, runValidators: true }
  );

  // Recalculate open issues priority
  const openIssues = await Issue.find({ status: { $nin: ['CLOSED', 'REJECTED'] } }).limit(200);
  for (const issue of openIssues) {
    await recalculateIssuePriority(issue, { save: true });
  }

  await recordAuditLog({
    actor: req.user._id,
    actorRole: req.user.role,
    action: 'PRIORITY_CONFIG_UPDATED',
    resourceType: 'PriorityConfiguration',
    resourceId: config._id,
    details: req.body,
    ipAddress: req.ip,
  });

  return sendSuccess(res, { message: 'Priority configuration updated', data: { priorityConfig: config } });
});

// --- Audit Logs ---
export const listAuditLogs = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query, { page: 1, limit: 30, maxLimit: 100 });
  const filter = {};
  if (req.query.action) filter.action = req.query.action;
  if (req.query.resourceType) filter.resourceType = req.query.resourceType;
  if (req.query.actorRole) filter.actorRole = req.query.actorRole;

  const [logs, total] = await Promise.all([
    AuditLog.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('actor', 'name email role'),
    AuditLog.countDocuments(filter),
  ]);

  return sendSuccess(res, {
    data: { logs },
    meta: buildPaginationMeta({ total, page, limit }),
  });
});
