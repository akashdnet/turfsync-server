import type { ErrorRequestHandler } from 'express';
import { Prisma } from '@prisma/client';
import { ZodError } from 'zod';
import AppError from '../utils/AppError';

interface ErrorSource {
  path: string | number;
  message: string;
}

const globalErrorHandler: ErrorRequestHandler = (err: unknown, _req, res, _next): void => {
  let statusCode = 500;
  let message = 'Internal Server Error';
  let errorSources: ErrorSource[] = [];

  if (err instanceof ZodError) {
    statusCode = 400;
    message = 'Validation error';
    errorSources = err.issues.map((issue) => ({
      path: issue.path[issue.path.length - 1] ?? '',
      message: issue.message,
    }));
  } else if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      statusCode = 409;
      const target = Array.isArray(err.meta?.target)
        ? err.meta.target.join(', ')
        : typeof err.meta?.target === 'string'
          ? err.meta.target
          : 'field';
      message = `Duplicate value for ${target}`;
      errorSources = [{ path: target, message }];
    } else if (err.code === 'P2025') {
      statusCode = 404;
      message = 'Record not found';
      errorSources = [{ path: '', message }];
    } else if (err.code === 'P2003') {
      statusCode = 400;
      message = 'Invalid reference constraint';
      errorSources = [{ path: '', message }];
    } else {
      statusCode = 400;
      message = 'Database request error';
      errorSources = [{ path: err.code, message: err.message }];
    }
  } else if (err instanceof AppError) {
    statusCode = err.statusCode;
    message = err.message;
    errorSources = [{ path: '', message: err.message }];
  } else if (err instanceof Error) {
    message = err.message || message;
    errorSources = [{ path: '', message }];
  }

  const responseBody: {
    success: false;
    statusCode: number;
    message: string;
    errorSources: ErrorSource[];
    stack?: string;
  } = {
    success: false,
    statusCode,
    message,
    errorSources,
  };

  if (process.env.NODE_ENV === 'development' && err instanceof Error && err.stack) {
    responseBody.stack = err.stack;
  }

  res.status(statusCode).json(responseBody);
};

export default globalErrorHandler;
