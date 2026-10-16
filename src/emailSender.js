const nodemailer = require('nodemailer');
const fs = require('fs');
const path = require('path');
const config = require('./config');

// Tracks the email thread per calendar month so subsequent reports in the
// same month get sent as a reply (In-Reply-To/References) instead of a new
// email. Resets automatically once the month changes.
const STATE_FILE = path.join(__dirname, '..', 'report-thread-state.json');

function monthKey(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function monthLabel(date = new Date()) {
  return date.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
}

function loadState() {
  try {
    return JSON.parse(fs.readFileSync(STATE_FILE, 'utf-8'));
  } catch (err) {
    return {};
  }
}

function saveState(state) {
  fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));
}

/**
 * Sends the daily report email. First email of a calendar month starts a new
 * thread; every subsequent email that month is sent as a reply to it (same
 * subject line prefixed with "Re:", plus In-Reply-To/References headers) so
 * mail clients — including Turbify webmail — group them as one thread.
 * @param {string} text
 */
async function sendTurbifyReport(text) {
  const { host, port, email, appPassword, to, cc } = config.turbify;

  if (!email || !appPassword || !to) {
    throw new Error('Turbify config is incomplete — check TURBIFY_EMAIL/TURBIFY_APP_PASSWORD/TURBIFY_TO in .env');
  }

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465, // SSL for 465, STARTTLS otherwise
    auth: { user: email, pass: appPassword },
  });

  await transporter.verify();

  const key = monthKey();
  const state = loadState();
  const thread = state[key];
  const baseSubject = `Daily Report - ${config.reportName} - ${monthLabel()}`;

  const mailOptions = { from: email, to, cc, text };

  if (thread) {
    mailOptions.subject = `Re: ${thread.subject}`;
    mailOptions.inReplyTo = thread.latestMessageId;
    mailOptions.references = thread.references;
  } else {
    mailOptions.subject = baseSubject;
  }

  const info = await transporter.sendMail(mailOptions);
  const newMessageId = info.messageId;

  state[key] = thread
    ? {
        subject: thread.subject,
        latestMessageId: newMessageId,
        references: [...thread.references, newMessageId],
      }
    : {
        subject: baseSubject,
        latestMessageId: newMessageId,
        references: [newMessageId],
      };
  saveState(state);

  return newMessageId;
}

module.exports = { sendTurbifyReport };