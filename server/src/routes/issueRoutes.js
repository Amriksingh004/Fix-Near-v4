import { Router } from 'express';
import { ROLES } from '../config/constants.js';
import {
  assignDepartment,
  citizenVerifyIssue,
  createComment,
  createIssue,
  getIssueById,
  getIssueDuplicates,
  getNearbyIssues,
  linkDuplicate,
  listComments,
  listIssues,
  reopenIssue,
  separateDuplicate,
  toggleVote,
  updateIssueStatus,
  verifyIssue,
} from '../controllers/issueController.js';
import { authenticate, authorize, optionalAuthenticate } from '../middleware/auth.js';
import { uploadPhotos } from '../middleware/upload.js';
import { validate } from '../middleware/validate.js';
import {
  assignDepartmentSchema,
  citizenVerifySchema,
  createCommentSchema,
  createIssueSchema,
  reopenIssueSchema,
  updateIssueStatusSchema,
  verifyIssueSchema,
} from '../validators/issueValidators.js';

const router = Router();

router.get('/', optionalAuthenticate, listIssues);
router.get('/nearby', optionalAuthenticate, getNearbyIssues);
router.get('/:id', optionalAuthenticate, getIssueById);

router.post(
  '/',
  authenticate,
  uploadPhotos.array('photos', 5),
  validate(createIssueSchema),
  createIssue
);

router.post(
  '/:id/verify',
  authenticate,
  authorize(ROLES.DEPARTMENT_ADMIN, ROLES.MUNICIPAL_ADMIN, ROLES.SUPER_ADMIN),
  validate(verifyIssueSchema),
  verifyIssue
);

router.post(
  '/:id/assign-department',
  authenticate,
  authorize(ROLES.MUNICIPAL_ADMIN, ROLES.SUPER_ADMIN),
  validate(assignDepartmentSchema),
  assignDepartment
);

router.post(
  '/:id/status',
  authenticate,
  authorize(ROLES.DEPARTMENT_ADMIN, ROLES.MUNICIPAL_ADMIN, ROLES.SUPER_ADMIN),
  validate(updateIssueStatusSchema),
  updateIssueStatus
);

router.post(
  '/:id/citizen-verify',
  authenticate,
  authorize(ROLES.CITIZEN, ROLES.SUPER_ADMIN),
  validate(citizenVerifySchema),
  citizenVerifyIssue
);

router.post(
  '/:id/reopen',
  authenticate,
  validate(reopenIssueSchema),
  reopenIssue
);

router.get(
  '/:id/duplicates',
  authenticate,
  authorize(ROLES.DEPARTMENT_ADMIN, ROLES.MUNICIPAL_ADMIN, ROLES.SUPER_ADMIN),
  getIssueDuplicates
);

router.post(
  '/:id/duplicates/link',
  authenticate,
  authorize(ROLES.DEPARTMENT_ADMIN, ROLES.MUNICIPAL_ADMIN, ROLES.SUPER_ADMIN),
  linkDuplicate
);

router.post(
  '/:id/duplicates/separate',
  authenticate,
  authorize(ROLES.DEPARTMENT_ADMIN, ROLES.MUNICIPAL_ADMIN, ROLES.SUPER_ADMIN),
  separateDuplicate
);

router.post('/:id/vote', authenticate, toggleVote);
router.get('/:id/comments', optionalAuthenticate, listComments);
router.post('/:id/comments', authenticate, validate(createCommentSchema), createComment);

export default router;
