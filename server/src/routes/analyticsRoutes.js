import { Router } from 'express';
import { ROLES } from '../config/constants.js';
import {
  exportIssuesCsv,
  getCitizenAnalytics,
  getDepartmentAnalytics,
  getMunicipalAnalytics,
  getPublicAnalytics,
  getSuperAdminAnalytics,
} from '../controllers/analyticsController.js';
import { authenticate, authorize } from '../middleware/auth.js';

const router = Router();

router.get('/public', getPublicAnalytics);
router.get('/citizen', authenticate, getCitizenAnalytics);
router.get(
  '/department',
  authenticate,
  authorize(ROLES.DEPARTMENT_ADMIN, ROLES.MUNICIPAL_ADMIN, ROLES.SUPER_ADMIN),
  getDepartmentAnalytics
);
router.get(
  '/municipal',
  authenticate,
  authorize(ROLES.MUNICIPAL_ADMIN, ROLES.SUPER_ADMIN),
  getMunicipalAnalytics
);
router.get(
  '/super-admin',
  authenticate,
  authorize(ROLES.SUPER_ADMIN),
  getSuperAdminAnalytics
);
router.get(
  '/export-csv',
  authenticate,
  authorize(ROLES.DEPARTMENT_ADMIN, ROLES.MUNICIPAL_ADMIN, ROLES.SUPER_ADMIN),
  exportIssuesCsv
);

export default router;
