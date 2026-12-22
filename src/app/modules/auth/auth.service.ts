import type { User, UserRole, UserStatus } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { OAuth2Client } from 'google-auth-library';
import jwt, { type SignOptions } from 'jsonwebtoken';
import AppError from '../../utils/AppError';
import { appCache } from '../../utils/cache';
import prisma from '../../utils/prisma';

const SALT_ROUNDS = 10;

export interface SanitizedUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  status: UserStatus;
  avatarUrl: string | null;
  createdAt: Date;
}

export interface AuthResult {
  accessToken: string;
  user: SanitizedUser;
}

export interface SignupPayload {
  name: string;
  email: string;
  password: string;
  role?: 'PLAYER' | 'OWNER';
}

export interface LoginPayload {
  email: string;
  password: string;
}

const signAccessToken = (payload: { id: string; email: string; role: UserRole }): string => {
  const jwtSecret = process.env.JWT_SECRET;
  if (!jwtSecret) {
    throw new AppError(500, 'JWT_SECRET is not configured.');
  }

  const expiresIn = (process.env.JWT_EXPIRES_IN || '7d') as SignOptions['expiresIn'];
  return jwt.sign(payload, jwtSecret, { expiresIn });
};

const sanitizeUser = (
  user: Pick<User, 'id' | 'name' | 'email' | 'role' | 'status' | 'avatarUrl' | 'createdAt'>,
): SanitizedUser => ({
  id: user.id,
  name: user.name,
  email: user.email,
  role: user.role,
  status: user.status,
  avatarUrl: user.avatarUrl,
  createdAt: user.createdAt,
});

const signup = async (payload: SignupPayload): Promise<AuthResult> => {
  const email = payload.email.trim().toLowerCase();
  const name = payload.name.trim();
  const role: UserRole = payload.role ?? 'PLAYER';

  const existingUser = await prisma.user.findUnique({
    where: { email },
    select: { id: true },
  });

  if (existingUser) {
    throw new AppError(409, 'An account with this email already exists.');
  }

  const passwordHash = await bcrypt.hash(payload.password, SALT_ROUNDS);

  const user = await prisma.user.create({
    data: {
      name,
      email,
      passwordHash,
      role,
    },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      status: true,
      avatarUrl: true,
      createdAt: true,
    },
  });

  const accessToken = signAccessToken({
    id: user.id,
    email: user.email,
    role: user.role,
  });

  appCache.invalidateByPrefix('dashboard:');

  return {
    accessToken,
    user: sanitizeUser(user),
  };
};

const login = async (payload: LoginPayload): Promise<AuthResult> => {
  const email = payload.email.trim().toLowerCase();

  const user = await prisma.user.findUnique({
    where: { email },
    select: {
      id: true,
      name: true,
      email: true,
      passwordHash: true,
      role: true,
      status: true,
      isDeleted: true,
      avatarUrl: true,
      createdAt: true,
    },
  });

  if (!user || user.isDeleted || !user.passwordHash) {
    throw new AppError(401, 'Invalid email or password.');
  }

  if (user.status === 'BLOCKED') {
    throw new AppError(403, 'Your account has been blocked by an administrator.');
  }

  const isPasswordValid = await bcrypt.compare(payload.password, user.passwordHash);
  if (!isPasswordValid) {
    throw new AppError(401, 'Invalid email or password.');
  }

  const accessToken = signAccessToken({
    id: user.id,
    email: user.email,
    role: user.role,
  });

  return {
    accessToken,
    user: sanitizeUser(user),
  };
};

const googleLogin = async (idToken: string): Promise<AuthResult> => {
  const googleClientId = process.env.GOOGLE_CLIENT_ID;
  if (!googleClientId) {
    throw new AppError(500, 'GOOGLE_CLIENT_ID is not configured.');
  }

  const client = new OAuth2Client(googleClientId);

  let ticketPayload;
  try {
    const ticket = await client.verifyIdToken({
      idToken,
      audience: googleClientId,
    });
    ticketPayload = ticket.getPayload();
  } catch {
    throw new AppError(401, 'Invalid or expired Google ID token.');
  }

  if (!ticketPayload?.email || !ticketPayload.sub) {
    throw new AppError(400, 'Invalid Google token payload.');
  }

  const email = ticketPayload.email.trim().toLowerCase();
  const googleId = ticketPayload.sub;
  const name = ticketPayload.name?.trim() || email.split('@')[0];
  const avatarUrl = ticketPayload.picture ?? null;

  const existingUser = await prisma.user.findUnique({
    where: { email },
    select: {
      id: true,
      name: true,
      email: true,
      googleId: true,
      avatarUrl: true,
      role: true,
      status: true,
      isDeleted: true,
      createdAt: true,
    },
  });

  let user: SanitizedUser;

  if (existingUser) {
    if (existingUser.isDeleted) {
      throw new AppError(401, 'User account no longer exists.');
    }

    if (existingUser.status === 'BLOCKED') {
      throw new AppError(403, 'Your account has been blocked by an administrator.');
    }

    // Link Google identity to existing email account without losing its role or history.
    if (!existingUser.googleId || (!existingUser.avatarUrl && avatarUrl)) {
      const updatedUser = await prisma.user.update({
        where: { id: existingUser.id },
        data: {
          googleId: existingUser.googleId ?? googleId,
          avatarUrl: existingUser.avatarUrl ?? avatarUrl,
        },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          status: true,
          avatarUrl: true,
          createdAt: true,
        },
      });
      user = sanitizeUser(updatedUser);
    } else {
      user = sanitizeUser(existingUser);
    }
  } else {
    const createdUser = await prisma.user.create({
      data: {
        name,
        email,
        googleId,
        avatarUrl,
        role: 'PLAYER',
        passwordHash: null,
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        status: true,
        avatarUrl: true,
        createdAt: true,
      },
    });
    user = sanitizeUser(createdUser);
    appCache.invalidateByPrefix('dashboard:');
  }

  // Issue the same signed Express JWT used by email/password auth for uniform RBAC checks.
  const accessToken = signAccessToken({
    id: user.id,
    email: user.email,
    role: user.role,
  });

  return {
    accessToken,
    user,
  };
};

const getMe = async (userId: string): Promise<SanitizedUser> => {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      status: true,
      isDeleted: true,
      avatarUrl: true,
      createdAt: true,
    },
  });

  if (!user || user.isDeleted) {
    throw new AppError(401, 'User account no longer exists.');
  }

  return sanitizeUser(user);
};

export const AuthService = {
  signup,
  login,
  googleLogin,
  getMe,
};
