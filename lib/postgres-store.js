var Pool = require('pg').Pool;

function createStore(connectionString) {
  var pool = new Pool({ connectionString: connectionString });

  return {
    initialize: async function (seed) {
      await pool.query('CREATE TABLE IF NOT EXISTS shopledger_state (id integer PRIMARY KEY CHECK (id = 1), document jsonb NOT NULL)');
      if (seed) {
        await pool.query('INSERT INTO shopledger_state (id, document) VALUES (1, $1::jsonb) ON CONFLICT (id) DO NOTHING', [JSON.stringify(seed)]);
      }
    },
    read: async function () {
      var result = await pool.query('SELECT document FROM shopledger_state WHERE id = 1');
      if (!result.rows.length) throw new Error('ShopLedger database has not been initialized');
      return result.rows[0].document;
    },
    transact: async function (operation) {
      var client = await pool.connect();
      try {
        await client.query('BEGIN');
        var result = await client.query('SELECT document FROM shopledger_state WHERE id = 1 FOR UPDATE');
        if (!result.rows.length) throw new Error('ShopLedger database has not been initialized');
        var document = result.rows[0].document;
        var value = await operation(document);
        await client.query('UPDATE shopledger_state SET document = $1::jsonb WHERE id = 1', [JSON.stringify(document)]);
        await client.query('COMMIT');
        return value;
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    },
    close: function () { return pool.end(); }
  };
}

module.exports = createStore;
