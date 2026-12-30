'use strict';

const { createDatabase } = require('./database');
const path = require('node:path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

async function main() {
  const db = createDatabase();
  try {
    if (process.argv[2] === 'schema') {
      process.stdout.write(`${db.fullSchemaSql()}\n`);
    } else if (process.argv[2] === 'init') {
      await db.migrate();
      console.log(`Rebuild schema ready (${db.dialect}); no legacy data imported.`);
    } else if (process.argv[2] === 'bootstrap') {
      await db.migrate();
      if (await db.models.users.count()) throw new Error('Bootstrap is allowed only before the first account');
      const { identity, passwordStrength } = require('./identity');
      const bcrypt = require('bcryptjs');
      const password = process.env.KMS_BOOTSTRAP_PASSWORD;
      if (!passwordStrength(password)) throw new Error('Set a strong KMS_BOOTSTRAP_PASSWORD; it will not be printed');
      await db.write(async (transaction) => {
        const service = identity(db);
        const p = await service.person({ nationalId: process.env.KMS_ADMIN_NATIONAL_ID,
          firstName: process.env.KMS_ADMIN_FIRST_NAME, lastName: process.env.KMS_ADMIN_LAST_NAME }, transaction);
        const account = await service.accountInside(p.personId, {
          username: process.env.KMS_ADMIN_EMAIL, email: process.env.KMS_ADMIN_EMAIL
        }, ['admin'], transaction);
        await db.models.users.update({ passwordHash: await bcrypt.hash(password, 12) }, {
          where: { userId: account.userId }, transaction
        });
      });
      console.log('Administrator created; change the supplied temporary password on first login.');
    } else {
      throw new Error('Usage: node rebuild/cli.js init|schema|bootstrap');
    }
  } finally {
    await db.sequelize.close();
  }
}
main().catch((error) => { console.error(error.message); process.exitCode = 1; });
