
require('dotenv').config();

const { getJwtSecret } = require('./utils/jwtSecret');
const { createDatabase } = require('./config/database');
const { createApp } = require('./app');

if (process.env.NODE_ENV === 'production') {
  getJwtSecret();
}

const db = createDatabase();

const port = Number(process.env.PORT) || 4000;

const server = createApp(db).listen(port, () => {
  console.log(`API listening on port ${port}`);
});

function shutdown() {
  server.close(() => {
    db.close();
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
