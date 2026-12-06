import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';
import {
  changeUserPassword,
  loginUser,
  logoutUser,
  refreshAccessToken,
  registerCitizen,
  requestPasswordReset,
  resetPasswordWithToken,
} from '../services/authService.js';
import { recordAuditLog } from '../services/auditService.js';

function getRefreshCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.nodeEnv === 'production',
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/api/auth',
  };
}

export const register = asyncHandler(async (req, res) => {
  const result = await registerCitizen(req.body, req.ip);
  res.cookie('refreshToken', result.refreshToken, getRefreshCookieOptions());
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Registration successful',
    data: {
      user: result.user,
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
    },
  });
});

export const login = asyncHandler(async (req, res) => {
  const result = await loginUser(req.body, req.ip);
  res.cookie('refreshToken', result.refreshToken, getRefreshCookieOptions());
  return sendSuccess(res, {
    message: 'Login successful',
    data: {
      user: result.user,
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
    },
  });
});

export const refresh = asyncHandler(async (req, res) => {
  const token = req.cookies?.refreshToken || req.body?.refreshToken;
  const result = await refreshAccessToken(token);
  res.cookie('refreshToken', result.refreshToken, getRefreshCookieOptions());
  return sendSuccess(res, {
    message: 'Token refreshed',
    data: {
      user: result.user,
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
    },
  });
});

export const logout = asyncHandler(async (req, res) => {
  await logoutUser(req.user?._id, req.ip);
  res.clearCookie('refreshToken', { path: '/api/auth' });
  return sendSuccess(res, { message: 'Logged out successfully' });
});

export const forgotPassword = asyncHandler(async (req, res) => {
  const data = await requestPasswordReset(req.body.email, req.ip);
  return sendSuccess(res, { message: data.message, data });
});

export const resetPassword = asyncHandler(async (req, res) => {
  const data = await resetPasswordWithToken(req.body, req.ip);
  return sendSuccess(res, { message: data.message });
});

export const getMe = asyncHandler(async (req, res) => {
  return sendSuccess(res, {
    data: { user: req.user.toSafeJSON() },
  });
});

export const updateMe = asyncHandler(async (req, res) => {
  const updates = {};
  if (req.body.name !== undefined) updates.name = req.body.name;
  if (req.body.phone !== undefined) updates.phone = req.body.phone;
  if (req.body.address !== undefined) updates.address = req.body.address;
  if (req.body.ward !== undefined) updates.ward = req.body.ward || null;

  const updated = await User.findByIdAndUpdate(req.user._id, updates, {
    new: true,
    runValidators: true,
  })
    .populate('department', 'name code')
    .populate('ward', 'name code');

  await recordAuditLog({
    actor: req.user._id,
    actorRole: req.user.role,
    action: 'PROFILE_UPDATED',
    resourceType: 'User',
    resourceId: req.user._id,
    details: updates,
    ipAddress: req.ip,
  });

  return sendSuccess(res, {
    message: 'Profile updated',
    data: { user: updated.toSafeJSON() },
  });
});

export const changePassword = asyncHandler(async (req, res) => {
  const data = await changeUserPassword(req.user._id, req.body, req.ip);
  return sendSuccess(res, { message: data.message });
});
