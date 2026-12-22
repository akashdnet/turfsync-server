import { z } from 'zod';

const getPaymentsQuerySchema = z.object({
  query: z.object({
    paymentStatus: z.enum(['UNPAID', 'PAID', 'FAILED']).optional(),
    search: z.string().trim().optional(),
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

export const DashboardValidation = {
  getPaymentsQuerySchema,
};
