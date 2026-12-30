'use strict';

const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const mysql = require('mysql2/promise');
const { createDatabase } = require('../database');

async function testDatabase(t) {
  if (process.env.KMS_TEST_ENGINE === 'mysql') {
    const host = process.env.KMS_MYSQL_TEST_HOST;
    const port = Number(process.env.KMS_MYSQL_TEST_PORT);
    const user = process.env.KMS_MYSQL_TEST_USER;
    const password = process.env.KMS_MYSQL_TEST_PASSWORD;
    if (!host || !port || !user || !password) throw new Error('Explicit KMS_MYSQL_TEST_* settings are required');
    const admin = await mysql.createConnection({ host, port, user, password });
    const database = `kms_rebuild_test_${crypto.randomBytes(8).toString('hex')}`;
    let db, created = false;
    try {
      const [[server]] = await admin.query('SELECT VERSION() AS version');
      if (!/^8\./.test(server.version) || /mariadb/i.test(server.version)) {
        throw new Error('KMS tests require Oracle MySQL 8, not MariaDB');
      }
      await admin.query(`CREATE DATABASE \`${database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
      created = true;
      db = createDatabase({ dialect: 'mysql', database, host, port, user, password, test: true });
      await db.migrate();
      t.after(async () => {
        try { await db.sequelize.close(); }
        finally {
          try { await admin.query(`DROP DATABASE \`${database}\``); }
          finally { await admin.end(); }
        }
      });
      return db;
    } catch (error) {
      if (db) await db.sequelize.close();
      if (created) await admin.query(`DROP DATABASE \`${database}\``);
      await admin.end();
      throw error;
    }
  }
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'kms-test-'));
  const db = createDatabase({ dialect: 'sqlite', storage: path.join(directory, 'test.sqlite'),
    test: true, testDirectory: directory });
  t.after(async () => {
    await db.sequelize.close();
    await fs.rm(directory, { recursive: true, force: true });
  });
  await db.migrate();
  return db;
}

const stamps = () => ({ createdAt: new Date(), updatedAt: new Date() });
module.exports = { testDatabase, stamps };
