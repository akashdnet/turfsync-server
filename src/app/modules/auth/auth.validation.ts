import { z } from 'zod';

const signupSchema = z.object({
  body: z.object({
    name: z
      .string({ required_error: 'Name is required' })
      .trim()
      .min(2, 'Name must be at least 2 characters')
      .max(80, 'Name must be at most 80 characters'),
    email: z
      .string({ required_error: 'Email is required' })
      .trim()
      .toLowerCase()
      .email('Please provide a valid email address'),
    password: z
      .string({ required_error: 'Password is required' })
      .min(6, 'Password must be at least 6 characters')
      .max(64, 'Password must be at most 64 characters'),
    // Public signup restricts role selection to PLAYER or OWNER (never ADMIN).
    role: z.enum(['PLAYER', 'OWNER']).optional().default('PLAYER'),
  }),
});

const loginSchema = z.object({
  body: z.object({
    email: z
      .string({ required_error: 'Email is required' })
      .trim()
      .toLowerCase()
      .email('Please provide a valid email address'),
    password: z
      .string({ required_error: 'Password is required' })
      .min(1, 'Password is required'),
  }),
});

const googleLoginSchema = z.object({
  body: z.object({
    idToken: z
      .string({ required_error: 'Google ID token is required' })
      .min(10, 'Invalid Google ID token'),
  }),
});

export const AuthValidation = {
  signupSchema,
  loginSchema,
  googleLoginSchema,
};
