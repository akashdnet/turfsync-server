import type { UserRole } from '@prisma/client';
import type { RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import AppError from '../utils/AppError';
import catchAsync from '../utils/catchAsync';
import prisma from '../utils/prisma';

interface DecodedTokenPayload {
  id: string;
  email: string;
  role: UserRole;
}

const isDecodedTokenPayload = (value: unknown): value is DecodedTokenPayload => {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.id === 'string' &&
    typeof candidate.email === 'string' &&
    typeof candidate.role === 'string'
  );
};

const extractToken = (authHeader: string | undefined, cookies: unknown): string | undefined => {
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const bearerToken = authHeader.slice(7).trim();
    if (bearerToken.length > 0) {
      return bearerToken;
    }
  }

  if (typeof cookies === 'object' && cookies !== null) {
    const cookieMap = cookies as Record<string, unknown>;
    if (typeof cookieMap.accessToken === 'string' && cookieMap.accessToken.trim().length > 0) {
      return cookieMap.accessToken.trim();
    }
  }

  return undefined;
};

const authGuard = (...requiredRoles: UserRole[]): RequestHandler =>
  catchAsync(async (req, _res, next) => {
    const token = extractToken(req.headers.authorization, req.cookies);

    if (!token) {
      throw new AppError(401, 'You are not authorized. Please login.');
    }

    const jwtSecret = process.env.JWT_SECRET;
    if (!jwtSecret) {
      throw new AppError(500, 'JWT_SECRET is not configured.');
    }

    let decoded: unknown;
    try {
      decoded = jwt.verify(token, jwtSecret);
    } catch {
      throw new AppError(401, 'Invalid or expired token.');
    }

    if (!isDecodedTokenPayload(decoded)) {
      throw new AppError(401, 'Invalid or expired token.');
    }

    // Real-time DB check ensures blocked or soft-deleted users are rejected immediately,
    // even while holding an otherwise unexpired JWT.
    const user = await prisma.user.findUnique({
      where: { id: decoded.id },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        status: true,
        isDeleted: true,
      },
    });

    if (!user || user.isDeleted) {
      throw new AppError(401, 'User account no longer exists.');
    }

    if (user.status === 'BLOCKED') {
      throw new AppError(403, 'Your account has been blocked by an administrator.');
    }

    if (requiredRoles.length > 0 && !requiredRoles.includes(user.role)) {
      throw new AppError(403, 'You do not have permission to perform this action.');
    }

    req.user = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
    };

    next();
  });

export default authGuard;
