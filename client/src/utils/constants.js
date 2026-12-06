export const ROLES = {
  CITIZEN: 'CITIZEN',
  DEPARTMENT_ADMIN: 'DEPARTMENT_ADMIN',
  FIELD_WORKER: 'FIELD_WORKER',
  MUNICIPAL_ADMIN: 'MUNICIPAL_ADMIN',
  SUPER_ADMIN: 'SUPER_ADMIN',
};

export const ROLE_LABELS = {
  CITIZEN: 'Citizen',
  DEPARTMENT_ADMIN: 'Department Admin',
  FIELD_WORKER: 'Field Worker',
  MUNICIPAL_ADMIN: 'Municipal Admin',
  SUPER_ADMIN: 'Super Admin',
};

export const ROLE_HOME_ROUTES = {
  CITIZEN: '/dashboard/citizen',
  DEPARTMENT_ADMIN: '/dashboard/department',
  FIELD_WORKER: '/dashboard/worker',
  MUNICIPAL_ADMIN: '/dashboard/municipal',
  SUPER_ADMIN: '/dashboard/super-admin',
};

export const ISSUE_CATEGORIES = [
  'Roads and potholes',
  'Garbage and sanitation',
  'Streetlights',
  'Water leakage',
  'Drainage and sewage',
  'Electricity infrastructure',
  'Public property damage',
  'Other civic issues',
];

export const ISSUE_STATUSES = [
  'SUBMITTED',
  'UNDER_REVIEW',
  'VERIFIED',
  'ASSIGNED',
  'ACCEPTED',
  'IN_PROGRESS',
  'RESOLVED',
  'CITIZEN_VERIFICATION',
  'CLOSED',
  'REOPENED',
  'REJECTED',
];

export const PRIORITY_LEVELS = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];
