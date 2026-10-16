const { execSync } = require('child_process');
const path = require('path');
const config = require('./config');

// Unique separators unlikely to appear in commit text
const REC_SEP = '\u241E'; // record separator
const FIELD_SEP = '\u241F'; // field separator

/**
 * Returns commits from a single repo as an array of
 * { hash, subject, body, project }.
 * @param {string} repoPath - absolute (or cwd-relative) path to a git repo
 * @param {string} targetDate - YYYY-MM-DD date string
 */
function getCommitsFrom(repoPath, targetDate = config.targetDate) {
  const authorFilter = config.gitAuthorEmail
    ? `--author="${config.gitAuthorEmail}"`
    : '';

  const format = `%H${FIELD_SEP}%s${FIELD_SEP}%b${REC_SEP}`;
  const since = `${targetDate} 00:00:00`;
  const until = `${targetDate} 23:59:59`;
  const cmd = `git -C "${repoPath}" log --no-merges --since="${since}" --until="${until}" ${authorFilter} --pretty=format:"${format}"`;

  let raw;
  try {
    raw = execSync(cmd, { encoding: 'utf-8', maxBuffer: 1024 * 1024 * 10 });
  } catch (err) {
    console.error(`[gitCommits] Failed to run git log in "${repoPath}":`, err.message);
    return [];
  }

  const project = path.basename(path.resolve(repoPath));

  return raw
    .split(REC_SEP)
    .map((rec) => rec.trim())
    .filter(Boolean)
    .map((rec) => {
      const [hash, subject, body] = rec.split(FIELD_SEP);
      return {
        hash: (hash || '').trim(),
        subject: (subject || '').trim(),
        body: (body || '').trim(),
        project,
      };
    })
    .filter((commit) => {
      const s = commit.subject;
      // Filter out typical merge commit messages just in case they aren't caught by --no-merges
      if (
        s.startsWith("Merge branch ") ||
        s.startsWith("Merge pull request ") ||
        s.match(/^Merge ['"]/)
      ) {
        return false;
      }
      return true;
    });
}

/**
 * Returns commits for the target date across every configured repo (config.gitRepos).
 * Falls back to the current working directory if none are configured.
 */
function getCommits(targetDate = config.targetDate) {
  const repos = config.gitRepos.length > 0 ? config.gitRepos : [process.cwd()];
  return repos.flatMap((repoPath) => getCommitsFrom(repoPath, targetDate));
}

module.exports = { getCommits, getCommitsFrom, getTodaysCommits: getCommits, getTodaysCommitsFrom: getCommitsFrom };