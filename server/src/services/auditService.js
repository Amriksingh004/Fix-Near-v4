import { AuditLog } from '../models/AuditLog.js';

export async function recordAuditLog({
  actor = null,
  actorRole = 'SYSTEM',
  action,
  resourceType,
  resourceId = '',
  details = {},
  ipAddress = '',
}) {
  try {
    return await AuditLog.create({
      actor,
      actorRole,
      action,
      resourceType,
      resourceId: resourceId ? String(resourceId) : '',
      details,
      ipAddress,
    });
  } catch (err) {
    // Audit logging should not crash primary business flow if log write fails
    if (process.env.NODE_ENV !== 'test') {
      console.error('AuditLog write error:', err.message);
    }
    return null;
  }
}
