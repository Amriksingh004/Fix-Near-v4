import { SOCKET_EVENTS } from '../config/constants.js';
import { Notification } from '../models/Notification.js';
import { User } from '../models/User.js';
import { emitToUser } from '../sockets/socketServer.js';

export async function createNotification({
  recipient,
  type,
  title,
  message,
  issue = null,
  task = null,
  metadata = {},
}) {
  if (!recipient) return null;
  const notification = await Notification.create({
    recipient,
    type,
    title,
    message,
    issue,
    task,
    metadata,
  });

  emitToUser(recipient, SOCKET_EVENTS.NOTIFICATION_NEW, notification);
  return notification;
}

export async function notifyUsers(recipientIds = [], payload) {
  const uniqueIds = [...new Set(recipientIds.filter(Boolean).map(String))];
  const created = [];
  for (const userId of uniqueIds) {
    const notif = await createNotification({ ...payload, recipient: userId });
    if (notif) created.push(notif);
  }
  return created;
}

export async function notifyRoles(roles = [], payload, departmentId = null) {
  const filter = {
    role: { $in: roles },
    isActive: true,
  };
  if (departmentId) {
    filter.$or = [{ department: departmentId }, { role: { $in: ['MUNICIPAL_ADMIN', 'SUPER_ADMIN'] } }];
    delete filter.role;
    filter.$and = [{ role: { $in: roles } }];
  }
  const users = await User.find(filter).select('_id');
  return notifyUsers(
    users.map((u) => u._id),
    payload
  );
}
