import 'dotenv/config';
import type { Server } from 'http';
import app from './app';

const PORT = Number(process.env.PORT) || 5000;

let server: Server | undefined;

process.on('uncaughtException', (err: Error) => {
  console.error('Uncaught Exception detected, shutting down...', err);
  process.exit(1);
});

const startServer = (): void => {
  if (process.env.VERCEL) {
    return;
  }

  server = app.listen(PORT, () => {
    console.log(`TurfSync server is listening on port ${PORT}`);
  });
};

process.on('unhandledRejection', (reason: unknown) => {
  console.error('Unhandled Rejection detected, shutting down...', reason);
  if (server) {
    server.close(() => {
      process.exit(1);
    });
  } else {
    process.exit(1);
  }
});

startServer();
