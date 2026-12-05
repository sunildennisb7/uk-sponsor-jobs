// Writes digest.md: roles first seen in the last 24h whose ROLE is sponsorable
// (eligible occupation, salary OK or not stated) and where sponsorship looks possible.
// The workflow posts it as a GitHub issue, and GitHub emails the repo owner.
import fs from 'node:fs/promises';

const d = JSON.parse(await fs.readFile('docs/data/jobs.json', 'utf8'));
const owner = process.env.GITHUB_REPOSITORY_OWNER || '';
const site = process.env.SITE_URL || '';
const since = Date.now() - 24 * 3600e3;
const ok = new Set(['eligible', 'borderline', 'salary-unknown']);
const gbp = (n) => '£' + Math.round(n).toLocaleString('en-GB');

const picks = d.jobs.filter((j) => Date.parse(j.firstSeen) > since && !j.adRefuses && !j.contract &&
  (ok.has(j.standard?.status) || ok.has(j.newEntrant?.status)) && (j.adOffers || j.licensedSponsor || j.agency));

const order = { eligible: 0, borderline: 1, 'salary-unknown': 2 };
picks.sort((a, b) => (order[a.newEntrant.status] ?? 9) - (order[b.newEntrant.status] ?? 9));

const label = { eligible: '✅ Eligible', borderline: '🟡 If paid enough', 'salary-unknown': '🔵 Salary not stated', 'salary-short': '❌ Salary too low' };
const lines = [
  `${owner ? '@' + owner + ' ' : ''}**${picks.length} new role${picks.length === 1 ? '' : 's'}** in the last 24 hours that can be sponsored for this role${site ? ` · [Open the app](${site})` : ''}`,
  '',
  '| Role | Employer | SOC | Experienced | New entrant | Salary | Sponsor signal |',
  '|---|---|---|---|---|---|---|',
  ...picks.slice(0, 60).map((j) => {
    const sal = j.salary?.min ? gbp(j.salary.min) + (j.salary.max > j.salary.min ? '–' + gbp(j.salary.max) : '') : '—';
    const sig = j.adOffers ? 'Ad offers sponsorship' : j.licensedSponsor ? 'Licensed sponsor' : 'Via recruiter';
    return `| [${j.title.replace(/\|/g, '/')}](${j.url}) | ${(j.company || '').replace(/\|/g, '/')} | ${j.soc} | ${label[j.standard.status] || j.standard.status} | ${label[j.newEntrant.status] || j.newEntrant.status} | ${sal} | ${sig} |`;
  }),
  '',
  picks.length > 60 ? `…and ${picks.length - 60} more in the app.` : '',
  `_Rules: Appendix Skilled Occupations (updated ${d.rules.updated}). Always confirm the SOC code with the employer before applying._`,
];
await fs.writeFile('digest.md', lines.join('\n'));
await fs.writeFile('digest-count.txt', String(picks.length));
console.log(`Digest: ${picks.length} roles`);
