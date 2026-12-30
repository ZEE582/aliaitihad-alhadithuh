'use strict';

const path = require('node:path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });
const { createDatabase } = require('./database');
const { createApp } = require('./app');

async function start() {
  if (process.env.KMS_DB_DIALECT !== 'mysql' || process.env.KMS_DB_NAME !== 'kms') {
    throw new Error('KMS runtime requires MySQL 8 with KMS_DB_NAME=kms; SQLite is test-only');
  }
  const db = createDatabase();
  await db.migrate();
  const app = createApp(db);
  const port = Number(process.env.KMS_PORT || 26043);
  const server = app.listen(port, () => console.log(`KMS rebuild listening on ${port} (${db.dialect})`));
  const close = () => server.close(() => db.sequelize.close().then(() => process.exit(0)));
  process.on('SIGINT', close);
  process.on('SIGTERM', close);
}
start().catch((error) => { console.error(error.message); process.exitCode = 1; });
