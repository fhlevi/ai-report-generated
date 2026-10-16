const config = require('./config');

function formatDate(date) {
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

/**
 * @param {{task:string, status:string}[]} items
 * @returns {{ text: string, doneCount: number, inProgressCount: number }}
 */
function buildReportText(items) {
  const doneCount = items.filter((i) => i.status === 'done').length;
  const inProgressCount = items.filter((i) => i.status === 'in progress').length;

  const bulletLines = items
    .map((i) => `* ${i.task}\nStatus: ${i.status}`)
    .join('\n\n');

  const text = `Dear All,
Date : ${formatDate(new Date())}
Working Hours : ${config.workHours} Hours
Summary
Ticket(s) done : ${doneCount}
Ticket(s) in progress : ${inProgressCount}
This is today's report:

${bulletLines || '* No commits recorded today'}

Thank You
Sincerely,
${config.reportName}`;

  return { text, doneCount, inProgressCount };
}

module.exports = { buildReportText };
