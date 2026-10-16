const axios = require('axios');
const config = require('./config');

const SYSTEM_PROMPT = `You turn raw git commit messages into daily work-report line items.

Rules:
- Return ONLY valid JSON, no prose, no markdown fences.
- Shape: {"items": [{"task": string, "status": "done" | "in progress"}]}
- "task" is a short, clear, professional English sentence describing the work. You MUST REMOVE all Karma-style or conventional-commit formatting (e.g. "feat:", "fix(ui):", "refactor(ISInput):"). Rewrite it completely into a natural human sentence without those technical prefixes.
- Each commit given to you includes which project/repo it came from. If commits come from
  more than one distinct project, prefix "task" with the simplified project name followed by a colon, e.g.
  "web-cms: Fix login validation bug". 
  (Rule for simplifying project names: remove redundant company or organization prefixes like "ist-antam-" and just keep the core name like "web-cms" or "web-ecommerce").
  If all commits are from a single project, do NOT add a prefix.
- "status" is "in progress" if the commit message contains hints like wip, in progress, draft,
  partial, todo, or work in progress. Otherwise default to "done".
- Merge duplicate/near-duplicate commits (e.g. a fix commit right after its feature commit)
  into a single item when they clearly describe the same task and are from the same project.
- Keep the list in the same order as the commits were given.`;

function buildCommitList(commits) {
  return commits
    .map((c, i) => {
      const projectTag = c.project ? `[project: ${c.project}] ` : '';
      return `${i + 1}. ${projectTag}${c.subject}${c.body ? `\n   ${c.body}` : ''}`;
    })
    .join('\n');
}

function extractJson(rawText) {
  const cleaned = rawText.replace(/```json|```/g, '').trim();
  return JSON.parse(cleaned);
}

async function callClaude(commitList) {
  if (!config.anthropicApiKey) {
    throw new Error('AI_PROVIDER=anthropic but ANTHROPIC_API_KEY is not set in .env');
  }

  let response;
  try {
    response = await axios.post(
      'https://api.anthropic.com/v1/messages',
      {
        model: config.anthropicModel,
        max_tokens: 1024,
        system: SYSTEM_PROMPT,
        messages: [{ role: 'user', content: `Here are today's commits:\n\n${commitList}` }],
      },
      {
        headers: {
          'content-type': 'application/json',
          'x-api-key': config.anthropicApiKey,
          'anthropic-version': '2023-06-01',
        },
      }
    );
  } catch (err) {
    const apiMessage = err.response?.data?.error?.message;
    throw new Error(`Claude API request failed (${err.response?.status || 'network error'}): ${apiMessage || err.message}`);
  }

  const text = response.data.content
    .filter((block) => block.type === 'text')
    .map((block) => block.text)
    .join('');

  return extractJson(text);
}

async function callOpenAI(commitList) {
  if (!config.openaiApiKey) {
    throw new Error('AI_PROVIDER=openai but OPENAI_API_KEY is not set in .env');
  }

  let response;
  try {
    response = await axios.post(
      'https://api.openai.com/v1/chat/completions',
      {
        model: config.openaiModel,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: `Here are today's commits:\n\n${commitList}` },
        ],
      },
      {
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${config.openaiApiKey}`,
        },
      }
    );
  } catch (err) {
    const apiMessage = err.response?.data?.error?.message;
    throw new Error(`OpenAI API request failed (${err.response?.status || 'network error'}): ${apiMessage || err.message}`);
  }

  const text = response.data.choices?.[0]?.message?.content || '';
  return extractJson(text);
}

async function callGemini(commitList) {
  if (!config.geminiApiKey) {
    throw new Error('AI_PROVIDER=gemini but GEMINI_API_KEY is not set in .env');
  }

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${config.geminiModel}:generateContent?key=${config.geminiApiKey}`;

  let response;
  try {
    response = await axios.post(url, {
      systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
      contents: [
        { role: 'user', parts: [{ text: `Here are today's commits:\n\n${commitList}` }] },
      ],
      generationConfig: { responseMimeType: 'application/json' },
    });
  } catch (err) {
    const apiMessage = err.response?.data?.error?.message;
    const hint = err.response?.status === 404
      ? ' (hint: GEMINI_MODEL in .env may be deprecated — check https://ai.google.dev/gemini-api/docs/models for a current model ID)'
      : '';
    throw new Error(`Gemini API request failed (${err.response?.status || 'network error'}): ${apiMessage || err.message}${hint}`);
  }

  const text = response.data.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') || '';
  return extractJson(text);
}

/**
 * @param {{hash:string, subject:string, body:string, project?:string}[]} commits
 * @returns {Promise<{task:string, status:'done'|'in progress'}[]>}
 */
async function commitsToReportItems(commits) {
  if (commits.length === 0) return [];

  const commitList = buildCommitList(commits);

  const callers = { openai: callOpenAI, gemini: callGemini, anthropic: callClaude };
  const caller = callers[config.aiProvider] || callClaude;

  let parsed;
  try {
    parsed = await caller(commitList);
  } catch (err) {
    console.error(`[aiFormatter] ${err.message}`);
    // Fallback: treat every commit subject as a "done" item so a report still goes out.
    return commits.map((c) => {
      // Strip out conventional commit/Karma style prefixes like "feat:", "refactor(ISInput):", etc.
      let cleanSubject = c.subject.replace(/^[a-zA-Z]+(?:\([^)]+\))?:\s*/, '');
      
      let taskStr = cleanSubject;
      if (c.project) {
        const simplifiedProject = c.project.replace(/^ist-antam-/, '');
        taskStr = `${simplifiedProject}: ${cleanSubject}`;
      }
      return {
        task: taskStr,
        status: 'done',
      };
    });
  }

  return Array.isArray(parsed.items) ? parsed.items : [];
}

module.exports = { commitsToReportItems };