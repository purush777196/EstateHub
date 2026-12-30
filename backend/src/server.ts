import { createApp } from './app.js';
import { disconnectDatabase } from './config/database.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';

const app = createApp();

const server = app.listen(env.PORT, () => {
  logger.info(
    {
      port: env.PORT,
      apiPrefix: env.API_PREFIX,
      docsUrl: `http://localhost:${env.PORT}${env.API_PREFIX}/docs`,
    },
    'EstateHub Backend listening',
  );
});

async function shutdown(signal: string) {
  logger.info({ signal }, 'Received shutdown signal; closing HTTP server and database pool');
  server.close(async (closeErr) => {
    if (closeErr) {
      logger.error({ err: closeErr.message }, 'Error closing HTTP server');
      process.exit(1);
    }
    try {
      await disconnectDatabase();
      logger.info('PostgreSQL connection disconnected cleanly');
      process.exit(0);
    } catch (dbErr) {
      logger.error(
        { err: dbErr instanceof Error ? dbErr.message : 'UnknownError' },
        'Failed to disconnect database cleanly',
      );
      process.exit(1);
    }
  });
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
