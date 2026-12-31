var fs = require('node:fs/promises');
var path = require('node:path');
var Client = require('pg').Client;
var postgresConfig = require('../lib/postgres-config');

async function migrate(connectionString) {
  if (!connectionString) throw new Error('DATABASE_URL is required');
  var client = new Client(postgresConfig(connectionString));
  await client.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(728345901)');
    await client.query('CREATE TABLE IF NOT EXISTS schema_migrations (filename text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
    var directory = path.join(__dirname, '..', 'migrations');
    var files = (await fs.readdir(directory)).filter(function (name) { return name.endsWith('.sql'); }).sort();
    var applied = await client.query('SELECT filename FROM schema_migrations');
    var completed = new Set(applied.rows.map(function (row) { return row.filename; }));
    for (var i = 0; i < files.length; i++) {
      if (completed.has(files[i])) continue;
      await client.query(await fs.readFile(path.join(directory, files[i]), 'utf8'));
      await client.query('INSERT INTO schema_migrations(filename) VALUES ($1)', [files[i]]);
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    await client.end();
  }
}

module.exports = migrate;
if (require.main === module) {
  migrate(process.env.DIRECT_URL || process.env.DATABASE_URL).then(function () {
    console.log('Migrations complete');
  }).catch(function (err) {
    console.error('Migration failed:', err.message);
    process.exitCode = 1;
  });
}
