import { z } from 'zod';

const getUsersQuerySchema = z.object({
  query: z.object({
    search: z.string().trim().optional(),
    role: z.enum(['PLAYER', 'OWNER', 'ADMIN']).optional(),
    status: z.enum(['ACTIVE', 'BLOCKED']).optional(),
    page: z.coerce.number().int().min(1, 'Page must be at least 1').optional().default(1),
    limit: z.coerce
      .number()
      .int()
      .min(1, 'Limit must be at least 1')
      .max(50, 'Limit must be at most 50')
      .optional()
      .default(10),
  }),
});

const updateUserRoleSchema = z.object({
  params: z.object({
    id: z.string({ required_error: 'User ID is required' }).uuid('Invalid user ID format'),
  }),
  body: z.object({
    role: z.enum(['PLAYER', 'OWNER', 'ADMIN'], {
      required_error: 'Role is required',
    }),
  }),
});

const updateUserStatusSchema = z.object({
  params: z.object({
    id: z.string({ required_error: 'User ID is required' }).uuid('Invalid user ID format'),
  }),
  body: z.object({
    status: z.enum(['ACTIVE', 'BLOCKED'], {
      required_error: 'Status is required',
    }),
  }),
});

const userIdParamSchema = z.object({
  params: z.object({
    id: z.string({ required_error: 'User ID is required' }).uuid('Invalid user ID format'),
  }),
});

export const UserValidation = {
  getUsersQuerySchema,
  updateUserRoleSchema,
  updateUserStatusSchema,
  userIdParamSchema,
};
