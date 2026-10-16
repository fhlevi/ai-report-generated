const config = require('./config');
const { getCommits } = require('./gitCommits');
const { commitsToReportItems } = require('./aiFormatter');
const { buildReportText } = require('./buildReportText');
const { syncTimesheetEntries } = require('./odooClient');
const { sendTurbifyReport } = require('./emailSender');

async function main() {
  console.log(`[report] Collecting commits for ${config.targetDate}...`);
  const commits = getCommits();

  if (commits.length === 0) {
    console.log(`[report] No commits found on ${config.targetDate} — skipping report.`);
    return;
  }
  console.log(`[report] Found ${commits.length} commit(s) on ${config.targetDate}. Asking AI to translate...`);

  const items = await commitsToReportItems(commits);
  const { text } = buildReportText(items);

  console.log('----- Email report preview -----');
  console.log(text);
  console.log('---------------------------------');
  console.log('----- Odoo timesheet lines preview -----');
  items.forEach((item) => console.log(`- [${item.status}] ${item.task}`));
  console.log('-----------------------------------------');

  // Build the list of channels to send to based on ODOO_ENABLED / TURBIFY_ENABLED.
  const tasks = [];

  if (config.turbify.enabled) {
    tasks.push({ name: 'Turbify email', promise: sendTurbifyReport(text) });
  } else {
    console.log('[report] TURBIFY_ENABLED=false — skipping Turbify email.');
  }

  if (config.odoo.enabled) {
    tasks.push({ name: 'Odoo timesheet', promise: syncTimesheetEntries(items, config.workHours) });
  } else {
    console.log('[report] ODOO_ENABLED=false — skipping Odoo timesheet sync.');
  }

  if (tasks.length === 0) {
    console.log('[report] Both channels disabled — nothing sent.');
    return;
  }

  const results = await Promise.allSettled(tasks.map((t) => t.promise));

  let hadFailure = false;
  results.forEach((result, i) => {
    const { name } = tasks[i];
    if (result.status === 'fulfilled') {
      console.log(`[report] ${name} succeeded:`, result.value);
    } else {
      console.error(`[report] ${name} failed:`, result.reason.message);
      hadFailure = true;
    }
  });

  if (hadFailure) process.exitCode = 1;
}

main().catch((err) => {
  console.error('[report] Unexpected error:', err);
  process.exitCode = 1;
});