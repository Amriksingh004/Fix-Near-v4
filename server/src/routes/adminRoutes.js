import { Router } from 'express';
import { ROLES } from '../config/constants.js';
import {
  createCategory,
  createDepartment,
  createUserByAdmin,
  createWard,
  getPriorityConfigHandler,
  listAuditLogs,
  listCategories,
  listDepartments,
  listSLAConfigs,
  listUsers,
  listWards,
  triggerSLACheck,
  updateCategory,
  updateDepartment,
  updatePriorityConfigHandler,
  updateUserAssignment,
  updateUserStatus,
  updateWard,
  upsertSLAConfig,
} from '../controllers/adminController.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { adminCreateUserSchema } from '../validators/authValidators.js';

export const departmentRouter = Router();
departmentRouter.get('/', listDepartments);
departmentRouter.post('/', authenticate, authorize(ROLES.MUNICIPAL_ADMIN, ROLES.SUPER_ADMIN), createDepartment);
departmentRouter.put('/:id', authenticate, authorize(ROLES.MUNICIPAL_ADMIN, ROLES.SUPER_ADMIN), updateDepartment);

export const wardRouter = Router();
wardRouter.get('/', listWards);
wardRouter.post('/', authenticate, authorize(ROLES.MUNICIPAL_ADMIN, ROLES.SUPER_ADMIN), createWard);
wardRouter.put('/:id', authenticate, authorize(ROLES.MUNICIPAL_ADMIN, ROLES.SUPER_ADMIN), updateWard);

export const categoryRouter = Router();
categoryRouter.get('/', listCategories);
categoryRouter.post('/', authenticate, authorize(ROLES.SUPER_ADMIN), createCategory);
categoryRouter.put('/:id', authenticate, authorize(ROLES.SUPER_ADMIN), updateCategory);

export const userRouter = Router();
userRouter.use(authenticate);
userRouter.get(
  '/',
  authorize(ROLES.DEPARTMENT_ADMIN, ROLES.MUNICIPAL_ADMIN, ROLES.SUPER_ADMIN),
  listUsers
);
userRouter.post(
  '/',
  authorize(ROLES.DEPARTMENT_ADMIN, ROLES.SUPER_ADMIN),
  validate(adminCreateUserSchema),
  createUserByAdmin
);
userRouter.patch(
  '/:id/status',
  authorize(ROLES.DEPARTMENT_ADMIN, ROLES.SUPER_ADMIN),
  updateUserStatus
);
userRouter.patch(
  '/:id/assignment',
  authorize(ROLES.MUNICIPAL_ADMIN, ROLES.SUPER_ADMIN),
  updateUserAssignment
);

export const slaRouter = Router();
slaRouter.use(authenticate);
slaRouter.get(
  '/',
  authorize(ROLES.DEPARTMENT_ADMIN, ROLES.MUNICIPAL_ADMIN, ROLES.SUPER_ADMIN),
  listSLAConfigs
);
slaRouter.put('/', authorize(ROLES.SUPER_ADMIN, ROLES.MUNICIPAL_ADMIN), upsertSLAConfig);
slaRouter.post('/run-check', authorize(ROLES.MUNICIPAL_ADMIN, ROLES.SUPER_ADMIN), triggerSLACheck);

export const priorityConfigRouter = Router();
priorityConfigRouter.use(authenticate);
priorityConfigRouter.get('/', getPriorityConfigHandler);
priorityConfigRouter.put('/', authorize(ROLES.SUPER_ADMIN), updatePriorityConfigHandler);

export const auditRouter = Router();
auditRouter.use(authenticate);
auditRouter.get('/', authorize(ROLES.SUPER_ADMIN, ROLES.MUNICIPAL_ADMIN), listAuditLogs);
