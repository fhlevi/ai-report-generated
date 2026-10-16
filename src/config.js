require('dotenv').config();

function required(name) {
  const val = process.env[name];
  if (!val) {
    console.warn(`[config] Warning: ${name} is not set in .env`);
  }
  return val;
}

module.exports = {
  reportName: process.env.REPORT_NAME || 'Report',
  workHours: process.env.WORK_HOURS || '8',

  // AI provider used to translate commits into report text: "anthropic" or "openai"
  aiProvider: (process.env.AI_PROVIDER || 'anthropic').toLowerCase(),

  anthropicApiKey: process.env.ANTHROPIC_API_KEY,
  anthropicModel: process.env.ANTHROPIC_MODEL || 'claude-sonnet-5',

  openaiApiKey: process.env.OPENAI_API_KEY,
  openaiModel: process.env.OPENAI_MODEL || 'gpt-4o-mini',

  geminiApiKey: process.env.GEMINI_API_KEY,
  geminiModel: process.env.GEMINI_MODEL || 'gemini-3.6-flash',

  odoo: {
    enabled: (process.env.ODOO_ENABLED ?? 'true').toLowerCase() !== 'false',
    url: process.env.ODOO_URL,
    db: process.env.ODOO_DB,
    username: process.env.ODOO_USERNAME,
    password: process.env.ODOO_PASSWORD,
    projectId: process.env.ODOO_PROJECT_ID ? Number(process.env.ODOO_PROJECT_ID) : null,
    taskId: process.env.ODOO_TASK_ID ? Number(process.env.ODOO_TASK_ID) : null,
  },

  turbify: {
    enabled: (process.env.TURBIFY_ENABLED ?? 'true').toLowerCase() !== 'false',
    host: process.env.TURBIFY_SMTP_HOST || 'smtp.bizmail.yahoo.com',
    port: Number(process.env.TURBIFY_SMTP_PORT || 465),
    email: process.env.TURBIFY_EMAIL,
    appPassword: process.env.TURBIFY_APP_PASSWORD,
    to: process.env.TURBIFY_TO,
    cc: process.env.TURBIFY_CC || undefined,
  },

  gitAuthorEmail: process.env.GIT_AUTHOR_EMAIL || null,

  targetDate: process.env.REPORT_DATE || new Date().toISOString().slice(0, 10),

  // Comma-separated absolute paths to git repos to scan, e.g.:
  // GIT_REPOS=/home/faisal/projects/backend-api,/home/faisal/projects/mobile-app
  // Leave empty to just scan the current working directory (old single-repo behavior).
  gitRepos: (process.env.GIT_REPOS || '')
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean),
};