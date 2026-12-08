import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import { corsOriginValidator } from '../config/env.js';
import { User } from '../models/User.js';

let ioInstance = null;

export function initSocketServer(httpServer) {
  ioInstance = new Server(httpServer, {
    cors: {
      origin: corsOriginValidator,
      credentials: true,
    },
  });

  ioInstance.use(async (socket, next) => {
    try {
      const token =
        socket.handshake.auth?.token ||
        (socket.handshake.headers?.authorization || '').replace(/^Bearer\s+/i, '');

      if (!token) {
        return next(new Error('Authentication token required'));
      }

      const decoded = jwt.verify(token, env.jwtAccessSecret);
      const user = await User.findById(decoded.sub).select('role department isActive name');
      if (!user || !user.isActive) {
        return next(new Error('User unauthorized or inactive'));
      }

      socket.user = {
        id: String(user._id),
        role: user.role,
        department: user.department ? String(user.department) : null,
        name: user.name,
      };
      return next();
    } catch {
      return next(new Error('Invalid authentication token'));
    }
  });

  ioInstance.on('connection', (socket) => {
    const { id, role, department } = socket.user;
    socket.join(`user:${id}`);
    socket.join(`role:${role}`);
    if (department) {
      socket.join(`department:${department}`);
    }

    socket.on('issue:join', (issueId) => {
      if (issueId) socket.join(`issue:${issueId}`);
    });

    socket.on('issue:leave', (issueId) => {
      if (issueId) socket.leave(`issue:${issueId}`);
    });
  });

  return ioInstance;
}

export function getIO() {
  return ioInstance;
}

export function emitToUser(userId, event, payload) {
  if (!ioInstance || !userId) return;
  ioInstance.to(`user:${String(userId)}`).emit(event, payload);
}

export function emitToDepartment(departmentId, event, payload) {
  if (!ioInstance || !departmentId) return;
  ioInstance.to(`department:${String(departmentId)}`).emit(event, payload);
}

export function emitToIssue(issueId, event, payload) {
  if (!ioInstance || !issueId) return;
  ioInstance.to(`issue:${String(issueId)}`).emit(event, payload);
}

export function emitToRoles(roles = [], event, payload) {
  if (!ioInstance) return;
  for (const role of roles) {
    ioInstance.to(`role:${role}`).emit(event, payload);
  }
}
