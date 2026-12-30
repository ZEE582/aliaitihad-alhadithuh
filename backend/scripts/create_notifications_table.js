const path = require('path');
const sequelize = require(path.resolve(__dirname, '..', 'config', 'database.js'));

const TABLE = 'Notifications';

async function tableExists() {
  const rows = await sequelize.query(
    `SELECT COUNT(*) AS cnt
       FROM information_schema.TABLES
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = :table`,
    { replacements: { table: TABLE }, type: sequelize.QueryTypes.SELECT }
  );
  return rows[0] && Number(rows[0].cnt) > 0;
}

async function main() {
  const rows = await sequelize.query('SELECT DATABASE() AS dbName', {
    type: sequelize.QueryTypes.SELECT
  });
  const dbName = rows[0] ? rows[0].dbName : null;
  const apply = process.env.ALLOW_ALTER === 'true';

  console.log(`Database: ${dbName}`);
  console.log(`Mode: ${apply ? 'APPLY' : 'DRY-RUN (set ALLOW_ALTER=true to apply)'}`);

  if (await tableExists()) {
    console.log(`Table ${TABLE} already exists - nothing to do.`);
    return;
  }

  const sql = `CREATE TABLE \`${TABLE}\` (
  \`id\` INT NOT NULL AUTO_INCREMENT,
  \`userId\` INT NOT NULL,
  \`type\` VARCHAR(50) NOT NULL,
  \`title\` VARCHAR(255) NOT NULL,
  \`body\` TEXT NULL,
  \`link\` VARCHAR(255) NULL,
  \`isRead\` TINYINT(1) NOT NULL DEFAULT 0,
  \`readAt\` DATETIME NULL,
  \`createdAt\` DATETIME NOT NULL,
  \`updatedAt\` DATETIME NOT NULL,
  PRIMARY KEY (\`id\`),
  KEY \`notifications_user_created_idx\` (\`userId\`, \`createdAt\`),
  CONSTRAINT \`notifications_user_fk\` FOREIGN KEY (\`userId\`) REFERENCES \`Users\` (\`id\`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`;

  if (apply) {
    await sequelize.query(sql);
    console.log(`Created table ${TABLE}`);
  } else {
    console.log(`Would create table ${TABLE}`);
  }
}

(async () => {
  try {
    await main();
  } catch (err) {
    console.error('create_notifications_table failed:', err && err.message);
    process.exit(1);
  } finally {
    await sequelize.close();
  }
})();
