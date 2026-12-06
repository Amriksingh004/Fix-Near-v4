import { z } from 'zod';

export const createTaskSchema = z.object({
  issueId: z.string().min(1, 'Issue ID is required'),
  assignedTo: z.string().min(1, 'Field worker ID is required'),
  instructions: z.string().trim().max(1500).optional().default(''),
  deadline: z.string().optional().nullable(),
});

export const rejectTaskSchema = z.object({
  reason: z.string().trim().min(5, 'Rejection reason must be at least 5 characters').max(1000),
});

export const progressTaskSchema = z.object({
  message: z.string().trim().min(2, 'Progress update message is required').max(1000),
  progressPercent: z.coerce.number().min(0).max(100).optional().default(50),
});

export const completeTaskSchema = z.object({
  repairRemarks: z.string().trim().min(5, 'Repair remarks are required').max(2000),
});
