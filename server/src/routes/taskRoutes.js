import { Router } from 'express';
import { ROLES } from '../config/constants.js';
import {
  acceptTask,
  completeTask,
  createTask,
  getTaskById,
  listTasks,
  rejectTask,
  updateTaskProgress,
} from '../controllers/taskController.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { uploadPhotos } from '../middleware/upload.js';
import { validate } from '../middleware/validate.js';
import {
  completeTaskSchema,
  createTaskSchema,
  progressTaskSchema,
  rejectTaskSchema,
} from '../validators/taskValidators.js';

const router = Router();

router.use(authenticate);

router.get('/', listTasks);
router.get('/:id', getTaskById);

router.post(
  '/',
  authorize(ROLES.DEPARTMENT_ADMIN, ROLES.MUNICIPAL_ADMIN, ROLES.SUPER_ADMIN),
  validate(createTaskSchema),
  createTask
);

router.post('/:id/accept', authorize(ROLES.FIELD_WORKER), acceptTask);
router.post('/:id/reject', authorize(ROLES.FIELD_WORKER), validate(rejectTaskSchema), rejectTask);

router.patch(
  '/:id/progress',
  authorize(ROLES.FIELD_WORKER),
  uploadPhotos.array('beforePhotos', 5),
  validate(progressTaskSchema),
  updateTaskProgress
);

router.post(
  '/:id/complete',
  authorize(ROLES.FIELD_WORKER),
  uploadPhotos.array('afterPhotos', 5),
  validate(completeTaskSchema),
  completeTask
);

export default router;
