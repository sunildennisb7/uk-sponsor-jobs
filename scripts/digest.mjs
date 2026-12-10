// Writes digest.md: roles first seen in the last 24h whose ROLE is sponsorable
// (eligible occupation, salary OK or not stated) and where sponsorship looks possible.
// The workflow posts it as a GitHub issue, and GitHub emails the repo owner.
import fs from 'node:fs/promises';

const d = JSON.parse(await fs.readFile('docs/data/jobs.json', 'utf8'));
const owner = process.env.GITHUB_REPOSITORY_OWNER || '';
const site = process.env.SITE_URL || '';
// ALL=1 (manual run): every current role that passes the checks, not just the last 24 hours
const ALL = process.env.ALL === '1' || process.env.ALL === 'true';
const since = ALL ? 0 : Date.now() - 24 * 3600e3;
const ok = new Set(['eligible', 'borderline', 'salary-unknown']);
const gbp = (n) => '£' + Math.round(n).toLocaleString('en-GB');

const picks = d.jobs.filter((j) => Date.parse(j.firstSeen) > since && !j.adRefuses && !j.contract &&
  (ok.has(j.standard?.status) || ok.has(j.newEntrant?.status)) && (j.adOffers || j.licensedSponsor || j.agency));

const order = { eligible: 0, borderline: 1, 'salary-unknown': 2 };
picks.sort((a, b) => (order[a.newEntrant.status] ?? 9) - (order[b.newEntrant.status] ?? 9));

const label = { eligible: '✅ Eligible', borderline: '🟡 If paid enough', 'salary-unknown': '🔵 Salary not stated', 'salary-short': '❌ Salary too low' };
if (ALL) {
  // compact, grouped by verdict, no row cap (e-mail only)
  const groups = [['eligible', '✅ Eligible as a new entrant'], ['borderline', '🟡 Eligible if the salary is high enough'], ['salary-unknown', '🔵 Eligible role, salary not stated']];
  const byPosted = (a, b) => Date.parse(b.posted || b.firstSeen) - Date.parse(a.posted || a.firstSeen);
  const out = [`**All ${picks.length} current roles that can be sponsored for this role** (as of ${new Date(d.generatedAt).toUTCString().slice(0, 22)} UTC)${site ? ` · [Open the app](${site})` : ''}`, ''];
  for (const [st, head] of groups) {
    const g = picks.filter((j) => j.newEntrant.status === st || (st === 'salary-unknown' && !groups.some(([x]) => x === j.newEntrant.status))).sort(byPosted);
    if (!g.length) continue;
    out.push(`### ${head} (${g.length})`, '', '| Role | Employer | SOC | Salary | Posted |', '|---|---|---|---|---|');
    for (const j of g) {
      const sal = j.salary?.min ? gbp(j.salary.min) + (j.salary.max > j.salary.min ? '–' + gbp(j.salary.max) : '') : '—';
      out.push(`| [${j.title.replace(/\|/g, '/')}](${j.url}) | ${(j.company || '').replace(/\|/g, '/')} | ${j.soc} | ${sal} | ${(j.posted || j.firstSeen || '').slice(0, 10)} |`);
    }
    out.push('');
  }
  out.push(`_“Eligible” is about the role (SOC code and salary under the Skilled Worker rules, updated ${d.rules.updated}). Always confirm the SOC code with the employer before applying._`);
  await fs.writeFile('digest.md', out.join('\n'));
  await fs.writeFile('digest-count.txt', String(picks.length));
  console.log(`All-roles digest: ${picks.length} roles`);
  process.exit(0);
}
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
