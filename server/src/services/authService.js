import crypto from 'crypto';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { ROLES } from '../config/constants.js';
import { User } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { recordAuditLog } from './auditService.js';

const BCRYPT_ROUNDS = 10;

function hashToken(rawToken) {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function generateTokens(user) {
  const payload = {
    sub: String(user._id),
    role: user.role,
    email: user.email,
  };

  const accessToken = jwt.sign(payload, env.jwtAccessSecret, {
    expiresIn: env.jwtAccessExpiresIn,
  });

  const refreshToken = jwt.sign(
    { sub: String(user._id), type: 'refresh', jti: crypto.randomUUID() },
    env.jwtRefreshSecret,
    { expiresIn: env.jwtRefreshExpiresIn }
  );

  return { accessToken, refreshToken };
}

export async function registerCitizen(data, ipAddress = '') {
  const existing = await User.findOne({ email: data.email });
  if (existing) {
    throw new ApiError(409, 'Email is already registered');
  }

  const passwordHash = await bcrypt.hash(data.password, BCRYPT_ROUNDS);
  const user = await User.create({
    name: data.name,
    email: data.email,
    passwordHash,
    role: ROLES.CITIZEN,
    phone: data.phone || '',
    address: data.address || '',
    isActive: true,
  });

  const tokens = generateTokens(user);
  user.refreshTokenHash = hashToken(tokens.refreshToken);
  user.lastLoginAt = new Date();
  await user.save();

  await recordAuditLog({
    actor: user._id,
    actorRole: user.role,
    action: 'USER_REGISTERED',
    resourceType: 'User',
    resourceId: user._id,
    details: { email: user.email },
    ipAddress,
  });

  return { user: user.toSafeJSON(), ...tokens };
}

export async function loginUser({ email, password }, ipAddress = '') {
  const user = await User.findOne({ email })
    .select('+passwordHash +refreshTokenHash')
    .populate('department', 'name code')
    .populate('ward', 'name code');

  if (!user) {
    throw new ApiError(401, 'Invalid email or password');
  }

  if (!user.isActive) {
    throw new ApiError(403, 'Account is deactivated. Contact administrator.');
  }

  const isMatch = await bcrypt.compare(password, user.passwordHash);
  if (!isMatch) {
    throw new ApiError(401, 'Invalid email or password');
  }

  const tokens = generateTokens(user);
  user.refreshTokenHash = hashToken(tokens.refreshToken);
  user.lastLoginAt = new Date();
  await user.save();

  await recordAuditLog({
    actor: user._id,
    actorRole: user.role,
    action: 'USER_LOGIN',
    resourceType: 'User',
    resourceId: user._id,
    ipAddress,
  });

  return { user: user.toSafeJSON(), ...tokens };
}

export async function refreshAccessToken(rawRefreshToken) {
  if (!rawRefreshToken) {
    throw new ApiError(401, 'Refresh token required');
  }

  let decoded;
  try {
    decoded = jwt.verify(rawRefreshToken, env.jwtRefreshSecret);
  } catch {
    throw new ApiError(401, 'Invalid or expired refresh token');
  }

  const user = await User.findById(decoded.sub)
    .select('+refreshTokenHash')
    .populate('department', 'name code')
    .populate('ward', 'name code');

  if (!user || !user.refreshTokenHash) {
    throw new ApiError(401, 'Refresh session not found');
  }

  if (!user.isActive) {
    throw new ApiError(403, 'Account is deactivated');
  }

  const incomingHash = hashToken(rawRefreshToken);
  if (incomingHash !== user.refreshTokenHash) {
    // Possible token reuse: invalidate session
    user.refreshTokenHash = null;
    await user.save();
    throw new ApiError(401, 'Refresh token mismatch');
  }

  const tokens = generateTokens(user);
  user.refreshTokenHash = hashToken(tokens.refreshToken);
  await user.save();

  return { user: user.toSafeJSON(), ...tokens };
}

export async function logoutUser(userId, ipAddress = '') {
  if (!userId) return;
  await User.findByIdAndUpdate(userId, { refreshTokenHash: null });
  await recordAuditLog({
    actor: userId,
    action: 'USER_LOGOUT',
    resourceType: 'User',
    resourceId: userId,
    ipAddress,
  });
}

export async function requestPasswordReset(email, ipAddress = '') {
  const user = await User.findOne({ email }).select(
    '+resetPasswordTokenHash +resetPasswordExpiresAt'
  );
  if (!user) {
    // Do not leak user existence
    return { message: 'If that email exists, a reset link has been generated.' };
  }

  const rawToken = crypto.randomBytes(24).toString('hex');
  user.resetPasswordTokenHash = hashToken(rawToken);
  user.resetPasswordExpiresAt = new Date(Date.now() + 30 * 60 * 1000);
  await user.save();

  await recordAuditLog({
    actor: user._id,
    actorRole: user.role,
    action: 'PASSWORD_RESET_REQUESTED',
    resourceType: 'User',
    resourceId: user._id,
    ipAddress,
  });

  const result = {
    message: 'If that email exists, a reset link has been generated.',
  };

  if (env.nodeEnv !== 'production') {
    result.resetToken = rawToken;
  }
  return result;
}

export async function resetPasswordWithToken({ token, password }, ipAddress = '') {
  const tokenHash = hashToken(token);
  const user = await User.findOne({
    resetPasswordTokenHash: tokenHash,
    resetPasswordExpiresAt: { $gt: new Date() },
  }).select('+passwordHash +resetPasswordTokenHash +resetPasswordExpiresAt +refreshTokenHash');

  if (!user) {
    throw new ApiError(400, 'Invalid or expired password reset token');
  }

  user.passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  user.resetPasswordTokenHash = null;
  user.resetPasswordExpiresAt = null;
  user.refreshTokenHash = null;
  await user.save();

  await recordAuditLog({
    actor: user._id,
    actorRole: user.role,
    action: 'PASSWORD_RESET_COMPLETED',
    resourceType: 'User',
    resourceId: user._id,
    ipAddress,
  });

  return { message: 'Password has been reset successfully' };
}

export async function changeUserPassword(userId, { currentPassword, newPassword }, ipAddress = '') {
  const user = await User.findById(userId).select('+passwordHash');
  if (!user) {
    throw new ApiError(404, 'User not found');
  }

  const ok = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!ok) {
    throw new ApiError(400, 'Current password is incorrect');
  }

  user.passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
  await user.save();

  await recordAuditLog({
    actor: user._id,
    actorRole: user.role,
    action: 'PASSWORD_CHANGED',
    resourceType: 'User',
    resourceId: user._id,
    ipAddress,
  });

  return { message: 'Password updated successfully' };
}
