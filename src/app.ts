import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Application, type NextFunction, type Request, type Response } from 'express';
import helmet from 'helmet';
import globalErrorHandler from './app/middlewares/globalErrorHandler';
import { apiTokenBucketLimiter } from './app/middlewares/rateLimiter';
import requestLogger from './app/middlewares/requestLogger';
import AppError from './app/utils/AppError';
import router from './routes';

const app: Application = express();

app.set('trust proxy', 1);

const normalizeOrigin = (origin: string): string => origin.trim().replace(/\/+$/, '');

const allowedOrigins = Array.from(
  new Set(
    [process.env.CLIENT_URL, 'http://localhost:3000']
      .filter((origin): origin is string => Boolean(origin && origin.trim().length > 0))
      .map(normalizeOrigin),
  ),
);

app.use(helmet());
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(normalizeOrigin(origin))) {
        callback(null, true);
        return;
      }
      callback(new AppError(403, `Origin ${origin} is not allowed by CORS`));
    },
    credentials: true,
  }),
);
app.use(express.json());
app.use(cookieParser());
app.use(requestLogger);

app.get('/', (_req: Request, res: Response) => {
  res.status(200).json({
    success: true,
    message: 'TurfSync API is running',
  });
});

app.use('/api/v1', apiTokenBucketLimiter, router);

app.use((req: Request, _res: Response, next: NextFunction) => {
  next(new AppError(404, `Route not found: ${req.originalUrl}`));
});

app.use(globalErrorHandler);

export default app;
