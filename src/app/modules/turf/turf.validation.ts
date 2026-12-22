import { z } from 'zod';

const sportTypeEnum = z.enum(['FOOTBALL', 'CRICKET', 'BADMINTON', 'TENNIS']);

const createTurfBodySchema = z.object({
  name: z
    .string({ required_error: 'Turf name is required' })
    .trim()
    .min(3, 'Turf name must be at least 3 characters')
    .max(120, 'Turf name must be at most 120 characters'),
  location: z
    .string({ required_error: 'Location is required' })
    .trim()
    .min(2, 'Location must be at least 2 characters')
    .max(150, 'Location must be at most 150 characters'),
  sportType: sportTypeEnum,
  pricePerHour: z
    .number({ required_error: 'Price per hour is required' })
    .int('Price per hour must be an integer')
    .min(100, 'Price per hour must be at least 100')
    .max(100000, 'Price per hour must be at most 100000'),
  imageUrl: z
    .string({ required_error: 'Image URL is required' })
    .trim()
    .url('Please provide a valid image URL'),
  description: z
    .string({ required_error: 'Description is required' })
    .trim()
    .min(10, 'Description must be at least 10 characters')
    .max(2000, 'Description must be at most 2000 characters'),
});

const getTurfsQuerySchema = z.object({
  query: z.object({
    search: z.string().trim().optional(),
    sportType: sportTypeEnum.optional(),
    location: z.string().trim().optional(),
    minPrice: z.coerce.number().min(0, 'minPrice must be at least 0').optional(),
    maxPrice: z.coerce.number().min(0, 'maxPrice must be at least 0').optional(),
    sortBy: z.enum(['newest', 'price_asc', 'price_desc']).optional().default('newest'),
    page: z.coerce.number().int().min(1, 'Page must be at least 1').optional().default(1),
    limit: z.coerce
      .number()
      .int()
      .min(1, 'Limit must be at least 1')
      .max(50, 'Limit must be at most 50')
      .optional()
      .default(6),
  }),
});

const createTurfSchema = z.object({
  body: createTurfBodySchema,
});

const updateTurfSchema = z.object({
  params: z.object({
    id: z.string({ required_error: 'Turf ID is required' }).uuid('Invalid turf ID format'),
  }),
  body: createTurfBodySchema
    .partial()
    .extend({
      isActive: z.boolean().optional(),
    }),
});

const turfIdParamSchema = z.object({
  params: z.object({
    id: z.string({ required_error: 'Turf ID is required' }).uuid('Invalid turf ID format'),
  }),
});

export const TurfValidation = {
  getTurfsQuerySchema,
  createTurfSchema,
  updateTurfSchema,
  turfIdParamSchema,
};
