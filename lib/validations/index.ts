import { z } from 'zod';
import { CHALLENGE_TYPES } from '@/lib/challengeGenerator';

export const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email'),
  password: z.string().min(1, 'Password is required'),
});

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(60),
  email: z.string().trim().email('Enter a valid email').max(120),
  password: z.string().min(8, 'Password must be at least 8 characters').max(100),
  role: z.string().trim().min(1).max(40).optional(),
});

export const addMemberSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(60),
  targetAmount: z.coerce.number().int().positive('Target must be greater than zero').max(100000000).default(100000),
  goalName: z.string().trim().min(2).max(80).optional(),
  motivationalMessage: z.string().trim().max(200).optional(),
});

export const boxDepositSchema = z.object({
  date: z.coerce.date().optional(),
  paymentMethod: z.enum(['Cash', 'UPI', 'Bank Transfer', 'Other']).default('UPI'),
  note: z.string().trim().max(300).optional().default(''),
  idempotencyKey: z.string().trim().min(8).max(120).optional().nullable(),
  amount: z.coerce.number().int().positive('Amount must be greater than zero').max(100000000).optional(),
});

export const depositSchema = boxDepositSchema.extend({
  amount: z.coerce.number().finite().positive('Amount must be greater than zero').max(10000000),
  challengeId: z.string().regex(/^[a-f\d]{24}$/i, 'Invalid challenge').optional(),
});

export const cutBoxesSchema = z.object({
  amount: z.coerce.number().int().positive('Amount must be greater than zero').max(100000000),
  boxIds: z.array(z.string().regex(/^[a-f\d]{24}$/i, 'Invalid box ID')).min(1, 'Select at least one box to cut'),
  date: z.coerce.date().optional(),
  paymentMethod: z.enum(['Cash', 'UPI', 'Bank Transfer', 'Other']).default('UPI'),
  note: z.string().trim().max(300).optional().default(''),
});

export const challengeUpdateSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  targetAmount: z.coerce.number().int().positive().max(100000000).optional(),
  startDate: z.coerce.date().optional(),
  deadline: z.coerce.date().optional(),
});

export const challengeCreateSchema = z.object({
  type: z.enum(CHALLENGE_TYPES as unknown as [string, ...string[]]),
  name: z.string().trim().min(2).max(100).optional(),
  targetAmount: z.coerce.number().int().positive().max(100000000).optional(),
  boxCount: z.coerce.number().int().positive().max(1000).optional(),
  customAmounts: z.array(z.coerce.number().int().positive()).optional(),
  activate: z.boolean().optional().default(true),
});

export const profileUpdateSchema = z.object({
  name: z.string().trim().min(2).max(60).optional(),
  profileImage: z.string().max(2_000_000).optional(),
  goalName: z.string().trim().min(2).max(80).optional(),
  motivationalMessage: z.string().trim().max(200).optional(),
  targetAmount: z.coerce.number().int().positive().max(100000000).optional(),
});

export const restoreSchema = z.object({
  version: z.number().optional(),
  exportedAt: z.string().optional(),
  profile: z
    .object({
      name: z.string().trim().min(2).max(60).optional(),
      goalName: z.string().trim().min(2).max(80).optional(),
      motivationalMessage: z.string().trim().max(200).optional(),
      targetAmount: z.coerce.number().int().positive().optional(),
      profileImage: z.string().max(2_000_000).optional(),
    })
    .optional(),
  challenges: z.array(z.any()).max(20),
  boxes: z.array(z.any()).max(1200),
  transactions: z.array(z.any()).max(5000),
});

export const objectIdSchema = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid identifier');
