const axios = require('axios');
const config = require('./config');

let rpcId = 0;

async function jsonRpc(url, service, method, args) {
  rpcId += 1;
  const { data } = await axios.post(
    `${url}/jsonrpc`,
    {
      jsonrpc: '2.0',
      method: 'call',
      params: { service, method, args },
      id: rpcId,
    },
    { headers: { 'Content-Type': 'application/json' } }
  );

  if (data.error) {
    const msg = data.error.data?.message || data.error.message || JSON.stringify(data.error);
    throw new Error(`Odoo RPC error: ${msg}`);
  }
  return data.result;
}

let resolvedDb = null;

/**
 * Figures out which database to use. If ODOO_DB is set in .env, use it as-is.
 * Otherwise try db.list() (only works if the instance exposes it — many
 * Odoo Online/SaaS instances disable this for security), and as a last
 * resort fall back to the subdomain of ODOO_URL (e.g. https://acme.odoo.com -> "acme"),
 * which is the database name on most Odoo Online instances.
 */
async function resolveDb() {
  if (resolvedDb) return resolvedDb;

  const { url, db } = config.odoo;
  if (db) {
    resolvedDb = db;
    return resolvedDb;
  }

  try {
    const list = await jsonRpc(url, 'db', 'list', []);
    if (Array.isArray(list) && list.length > 0) {
      resolvedDb = list[0];
      console.log(`[odooClient] ODOO_DB not set — auto-detected "${resolvedDb}" via db.list()`);
      return resolvedDb;
    }
  } catch (err) {
    // db.list() is disabled on most Odoo Online/SaaS instances — expected, fall through.
  }

  const hostname = new URL(url).hostname; // e.g. acme.odoo.com
  const guess = hostname.split('.')[0];
  if (guess && hostname.endsWith('.odoo.com')) {
    resolvedDb = guess;
    console.log(`[odooClient] ODOO_DB not set — guessing "${resolvedDb}" from the URL subdomain`);
    return resolvedDb;
  }

  throw new Error(
    'Could not determine ODOO_DB automatically. Set it explicitly in .env — see README for how to find it.'
  );
}

async function authenticate() {
  const { url, username, password } = config.odoo;
  if (!url || !username || !password) {
    throw new Error('Odoo config is incomplete — check ODOO_URL/ODOO_USERNAME/ODOO_PASSWORD in .env');
  }
  const db = await resolveDb();
  const uid = await jsonRpc(url, 'common', 'login', [db, username, password]);
  if (!uid) {
    throw new Error(`Odoo login failed for database "${db}" — check ODOO_DB/ODOO_USERNAME/ODOO_PASSWORD.`);
  }
  return { uid, db };
}

/**
 * Splits total hours evenly across N tasks, rounded to 2 decimals, with the
 * last task absorbing any leftover rounding so the sum still equals totalHours.
 * @param {number} totalHours
 * @param {number} count
 * @returns {number[]}
 */
function splitHours(totalHours, count) {
  if (count <= 0) return [];
  const raw = totalHours / count;
  const rounded = Math.round(raw * 100) / 100;
  const hours = new Array(count).fill(rounded);
  const sum = rounded * count;
  const diff = Math.round((totalHours - sum) * 100) / 100;
  hours[hours.length - 1] = Math.round((hours[hours.length - 1] + diff) * 100) / 100;
  return hours;
}

/**
 * Syncs today's Timesheet lines to match the given report items — one
 * account.analytic.line per task, with total hours split evenly across
 * however many tasks there are. Any lines this script previously created for
 * today are removed first and recreated fresh, so this stays safe to re-run
 * multiple times a day (e.g. from a post-commit hook) without piling up
 * duplicates or leaving stale entries from an earlier, smaller commit batch.
 *
 * @param {{task:string, status:string}[]} items
 * @param {number} totalHours
 * @returns {Promise<number[]>} ids of the created lines
 */
async function syncTimesheetEntries(items, totalHours) {
  const { url, password, projectId, taskId } = config.odoo;
  const { uid, db } = await authenticate();
  const targetDate = config.targetDate || new Date().toISOString().slice(0, 10);

  const domain = [
    ['user_id', '=', uid],
    ['date', '=', targetDate],
  ];
  if (projectId) domain.push(['project_id', '=', projectId]);

  const existingIds = await jsonRpc(url, 'object', 'execute_kw', [
    db, uid, password, 'account.analytic.line', 'search', [domain],
  ]);

  if (existingIds && existingIds.length > 0) {
    await jsonRpc(url, 'object', 'execute_kw', [
      db, uid, password, 'account.analytic.line', 'unlink', [existingIds],
    ]);
  }

  if (items.length === 0) return [];

  const hoursPerTask = splitHours(Number(totalHours), items.length);

  const lines = items.map((item, i) => {
    const values = {
      name: item.task,
      unit_amount: hoursPerTask[i],
      date: targetDate,
    };
    if (projectId) values.project_id = projectId;
    if (taskId) values.task_id = taskId;
    return values;
  });

  const ids = await jsonRpc(url, 'object', 'execute_kw', [
    db, uid, password, 'account.analytic.line', 'create', [lines],
  ]);

  return ids;
}

module.exports = { syncTimesheetEntries };