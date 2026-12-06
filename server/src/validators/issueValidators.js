import { z } from 'zod';
import { ALL_ISSUE_STATUSES, ALL_PRIORITY_LEVELS } from '../config/constants.js';

export const createIssueSchema = z.object({
  title: z.string().trim().min(4, 'Title must be at least 4 characters').max(180),
  description: z.string().trim().min(10, 'Description must be at least 10 characters').max(4000),
  category: z.string().trim().min(2, 'Category is required'),
  severity: z.enum(ALL_PRIORITY_LEVELS).optional().default('MEDIUM'),
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180),
  address: z.string().trim().max(300).optional().default(''),
  ward: z.string().optional().nullable(),
  locationRiskScore: z.coerce.number().min(0).max(100).optional(),
});

export const verifyIssueSchema = z.object({
  approved: z.boolean(),
  remarks: z.string().trim().max(1000).optional().default(''),
  departmentId: z.string().optional().nullable(),
  severity: z.enum(ALL_PRIORITY_LEVELS).optional(),
});

export const assignDepartmentSchema = z.object({
  departmentId: z.string().min(1, 'Department ID is required'),
  remarks: z.string().trim().max(1000).optional().default(''),
});

export const updateIssueStatusSchema = z.object({
  status: z.enum(ALL_ISSUE_STATUSES),
  remarks: z.string().trim().max(1000).optional().default(''),
});

export const citizenVerifySchema = z.object({
  satisfied: z.boolean(),
  remarks: z.string().trim().max(1000).optional().default(''),
});

export const reopenIssueSchema = z.object({
  reason: z.string().trim().min(5, 'Reason must be at least 5 characters').max(1000),
});

export const createCommentSchema = z.object({
  content: z.string().trim().min(1, 'Comment cannot be empty').max(2000),
  isInternal: z.boolean().optional().default(false),
});
