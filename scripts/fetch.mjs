// Collects recent UK jobs from Reed, Adzuna and company career pages,
// assesses role-level Skilled Worker eligibility, and writes docs/data/jobs.json.
// Env: REED_API_KEY, ADZUNA_APP_ID, ADZUNA_APP_KEY (all optional; sources without keys are skipped).
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { assess, parseSalaryFromText, RULES } from './eligibility.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'docs/data/jobs.json');
const STATE = path.join(ROOT, 'docs/data/state.json');
const KEEP_DAYS = 30;
const MAX_JOBS = 4000;

const readJson = async (p, d) => { try { return JSON.parse(await fs.readFile(p, 'utf8')); } catch { return d; } };
const keywords = await readJson(path.join(ROOT, 'config/keywords.json'));
const companies = await readJson(path.join(ROOT, 'config/companies.json'));
const prev = await readJson(OUT, { jobs: [] });
const state = await readJson(STATE, {});
const sources = {};
const UA = { 'User-Agent': 'uk-sponsor-jobs/1.0 (personal job search tool)' };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function getJson(url, opts = {}) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url, { ...opts, headers: { ...UA, ...(opts.headers || {}) }, signal: AbortSignal.timeout(30000) });
      if (r.status === 429) { await sleep(5000 * (i + 1)); continue; }
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.json();
    } catch (e) { if (i === 2) throw e; await sleep(1500); }
  }
}
const decode = (s = '') => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'").replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
const strip = (html = '') => decode(decode(html)).replace(/<(br|\/p|\/li|\/h\d)[^>]*>/gi, '\n').replace(/<[^>]+>/g, ' ').replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();
const UK = /united kingdom|\bu\.?k\.?\b|england|scotland|wales|northern ireland|london|manchester|birmingham|edinburgh|glasgow|leeds|bristol|cardiff|belfast|cambridge|oxford|reading|newcastle|sheffield|nottingham|liverpool|milton keynes|\bgb\b|great britain/i;

// ---------- Category matching ----------
const cats = keywords.categories.map((c) => ({ ...c, match: c.match.map((m) => m.toLowerCase()) }));
function categorise(title, text, careerPage) {
  const t = ' ' + title.toLowerCase() + ' ';
  const d = ' ' + text.toLowerCase() + ' ';
  return cats.filter((c) => c.match.some((m) => t.includes(m) || ((!careerPage || c.strong) && d.includes(m)))).map((c) => c.id);
}

// ---------- Sponsor register (used only as a supporting signal) ----------
const SUFFIX = /\b(the|limited|ltd|plc|llp|lp|inc|incorporated|uk|u k|group|holdings|co|company|corporation|corp|international|services|solutions|technologies|technology|europe|gb)\b/g;
const norm = (s = '') => s.toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9 ]/g, ' ').replace(SUFFIX, ' ').replace(/\s+/g, ' ').trim();
let sponsorSet = new Set(), sponsorPrefix = new Set();
async function loadSponsors() {
  try {
    const meta = await getJson('https://www.gov.uk/api/content/government/publications/register-of-licensed-sponsors-workers');
    const att = meta.details.attachments.find((a) => /\.csv$/i.test(a.url));
    const csv = await (await fetch(att.url, { headers: UA })).text();
    let n = 0;
    for (const line of csv.split(/\r?\n/).slice(1)) {
      const cols = line.match(/("([^"]|"")*"|[^,]*)(,|$)/g)?.map((c) => c.replace(/,$/, '').replace(/^"|"$/g, '').replace(/""/g, '"'));
      if (!cols || !/skilled worker/i.test(cols[4] || '')) continue;
      const k = norm(cols[0]); if (!k) continue;
      sponsorSet.add(k); n++;
      const w = k.split(' '); if (w[0].length >= 4) sponsorPrefix.add(w[0]); if (w.length > 2) sponsorPrefix.add(w.slice(0, 2).join(' '));
    }
    sources.sponsorRegister = { ok: true, count: n, file: att.url.split('/').pop() };
  } catch (e) { sources.sponsorRegister = { ok: false, error: String(e.message || e) }; }
}
// 'yes' = exact name on the register; 'likely' = register has a name that starts with this name (e.g. "Monzo" -> "Monzo Bank Ltd")
const isSponsor = (company) => { const k = norm(company); return !k ? false : sponsorSet.has(k) ? 'yes' : sponsorPrefix.has(k) ? 'likely' : false; };
const AGENCY = /recruit|resourcing|staffing|talent|personnel|\bsearch\b|headhunt|hays|harvey nash|robert half|michael page|page (group|personnel)|randstad|adecco|reed specialist|spectrum it|la fosse|nigel frank|jefferson frank|tenth revolution|experis|oliver bernard|hamilton barnes|explore group|hunter selection|opus|trust in sap|sap people|conexus|ignite digital|\bsalt\b|square one|computer futures|progressive|venquis|eden scott|lorien|nicholson|understanding recruitment|intec select|in technology|akkodis|modis|sthree|gibbs|cpl|ventula|xcede|annapurna/i;

// ---------- Sources ----------
const raw = [];

async function reed() {
  const key = process.env.REED_API_KEY;
  if (!key) return (sources.reed = { ok: false, error: 'No REED_API_KEY secret set' });
  const auth = { Authorization: 'Basic ' + Buffer.from(key + ':').toString('base64') };
  const known = new Set(prev.jobs.filter((j) => j.source === 'Reed').map((j) => j.id));
  const skip = new Set(state.reedSkip || []); // irrelevant jobs already looked at
  const terms = {};
  let count = 0, details = 0;
  for (const c of cats) {
    // the category's terms, plus one search for ads that mention sponsorship
    for (const term of [...c.search, `${c.search[0]} sponsorship`]) {
      try {
        const d = await getJson(`https://www.reed.co.uk/api/1.0/search?keywords=${encodeURIComponent(term)}&locationName=United%20Kingdom&resultsToTake=100`, { headers: auth });
        terms[term] = (d.results || []).length;
        for (const j of d.results || []) {
          const id = 'reed-' + j.jobId;
          if (known.has(id) || skip.has(id)) { count++; continue; } // kept from the previous run, or not relevant
          known.add(id);
          // only fetch the full ad if the title/preview is relevant to a category
          if (!categorise(j.jobTitle || '', strip(j.jobDescription || ''), false).length) { skip.add(id); continue; }
          const [dd, mm, yy] = (j.date || '').split('/');
          let desc = j.jobDescription || '', contractType = null;
          if (details < 600) {
            try { const full = await getJson(`https://www.reed.co.uk/api/1.0/jobs/${j.jobId}`, { headers: auth }); desc = full.jobDescription || desc; contractType = full.contractType?.toLowerCase() || null; details++; } catch {}
            await sleep(150);
          }
          const per = (v) => (v < 100 ? 'hour' : v < 1500 ? 'day' : 'year');
          const mult = (v) => (v < 100 ? 1950 : 1);
          raw.push({ id, source: 'Reed', title: j.jobTitle, company: j.employerName, location: j.locationName, url: j.jobUrl,
            posted: yy ? `${yy}-${mm}-${dd}` : null, text: strip(desc), contractType,
            salary: j.minimumSalary ? { min: j.minimumSalary * mult(j.minimumSalary), max: (j.maximumSalary || j.minimumSalary) * mult(j.minimumSalary), period: per(j.minimumSalary) } : null });
          count++;
        }
      } catch (e) { sources.reed = { ok: false, error: `${term}: ${e.message}` }; }
      await sleep(400);
    }
  }
  state.reedSkip = [...skip].slice(-8000);
  sources.reed ??= { ok: true, count, details, terms };
}

async function adzuna() {
  const id = process.env.ADZUNA_APP_ID, key = process.env.ADZUNA_APP_KEY;
  if (!id || !key) return (sources.adzuna = { ok: false, error: 'No ADZUNA_APP_ID / ADZUNA_APP_KEY secrets set' });
  // Free tier is ~250 calls/day, 2,500/month: run at most every 11h, 2 terms per category.
  if (state.lastAdzuna && Date.now() - Date.parse(state.lastAdzuna) < 11 * 3600e3 && !process.env.FORCE_ADZUNA) {
    return (sources.adzuna = { ok: true, skipped: 'Runs twice a day to stay within the free quota', last: state.lastAdzuna });
  }
  let count = 0;
  for (const c of cats) for (const term of c.search.slice(0, 2)) {
    try {
      const d = await getJson(`https://api.adzuna.com/v1/api/jobs/gb/search/1?app_id=${id}&app_key=${key}&results_per_page=50&max_days_old=7&sort_by=date&what=${encodeURIComponent(term)}&content-type=application/json`);
      for (const j of d.results || []) {
        raw.push({ id: 'adz-' + j.id, source: 'Adzuna', title: strip(j.title), company: j.company?.display_name || '', location: j.location?.display_name || '', url: j.redirect_url,
          posted: j.created, text: strip(j.description), contractType: j.contract_type || null,
          salary: j.salary_min ? { min: j.salary_min, max: j.salary_max || j.salary_min, period: 'year', estimated: String(j.salary_is_predicted) === '1' } : null });
        count++;
      }
    } catch (e) { sources.adzuna = { ok: false, error: `${term}: ${e.message}` }; }
    await sleep(2600);
  }
  state.lastAdzuna = new Date().toISOString();
  sources.adzuna ??= { ok: true, count };
}

async function careerPages() {
  let count = 0; const errors = [];
  for (const b of companies.greenhouse || []) {
    try {
      const d = await getJson(`https://boards-api.greenhouse.io/v1/boards/${b}/jobs?content=true`);
      for (const j of d.jobs || []) {
        if (!UK.test(j.location?.name || '')) continue;
        raw.push({ id: 'gh-' + j.id, source: 'Career page', title: j.title, company: j.company_name || b, location: j.location?.name, url: j.absolute_url, posted: j.first_published || j.updated_at, text: strip(j.content), careerPage: true }); count++;
      }
    } catch (e) { errors.push(`greenhouse/${b}: ${e.message}`); }
  }
  for (const b of companies.lever || []) {
    try {
      const d = await getJson(`https://api.lever.co/v0/postings/${b}?mode=json`);
      for (const j of d || []) {
        const loc = [j.categories?.location, ...(j.categories?.allLocations || [])].join(' ');
        if (!UK.test(loc)) continue;
        const text = [j.descriptionPlain, ...(j.lists || []).map((l) => l.text + ' ' + strip(l.content)), j.additionalPlain].join('\n');
        raw.push({ id: 'lv-' + j.id, source: 'Career page', title: j.text, company: b[0].toUpperCase() + b.slice(1), location: j.categories?.location, url: j.hostedUrl, posted: new Date(j.createdAt).toISOString(), text, contractType: /contract/i.test(j.categories?.commitment || '') ? 'contract' : null, careerPage: true }); count++;
      }
    } catch (e) { errors.push(`lever/${b}: ${e.message}`); }
  }
  for (const b of companies.ashby || []) {
    try {
      const d = await getJson(`https://api.ashbyhq.com/posting-api/job-board/${b}?includeCompensation=true`);
      for (const j of d.jobs || []) {
        const loc = [j.location, ...(j.secondaryLocations || []).map((s) => s.location), j.address?.postalAddress?.addressCountry].join(' ');
        if (!UK.test(loc)) continue;
        const comp = j.compensation?.compensationTierSummary || '';
        raw.push({ id: 'ab-' + j.id, source: 'Career page', title: j.title, company: b[0].toUpperCase() + b.slice(1), location: j.location, url: j.jobUrl, posted: j.publishedAt, text: comp + '\n' + (j.descriptionPlain || ''), contractType: /contract/i.test(j.employmentType || '') ? 'contract' : null, careerPage: true }); count++;
      }
    } catch (e) { errors.push(`ashby/${b}: ${e.message}`); }
  }
  for (const b of companies.smartrecruiters || []) {
    try {
      const d = await getJson(`https://api.smartrecruiters.com/v1/companies/${b}/postings?country=gb&limit=100`);
      for (const j of d.content || []) {
        if (!categorise(j.name, '', true).length) continue; // only fetch details for title matches
        let text = '';
        try { const full = await getJson(`https://api.smartrecruiters.com/v1/companies/${b}/postings/${j.id}`); text = Object.values(full.jobAd?.sections || {}).map((s) => strip(s.text)).join('\n'); } catch {}
        raw.push({ id: 'sr-' + j.id, source: 'Career page', title: j.name, company: j.company?.name || b, location: [j.location?.city, 'UK'].filter(Boolean).join(', '), url: `https://jobs.smartrecruiters.com/${b}/${j.id}`, posted: j.releasedDate, text, careerPage: true }); count++;
      }
    } catch (e) { errors.push(`smartrecruiters/${b}: ${e.message}`); }
  }
  sources.careerPages = { ok: errors.length === 0, count, ...(errors.length ? { error: errors.join('; ') } : {}) };
}


// Workday career sites (used by many large SAP employers). Their public job-search feed is
// rate-limited, so this runs at most twice a day, with a pause between calls.
const WD_UK = /^(united kingdom|uk|great britain)$/i;
function parseAgo(t = '') {
  if (/today/i.test(t)) return new Date();
  if (/yesterday/i.test(t)) return new Date(Date.now() - 864e5);
  const m = t.match(/(\d+)\+?\s*day/i); return m ? new Date(Date.now() - +m[1] * 864e5) : null;
}
async function workday() {
  const sites = companies.workday || [];
  if (!sites.length) return;
  if (state.lastWorkday && Date.now() - Date.parse(state.lastWorkday) < 11 * 3600e3 && !process.env.FORCE_WORKDAY) {
    return (sources.workday = { ok: true, skipped: 'Runs twice a day to respect Workday rate limits', last: state.lastWorkday });
  }
  const terms = companies.workdaySearch || ['SAP'];
  const known = new Set(prev.jobs.map((j) => j.id));
  state.wdFacet ??= {};
  const per = {}; const errors = []; let count = 0;
  for (const { name, url } of sites) {
    const m = url.match(/https:\/\/([^.]+)\.(wd\d+)\.myworkdayjobs\.com\/(?:[a-z]{2}-[A-Z]{2}\/)?([^/?#]+)/);
    if (!m) { errors.push(`${name}: bad URL`); continue; }
    const [, tenant, wd, site] = m;
    const api = `https://${tenant}.${wd}.myworkdayjobs.com/wday/cxs/${tenant}/${site}`;
    const post = (body) => getJson(api + '/jobs', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(body) });
    per[name] = 0;
    try {
      // find this site's "United Kingdom" location filter (cached)
      let facet = state.wdFacet[url];
      if (!facet) {
        const d = await post({ appliedFacets: {}, limit: 1, offset: 0, searchText: '' });
        const walk = (fs, parent) => { for (const f of fs || []) for (const v of f.values || []) {
          if (!facet && WD_UK.test(v.descriptor || '') && v.id) facet = { param: f.facetParameter || parent, id: v.id };
          if (v.values) walk([v], f.facetParameter || parent);
        } };
        walk(d.facets);
        if (!facet) { errors.push(`${name}: no UK filter`); continue; }
        state.wdFacet[url] = facet;
        await sleep(2500);
      }
      const seen = new Set();
      for (const term of terms) {
        for (let offset = 0; offset < 60; offset += 20) {
          const d = await post({ appliedFacets: { [facet.param]: [facet.id] }, limit: 20, offset, searchText: term });
          await sleep(2500);
          for (const p of d.jobPostings || []) {
            if (seen.has(p.externalPath)) continue; seen.add(p.externalPath);
            const id = `wd-${tenant}-${(p.bulletFields || [])[0] || p.externalPath.split('_').pop()}`;
            if (known.has(id)) continue; // assessed in an earlier run
            if (!categorise(p.title, '', true).length && !/\bsap\b/i.test(p.title)) continue;
            let text = '', posted = parseAgo(p.postedOn), loc = p.locationsText;
            try {
              const det = (await getJson(api + p.externalPath, { headers: { Accept: 'application/json' } })).jobPostingInfo || {};
              text = strip(det.jobDescription || ''); if (det.startDate) posted = new Date(det.startDate); loc = det.location || loc;
              await sleep(1500);
            } catch {}
            raw.push({ id, source: 'Career page', title: p.title, company: name, location: loc, url: `https://${tenant}.${wd}.myworkdayjobs.com/${site}${p.externalPath}`, posted: (posted || new Date()).toISOString(), text, careerPage: true });
            per[name]++; count++;
          }
          if ((d.jobPostings || []).length < 20) break;
        }
      }
    } catch (e) { errors.push(`${name}: ${e.message}`); }
  }
  state.lastWorkday = new Date().toISOString();
  sources.workday = { ok: errors.length === 0, count, per, ...(errors.length ? { error: errors.join('; ') } : {}) };
}

// ---------- Run ----------
await loadSponsors();
await Promise.all([reed(), adzuna(), careerPages(), workday()]);

const now = new Date().toISOString();
const prevById = new Map(prev.jobs.map((j) => [j.id, j]));
const seenKey = new Set();
const fresh = [];
for (const r of raw) {
  if (!r.title) continue;
  const categories = categorise(r.title, r.text || '', r.careerPage);
  if (!categories.length) continue; // search hit, but nothing relevant in the title/description
  const dupe = norm(r.title) + '|' + norm(r.company);
  if (seenKey.has(r.id) || seenKey.has(dupe)) continue;
  seenKey.add(r.id); seenKey.add(dupe);
  const salary = r.salary || parseSalaryFromText((r.title + '\n' + (r.text || '')).slice(0, 6000));
  const a = assess({ title: r.title, text: r.text || '', salary, contractType: r.contractType });
  const agency = AGENCY.test(r.company || '');
  fresh.push({
    id: r.id, source: r.source, title: r.title, company: r.company, location: r.location, url: r.url,
    posted: r.posted ? new Date(r.posted).toISOString() : now,
    firstSeen: prevById.get(r.id)?.firstSeen || now,
    categories, salary, agency, licensedSponsor: !agency && isSponsor(r.company),
    snippet: (r.text || '').replace(/\s+/g, ' ').slice(0, 700),
    ...a,
  });
}

// Merge with previous run (jobs that dropped out of search results are kept until KEEP_DAYS)
const cutoff = Date.now() - KEEP_DAYS * 864e5;
const merged = new Map();
for (const j of prev.jobs) if (Date.parse(j.posted) > cutoff) merged.set(j.id, j);
for (const j of fresh) merged.set(j.id, j);
const jobs = [...merged.values()].filter((j) => Date.parse(j.posted) > cutoff).sort((a, b) => Date.parse(b.posted) - Date.parse(a.posted)).slice(0, MAX_JOBS);

await fs.mkdir(path.dirname(OUT), { recursive: true });
await fs.writeFile(OUT, JSON.stringify({ generatedAt: now, rules: RULES, categories: keywords.categories.map(({ id, label, search }) => ({ id, label, search })), sources, jobs }));
await fs.writeFile(STATE, JSON.stringify(state, null, 2));
console.log(JSON.stringify({ total: jobs.length, newThisRun: fresh.filter((j) => j.firstSeen === now).length, sources }, null, 2));
