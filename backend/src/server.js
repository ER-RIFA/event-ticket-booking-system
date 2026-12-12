
require('dotenv').config();

const { getJwtSecret } = require('./utils/jwtSecret');
const { createDatabase } = require('./config/database');
const {
  createPostgresDatabase,
  initializePostgresDatabase,
} = require('./config/postgresDatabase');
const { createApp } = require('./app');

async function startServer() {
  const isProduction = process.env.NODE_ENV === 'production';

  let db;
  let server;

  try {
    if (isProduction) {
      getJwtSecret();

      console.log('Connecting to Neon PostgreSQL...');

      db = createPostgresDatabase();

      await db.query('SELECT 1');

      await initializePostgresDatabase(db);

      console.log('Neon PostgreSQL connected and schema verified.');
    } else {
      db = createDatabase();

      console.log('Using local SQLite database.');
    }

    const app = createApp(db);
    const port = Number(process.env.PORT) || 4000;

    server = app.listen(port, () => {
      console.log(`API listening on port ${port}`);
    });

    let shuttingDown = false;

    async function shutdown() {
      if (shuttingDown) return;
      shuttingDown = true;

      console.log('Shutting down API...');

      server.close(async () => {
        try {
          if (isProduction) {
            await db.end();
          } else {
            db.close();
          }

          console.log('Database connection closed.');
          process.exit(0);
        } catch (error) {
          console.error('Shutdown error:', error);
          process.exit(1);
        }
      });
    }

    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);

  } catch (error) {
    console.error('API startup failed:', error);

    if (db) {
      if (isProduction) {
        await db.end().catch(() => {});
      } else {
        db.close();
      }
    }

    process.exitCode = 1;
  }
}

startServer();
