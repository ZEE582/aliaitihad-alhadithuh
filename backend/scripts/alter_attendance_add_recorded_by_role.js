const path = require('path');
const sequelize = require(path.resolve(__dirname, '..', 'config', 'database.js'));

const TABLE = 'Attendances';
const COLUMN = 'recordedByRole';
const INDEX = 'uq_att_child_date_role';

async function columnExists() {
  const rows = await sequelize.query(
    `SELECT COUNT(*) AS cnt
       FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = :table
        AND COLUMN_NAME = :column`,
    { replacements: { table: TABLE, column: COLUMN }, type: sequelize.QueryTypes.SELECT }
  );
  return rows[0] && Number(rows[0].cnt) > 0;
}

async function indexExists() {
  const rows = await sequelize.query(
    `SELECT COUNT(*) AS cnt
       FROM information_schema.STATISTICS
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = :table
        AND INDEX_NAME = :index`,
    { replacements: { table: TABLE, index: INDEX }, type: sequelize.QueryTypes.SELECT }
  );
  return rows[0] && Number(rows[0].cnt) > 0;
}

async function duplicateGroups() {
  const rows = await sequelize.query(
    `SELECT child_PersonID, DATE(AttendanceDate) AS day, COUNT(*) AS cnt
       FROM \`${TABLE}\`
      GROUP BY child_PersonID, DATE(AttendanceDate)
     HAVING COUNT(*) > 1`,
    { type: sequelize.QueryTypes.SELECT }
  );
  return rows;
}

async function main() {
  const rows = await sequelize.query('SELECT DATABASE() AS dbName', {
    type: sequelize.QueryTypes.SELECT
  });
  const dbName = rows[0] ? rows[0].dbName : null;
  const apply = process.env.ALLOW_ALTER === 'true';

  console.log(`Database: ${dbName}`);
  console.log(`Mode: ${apply ? 'APPLY' : 'DRY-RUN (set ALLOW_ALTER=true to apply)'}`);

  const dupes = await duplicateGroups();
  if (dupes.length > 0) {
    console.log(`Found ${dupes.length} (child, day) groups with more than one attendance row.`);
    console.log('Resolve these duplicates before applying the unique index. Groups:');
    for (const d of dupes) {
      console.log(`  child ${d.child_PersonID} on ${String(d.day).slice(0, 10)} -> ${d.cnt} rows`);
    }
    if (apply) {
      console.log('Aborting: duplicates must be merged manually before applying.');
      process.exitCode = 1;
      return;
    }
  } else {
    console.log('No duplicate (child, day) attendance rows found.');
  }

  if (await columnExists()) {
    console.log(`Column ${COLUMN} already exists - nothing to do.`);
  } else if (apply) {
    await sequelize.query(
      `ALTER TABLE \`${TABLE}\` ADD COLUMN \`${COLUMN}\` ENUM('teacher','admin') NOT NULL DEFAULT 'teacher'`
    );
    console.log(`Added column ${COLUMN}`);
  } else {
    console.log(`Would add column ${COLUMN} ENUM('teacher','admin') NOT NULL DEFAULT 'teacher'`);
  }

  if (await indexExists()) {
    console.log(`Index ${INDEX} already exists - nothing to do.`);
  } else if (apply) {
    await sequelize.query(
      `ALTER TABLE \`${TABLE}\` ADD UNIQUE KEY \`${INDEX}\` (\`child_PersonID\`, \`AttendanceDate\`, \`${COLUMN}\`)`
    );
    console.log(`Added unique index ${INDEX}`);
  } else {
    console.log(`Would add unique index ${INDEX} (child_PersonID, AttendanceDate, ${COLUMN})`);
  }
}

(async () => {
  try {
    await main();
  } catch (err) {
    console.error('alter_attendance_add_recorded_by_role failed:', err && err.message);
    process.exit(1);
  } finally {
    await sequelize.close();
  }
})();
