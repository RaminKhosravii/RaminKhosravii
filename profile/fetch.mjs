import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const output = resolve(root, 'profile/data/github.json');
const token = process.env.GITHUB_TOKEN;

if (!token) {
  console.log('GITHUB_TOKEN is not set; skipping live GitHub data fetch.');
  process.exit(0);
}

const username = process.env.GITHUB_USERNAME || 'RaminKhosravii';
const query = `query ProfileData($login: String!) {
  user(login: $login) {
    login followers { totalCount }
    contributionsCollection {
      totalCommitContributions
      contributionCalendar {
        totalContributions
        weeks { contributionDays { date contributionCount contributionLevel } }
      }
    }
    repositories(first: 100, ownerAffiliations: OWNER, orderBy: {field: UPDATED_AT, direction: DESC}) {
      totalCount nodes {
        name url description stargazerCount primaryLanguage { name }
        languages(first: 10, orderBy: {field: SIZE, direction: DESC}) { edges { size node { name } } }
      }
    }
    pullRequests(first: 100, states: [OPEN, CLOSED, MERGED]) { totalCount }
    issues(first: 100, states: [OPEN, CLOSED]) { totalCount }
  }
}`;

const response = await fetch('https://api.github.com/graphql', {
  method: 'POST',
  headers: {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
    'User-Agent': 'github-profile-cards'
  },
  body: JSON.stringify({ query, variables: { login: username } })
});
if (!response.ok) throw new Error(`GitHub GraphQL request failed (${response.status}): ${await response.text()}`);
const payload = await response.json();
if (payload.errors?.length) throw new Error(payload.errors.map(e => e.message).join('; '));
const user = payload.data?.user;
if (!user) throw new Error(`GitHub user not found: ${username}`);

const repos = user.repositories.nodes;
const languageBytes = new Map();
for (const repo of repos) for (const edge of repo.languages.edges) {
  languageBytes.set(edge.node.name, (languageBytes.get(edge.node.name) || 0) + edge.size);
}
const total = [...languageBytes.values()].reduce((a, b) => a + b, 0) || 1;
const languages = [...languageBytes].map(([name, bytes]) => ({
  name, bytes, percent: +(bytes / total * 100).toFixed(1)
})).sort((a, b) => b.bytes - a.bytes).slice(0, 8);

const days = user.contributionsCollection.contributionCalendar.weeks.flatMap(w => w.contributionDays);
let longest = { length: 0, start: null, end: null }, run = 0, start = null;
for (const day of days) {
  if (day.contributionCount > 0) {
    if (!run) start = day.date;
    run++;
    if (run > longest.length) longest = { length: run, start, end: day.date };
  } else run = 0;
}
let current = 0;
for (const day of [...days].reverse()) { if (day.contributionCount) current++; else break; }

const data = {
  fetchedAt: new Date().toISOString(), username: user.login,
  followers: user.followers.totalCount,
  commits: user.contributionsCollection.totalCommitContributions,
  pullRequests: user.pullRequests.totalCount,
  issues: user.issues.totalCount,
  stars: repos.reduce((sum, repo) => sum + repo.stargazerCount, 0),
  repos: user.repositories.totalCount,
  contributions: user.contributionsCollection.contributionCalendar.totalContributions,
  currentStreak: current, longestStreak: longest.length,
  longestStreakStart: longest.start, longestStreakEnd: longest.end,
  contributionDays: days, languages,
  repositories: repos.map(r => ({
    name: r.name, url: r.url, description: r.description,
    stars: r.stargazerCount, language: r.primaryLanguage?.name || 'Other'
  }))
};
await mkdir(dirname(output), { recursive: true });
await writeFile(output, JSON.stringify(data, null, 2) + '\n');
console.log(`Saved live GitHub profile data for @${username}.`);
