import { NextResponse } from 'next/server';
import axios from 'axios';
import { commitsToReportItems } from '../../../src/aiFormatter';
import { buildReportText } from '../../../src/buildReportText';

export async function POST(req) {
  try {
    const { date, gitToken, repos, authorEmail } = await req.json();

    if (!repos || !date || !authorEmail) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    // Set time boundaries for the date (assuming UTC+7 for Indonesia)
    const since = `${date}T00:00:00+07:00`;
    const until = `${date}T23:59:59+07:00`;

    // Parse repos (handle newlines, commas, spaces)
    const repoList = repos.split(/[\s,]+/).filter(Boolean);
    let allCommits = [];

    const targetEmails = authorEmail.toLowerCase().split(/[\s,]+/).filter(Boolean);

    for (const repoUrl of repoList) {
      try {
        // Parse URL (e.g. https://gitlab.antm.tech/antam/web/ist-antam-web-cms.git)
        let urlObj;
        try {
          urlObj = new URL(repoUrl.startsWith('http') ? repoUrl : `https://${repoUrl}`);
        } catch (e) {
          throw new Error(`Format URL tidak valid: ${repoUrl}`);
        }

        const host = urlObj.host;
        const projectPath = urlObj.pathname.replace(/^\//, '').replace(/\.git$/, '');
        let rawCommits = [];

        if (host === 'github.com') {
          // GitHub API (Fetch all and filter in memory to support multiple authors)
          const apiUrl = `https://api.github.com/repos/${projectPath}/commits?since=${since}&until=${until}&per_page=100`;
          const headers = {
            'Accept': 'application/vnd.github.v3+json',
            'User-Agent': 'Git-Report-Automation'
          };
          if (gitToken) headers['Authorization'] = `token ${gitToken}`;

          const { data } = await axios.get(apiUrl, { headers });
          
          rawCommits = data
            .filter(c => {
              const cAuthor = c.commit.author?.email?.toLowerCase() || '';
              const cCommitter = c.commit.committer?.email?.toLowerCase() || '';
              const cName = c.commit.author?.name?.toLowerCase() || '';
              return targetEmails.some(email => cAuthor.includes(email) || cCommitter.includes(email) || cName.includes(email.split('@')[0]));
            })
            .filter(c => c.parents.length <= 1)
            .map(c => ({
              hash: c.sha,
              subject: c.commit.message.split('\n')[0],
              body: c.commit.message.split('\n').slice(1).join('\n').trim(),
              project: projectPath.split('/').pop()
            }));

        } else {
          // Assume GitLab API (Self-hosted or gitlab.com)
          const encodedPath = encodeURIComponent(projectPath);
          const apiUrl = `https://${host}/api/v4/projects/${encodedPath}/repository/commits?since=${since}&until=${until}&all=true&per_page=100`;
          const headers = {};
          if (gitToken) headers['PRIVATE-TOKEN'] = gitToken;

          const { data } = await axios.get(apiUrl, { headers });
          
          // GitLab commits filtering
          rawCommits = data
            .filter(c => {
              const cAuthor = c.author_email?.toLowerCase() || '';
              const cCommitter = c.committer_email?.toLowerCase() || '';
              const cName = c.author_name?.toLowerCase() || '';
              return targetEmails.some(email => cAuthor.includes(email) || cCommitter.includes(email) || cName.includes(email.split('@')[0]));
            })
            .filter(c => c.parent_ids.length <= 1)
            .map(c => ({
              hash: c.id,
              subject: c.title,
              body: c.message.split('\n').slice(1).join('\n').trim(),
              project: projectPath.split('/').pop()
            }));
        }

        // Apply merge filtering and add to list
        const filtered = rawCommits.filter(commit => {
          const s = commit.subject;
          if (s.startsWith("Merge branch ") || s.startsWith("Merge pull request ") || s.match(/^Merge ['"]/)) {
            return false;
          }
          return true;
        });

        allCommits.push(...filtered);

      } catch (err) {
        console.error(`[API Report Error for ${repoUrl}]`, err?.response?.data || err.message);
        throw new Error(`Gagal memuat repo ${repoUrl}: ${err?.response?.data?.message || err?.response?.data?.error || err.message}`);
      }
    }

    if (allCommits.length === 0) {
      return NextResponse.json({ error: 'No commits found for the specified date and author' }, { status: 404 });
    }

    // Process with AI
    const items = await commitsToReportItems(allCommits);
    const { text } = buildReportText(items);

    return NextResponse.json({ items, text, commitsCount: allCommits.length });

  } catch (error) {
    console.error('[API Report Error]', error);
    return NextResponse.json({ 
      error: error.message || 'Internal Server Error' 
    }, { status: 500 });
  }
}

