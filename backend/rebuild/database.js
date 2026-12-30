'use strict';

const fs = require('fs');
const path = require('path');
const { Sequelize, DataTypes, Transaction } = require('sequelize');
const schema = require('./schema');

const quote = (value) => `\`${value}\``;
const columnsSql = (values) => values.map(quote).join(', ');
const defaultStorage = path.resolve(__dirname, '../data/kms-rebuild.sqlite');

function createDatabase(options = {}) {
  const dialect = options.dialect || process.env.KMS_DB_DIALECT;
  if (!['sqlite', 'mysql'].includes(dialect)) {
    throw new Error('Set KMS_DB_DIALECT explicitly to sqlite or mysql');
  }
  const storage = path.resolve(__dirname, '..', options.storage || process.env.KMS_DB_STORAGE || defaultStorage);
  if (dialect === 'sqlite' && !options.test) {
    throw new Error('SQLite is restricted to isolated automated tests; production requires MySQL 8');
  }
  if (options.test && dialect === 'sqlite') {
    if (!options.storage || !options.testDirectory ||
        path.dirname(storage) !== path.resolve(options.testDirectory) ||
        !path.basename(options.testDirectory).startsWith('kms-test-') ||
        storage === defaultStorage) {
      throw new Error('Tests require their own kms-test-* directory and SQLite file');
    }
  }
  let sequelize;
  if (dialect === 'sqlite') {
    const legacyPaths = [path.resolve(__dirname, '../../database.sqlite'), path.resolve(__dirname, '../database.sqlite')];
    if (legacyPaths.includes(storage)) throw new Error('Legacy database paths are not rebuild targets');
    fs.mkdirSync(path.dirname(storage), { recursive: true });
    sequelize = new Sequelize({ dialect, storage, logging: false,
      retry: { max: 0 }, pool: { max: 1, min: 0 } });
  } else {
    const name = options.database || process.env.KMS_DB_NAME;
    if (options.test ? !/^kms_rebuild_test_[a-f0-9]{16}$/.test(name || '') : name !== 'kms') {
      throw new Error(options.test ? 'Tests require a randomly named kms_rebuild_test_* database' :
        'KMS_DB_NAME must be kms for the MySQL 8 operating database');
    }
    const ssl = options.ssl === undefined ? process.env.KMS_DB_SSL === 'true' : options.ssl;
    sequelize = new Sequelize(name, options.user ?? process.env.KMS_DB_USER, options.password ?? process.env.KMS_DB_PASSWORD, {
      dialect, host: options.host ?? process.env.KMS_DB_HOST, port: Number(options.port ?? process.env.KMS_DB_PORT ?? 3306),
      logging: false, retry: { max: 0 },
      dialectOptions: ssl ? { ssl: {
        rejectUnauthorized: true,
        ...(process.env.KMS_DB_SSL_CA ? { ca: fs.readFileSync(process.env.KMS_DB_SSL_CA, 'utf8') } : {})
      } } : {}
    });
  }

  const types = {
    integer: () => DataTypes.INTEGER, text: () => DataTypes.TEXT,
    string: (f) => DataTypes.STRING(f.length), boolean: () => DataTypes.BOOLEAN,
    date: () => DataTypes.DATEONLY, datetime: () => DataTypes.DATE
  };
  const models = {};
  for (const [name, definition] of Object.entries(schema)) {
    const attributes = Object.fromEntries(Object.entries(definition.fields).map(([key, f]) => [key, {
      type: types[f.type](f), allowNull: !!f.nullable, primaryKey: !!f.primaryKey,
      autoIncrement: !!f.autoIncrement, unique: !!f.unique,
      ...(f.defaultValue !== undefined ? { defaultValue: f.defaultValue } : {}),
      ...(f.references ? { references: { model: f.references[0], key: f.references[1] },
        onDelete: 'RESTRICT', onUpdate: 'RESTRICT' } : {})
    }]));
    models[name] = sequelize.define(name, attributes, { tableName: name, timestamps: false });
  }

  function ddl(name, definition) {
    const primary = Object.entries(definition.fields).filter(([, f]) => f.primaryKey).map(([k]) => k);
    const parts = [];
    const references = [];
    for (const [key, f] of Object.entries(definition.fields)) {
      const sqlType = { integer: 'INTEGER', text: 'TEXT', boolean: dialect === 'sqlite' ? 'INTEGER' : 'BOOLEAN',
        date: 'DATE', datetime: 'DATETIME' }[f.type] || `VARCHAR(${f.length})`;
      let line = `${quote(key)} ${sqlType}`;
      if (f.autoIncrement && dialect === 'sqlite') line += ' PRIMARY KEY AUTOINCREMENT';
      else {
        if (!f.nullable) line += ' NOT NULL';
        if (f.autoIncrement) line += ' AUTO_INCREMENT';
      }
      if (f.unique) line += ' UNIQUE';
      if (f.defaultValue !== undefined) line += ` DEFAULT ${sequelize.escape(f.defaultValue)}`;
      parts.push(line);
      if (f.references) references.push(`FOREIGN KEY (${quote(key)}) REFERENCES ${quote(f.references[0])} (${quote(f.references[1])}) ON DELETE RESTRICT ON UPDATE RESTRICT`);
    }
    parts.push(...references);
    if (!(dialect === 'sqlite' && primary.some((k) => definition.fields[k].autoIncrement))) {
      parts.push(`PRIMARY KEY (${columnsSql(primary)})`);
    }
    for (const unique of definition.unique || []) parts.push(`UNIQUE (${columnsSql(unique)})`);
    for (const fk of definition.foreignKeys || []) {
      parts.push(`FOREIGN KEY (${columnsSql(fk.columns)}) REFERENCES ${quote(fk.table)} (${columnsSql(fk.target)}) ON DELETE RESTRICT ON UPDATE RESTRICT`);
    }
    for (const check of definition.checks || []) parts.push(`CHECK (${check})`);
    return `CREATE TABLE ${quote(name)} (\n  ${parts.join(',\n  ')}\n)${dialect === 'mysql' ? ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci' : ''}`;
  }

  async function migrate() {
    await sequelize.authenticate();
    if (dialect === 'mysql') {
      const [[server]] = await sequelize.query('SELECT VERSION() AS version');
      if (!/^8\./.test(server.version) || /mariadb/i.test(server.version)) {
        throw new Error(`KMS requires Oracle MySQL 8; connected server is ${server.version}`);
      }
    }
    if (dialect === 'sqlite') await sequelize.query('PRAGMA foreign_keys = ON');
    const tables = await sequelize.getQueryInterface().showAllTables();
    if (tables.includes('schema_migrations')) {
      const version = await models.schema_migrations.findByPk(1);
      if (!version) throw new Error('Incomplete schema migration; use a new empty database');
      return;
    }
    if (tables.length) throw new Error('Refusing to initialize a non-empty unversioned database');
    const apply = async (transaction) => {
      for (const [name, definition] of Object.entries(schema)) {
        await sequelize.query(ddl(name, definition), { transaction });
      }
      await models.write_locks.create({ lockId: 1 }, { transaction });
      await models.schema_migrations.create({ version: 1, appliedAt: new Date() }, { transaction });
    };
    // SQLite DDL is transactional. MySQL DDL commits implicitly; the version is
    // recorded only after successful completion, and incomplete schemas fail closed.
    if (dialect === 'sqlite') await sequelize.transaction({ type: Transaction.TYPES.IMMEDIATE }, apply);
    else await apply();
  }

  // All writers take the same cross-process DB lock, including authorization
  // reads that must remain valid through the write. Retry the *whole* transaction.
  // Sequelize's SQLite dialect shares one connection per database file. Concurrent
  // BEGIN IMMEDIATE calls on that connection can cause one failed BEGIN to roll back
  // the other's transaction. Serialize BEGIN/COMMIT within this process; SQLite's
  // IMMEDIATE lock still coordinates independent processes.
  let sqliteWriteTail = Promise.resolve();
  async function writeTransaction(work) {
    for (let attempt = 0; ; attempt += 1) {
      try {
        return await sequelize.transaction(dialect === 'sqlite' ? { type: Transaction.TYPES.IMMEDIATE } : {}, async (transaction) => {
          if (dialect === 'mysql') await models.write_locks.findByPk(1, { transaction, lock: transaction.LOCK.UPDATE });
          return work(transaction);
        });
      } catch (error) {
        const code = error.original?.code;
        if (!['SQLITE_BUSY', 'ER_LOCK_DEADLOCK', 'ER_LOCK_WAIT_TIMEOUT'].includes(code) || attempt >= 5) throw error;
        await new Promise((resolve) => setTimeout(resolve, 15 * (attempt + 1)));
      }
    }
  }
  async function write(work) {
    if (dialect !== 'sqlite') return writeTransaction(work);
    const previous = sqliteWriteTail;
    let release;
    sqliteWriteTail = new Promise((resolve) => { release = resolve; });
    await previous;
    try { return await writeTransaction(work); }
    finally { release(); }
  }
  return { sequelize, models, migrate, write, dialect, storage,
    schemaSql: () => Object.entries(schema).map(([n, d]) => `${ddl(n, d)};`).join('\n\n'),
    fullSchemaSql: () => {
      if (dialect !== 'mysql' || options.test) throw new Error('Full schema export requires the kms MySQL database');
      return [
        '-- KMS MySQL 8 schema. Run only against a NEW server/database; never against a legacy database.',
        'CREATE DATABASE `kms` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;',
        'USE `kms`;',
        Object.entries(schema).map(([n, d]) => `${ddl(n, d)};`).join('\n\n'),
        'INSERT INTO `write_locks` (`lockId`) VALUES (1);',
        'INSERT INTO `schema_migrations` (`version`, `appliedAt`) VALUES (1, CURRENT_TIMESTAMP);'
      ].join('\n\n');
    } };
}

module.exports = { createDatabase };
