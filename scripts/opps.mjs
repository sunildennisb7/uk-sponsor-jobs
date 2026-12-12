// Builds docs/data/opps.json: remote jobs, freelance projects, UK contracts and UK public tenders
// that match the keyword categories. Uses only public APIs that allow this kind of reuse, and
// links back to each source. Runs from the refresh workflow but only fetches every ~12 hours
// (Remotive and Jobicy ask for infrequent polling). FORCE_OPPS=1 overrides that.
import fs from 'node:fs/promises';

const OUT = 'docs/data/opps.json';
const keywords = JSON.parse(await fs.readFile('config/keywords.json', 'utf8'));
const prev = await fs.readFile(OUT, 'utf8').then(JSON.parse).catch(() => ({ items: [], sources: {} }));
const EVERY_H = 11.5;
if (!process.env.FORCE_OPPS && prev.generatedAt && Date.now() - Date.parse(prev.generatedAt) < EVERY_H * 3600e3) {
  console.log(`Opportunities fetched ${((Date.now() - Date.parse(prev.generatedAt)) / 3600e3).toFixed(1)}h ago; skipping (every ${EVERY_H}h).`);
  process.exit(0);
}

const UA = 'uk-sponsor-jobs/1.0 (personal job search; github.com/sunildennisb7/uk-sponsor-jobs)';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function getJSON(url) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(45000) });
      if (r.status === 429) throw new Error('rate limited (429)');
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.json();
    } catch (e) { if (i === 2) throw e; await sleep(2000 * (i + 1)); }
  }
}
const decode = (s = '') => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&#x27;|&#8217;/g, "'").replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
const strip = (html = '') => decode(decode(String(html))).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const clip = (s, n = 260) => (s.length > n ? s.slice(0, n).replace(/\s+\S*$/, '') + '…' : s);
const iso = (v) => { if (v == null || v === '') return null; const n = Number(v); const d = Number.isFinite(n) ? new Date(n < 1e12 ? n * 1000 : n) : new Date(v); return isNaN(d) ? null : d.toISOString(); };
const money = (sym, a, b, per = '') => { const f = (n) => sym + Math.round(n).toLocaleString('en-GB'); if (!a && !b) return ''; return (a && b && b > a ? `${f(a)}–${f(b)}` : f(a || b)) + per; };
const SYM = { GBP: '£', USD: '$', EUR: '€', AUD: 'A$', CAD: 'C$', INR: '₹' };

// ---------- topic matching (same categories as the jobs page) ----------
// each term must start at a word boundary, so e.g. 'pam ' doesn't match 'spam '
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
const cats = keywords.categories.map((c) => ({ ...c, re: new RegExp(c.match.map((m) => '(?:^|[^a-z0-9])' + esc(m.toLowerCase().trimStart())).join('|')) }));
// title/tags can match any topic; long descriptions only count for the specific ("strong") topics
function categorise(title, tags, desc, descForAll = false) {
  const t = ' ' + `${title} ${tags}`.toLowerCase() + ' ';
  const d = ' ' + String(desc).toLowerCase() + ' ';
  return cats.filter((c) => c.re.test(t) || ((descForAll || c.strong) && c.re.test(d))).map((c) => c.id);
}
// where an overseas remote job can be done from
const UKOK = /\b(uk|u\.k\.|united kingdom|great britain|england|scotland|wales|london|europe|european|emea|eu\b|worldwide|world ?wide|anywhere|global|international|remote$)/i;
const geoOk = (g) => !g || UKOK.test(g.trim());
// open to people in any country (not "USA only", not a list of countries)
const ANY = /worldwide|world ?wide|anywhere|\bglobal\b/i;
const anyGeo = (g) => !!g && ANY.test(g) && !/\bonly\b/i.test(g);

const items = []; const sources = {};
async function source(name, fn) {
  try {
    const got = await fn();
    items.push(...got); sources[name] = { ok: true, count: got.length };
    console.log(`${name}: ${got.length}`);
  } catch (e) {
    const old = (prev.items || []).filter((x) => x.source === name);
    items.push(...old); sources[name] = { ok: false, error: String(e.message || e), count: old.length, kept: true };
    console.log(`${name}: FAILED (${e.message}); kept ${old.length} previous`);
  }
}
const push = (arr, x) => { if (x.categories.length) arr.push(x); };

// ---------- Remote jobs ----------
await source('remotive', async () => {
  const out = [];
  for (const cat of ['data', 'software-development']) { // two calls per run (~4 a day), as Remotive asks
    const d = await getJSON(`https://remotive.com/api/remote-jobs?category=${cat}`);
    for (const j of d.jobs || []) push(out, {
      id: 'remotive-' + j.id, kind: 'remote', source: 'remotive', sourceName: 'Remotive', title: decode(j.title), company: j.company_name,
      location: j.candidate_required_location || 'Remote', ukOk: geoOk(j.candidate_required_location), type: j.job_type || '', pay: j.salary || '',
      posted: iso(j.publication_date), url: j.url, snippet: clip(strip(j.description)), categories: categorise(j.title, (j.tags || []).join(' '), strip(j.description)),
    });
    await sleep(1500);
  }
  return out;
});
await source('remoteok', async () => {
  const d = await getJSON('https://remoteok.com/api');
  const out = [];
  for (const j of d.slice(1)) push(out, {
    id: 'remoteok-' + j.id, kind: 'remote', source: 'remoteok', sourceName: 'Remote OK', title: decode(j.position || ''), company: j.company,
    location: j.location || 'Remote', ukOk: geoOk(j.location), type: '', pay: money('$', +j.salary_min, +j.salary_max, '/yr'),
    posted: iso(j.date), url: j.url, snippet: clip(strip(j.description)), categories: categorise(j.position || '', (j.tags || []).join(' '), strip(j.description)),
  });
  return out;
});
await source('jobicy', async () => {
  const out = [];
  const calls = ['sql', 'python', 'sap', 'power-bi', 'data-analyst', 'security'].map((t) => `tag=${t}`)
    .concat(['sql', 'python', 'data-analyst', 'power-bi', 'data-science'].map((t) => `tag=${t}&geo=anywhere`), ['geo=anywhere']);
  for (const qs of calls) {
    const d = await getJSON(`https://jobicy.com/api/v2/remote-jobs?count=50&${qs}`);
    for (const j of d.jobs || []) push(out, {
      id: 'jobicy-' + j.id, kind: 'remote', source: 'jobicy', sourceName: 'Jobicy', title: decode(j.jobTitle), company: j.companyName,
      location: j.jobGeo || 'Remote', ukOk: geoOk(j.jobGeo), type: (j.jobType || []).join(', '),
      pay: j.salaryMin ? money(SYM[j.salaryCurrency] || (j.salaryCurrency || '') + ' ', +j.salaryMin, +j.salaryMax, j.salaryPeriod === 'hourly' ? '/hr' : '/yr') : '',
      posted: iso(j.pubDate), url: j.url, snippet: clip(strip(j.jobExcerpt)), categories: categorise(j.jobTitle, (j.jobIndustry || []).join(' '), strip(j.jobExcerpt)),
    });
    await sleep(1200);
  }
  return out;
});
await source('himalayas', async () => {
  const out = [];
  const qs = ['sql', 'python data', 'power bi', 'sap', 'identity access management', 'data analyst', 'machine learning'];
  for (const q of [...qs, ...qs.map((x) => x + '|ww')]) { // second pass: jobs open worldwide
    const [term, ww] = q.split('|');
    const d = await getJSON(`https://himalayas.app/jobs/api/search?q=${encodeURIComponent(term)}${ww ? '&worldwide=true' : ''}`);
    for (const j of d.jobs || []) {
      const loc = (j.locationRestrictions || []).join(', ');
      push(out, {
        id: 'himalayas-' + (j.guid || j.applicationLink) + '-' + j.title, kind: 'remote', source: 'himalayas', sourceName: 'Himalayas', title: decode(j.title), company: j.companyName,
        location: loc || 'Worldwide', ukOk: !loc || loc.split(', ').some(geoOk), type: j.employmentType || '',
        pay: j.minSalary ? money(SYM[j.currency] || '', +j.minSalary, +j.maxSalary, /hour/i.test(j.salaryPeriod) ? '/hr' : /month/i.test(j.salaryPeriod) ? '/month' : '/yr') : '', posted: iso(j.pubDate), url: j.applicationLink,
        snippet: clip(strip(j.excerpt || '')), categories: categorise(j.title, (j.categories || []).join(' '), strip(j.excerpt || '')),
      });
    }
    await sleep(1200);
  }
  return out;
});
await source('arbeitnow', async () => {
  const out = [];
  for (const page of [1, 2, 3]) {
    const d = await getJSON(`https://www.arbeitnow.com/api/job-board-api?page=${page}`);
    for (const j of d.data || []) push(out, {
      id: 'arbeitnow-' + j.slug, kind: 'remote', source: 'arbeitnow', sourceName: 'Arbeitnow', title: decode(j.title), company: j.company_name,
      location: (j.remote ? 'Remote · ' : '') + (j.location || 'Europe'), ukOk: !!j.remote || geoOk(j.location || 'x'), type: (j.job_types || []).join(', '), pay: '',
      posted: iso(j.created_at), url: j.url, snippet: clip(strip(j.description)), categories: categorise(j.title, (j.tags || []).join(' '), strip(j.description)),
    });
    await sleep(1200);
  }
  return out;
});

await source('workingnomads', async () => {
  const d = await getJSON('https://www.workingnomads.com/api/exposed_jobs/');
  const out = [];
  for (const j of d || []) push(out, {
    id: 'wn-' + j.url, kind: 'remote', source: 'workingnomads', sourceName: 'Working Nomads', title: decode(j.title), company: j.company_name,
    location: j.location || 'Remote', ukOk: geoOk(j.location), type: j.category_name || '', pay: '', posted: iso(j.pub_date), url: j.url,
    snippet: clip(strip(j.description)), categories: categorise(j.title, j.tags || '', strip(j.description)),
  });
  return out;
});
await source('weworkremotely', async () => {
  const r = await fetch('https://weworkremotely.com/remote-jobs.rss', { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(45000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const xml = await r.text(); const out = [];
  const tag = (block, name) => { const m = block.match(new RegExp(`<${name}>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</${name}>`)); return m ? decode(m[1].trim()) : ''; };
  for (const block of xml.split('<item>').slice(1)) {
    const full = tag(block, 'title'); const i = full.indexOf(': ');
    const company = i > 0 ? full.slice(0, i) : ''; const title = i > 0 ? full.slice(i + 2) : full;
    const region = tag(block, 'region'); const desc = strip(tag(block, 'description'));
    push(out, {
      id: 'wwr-' + tag(block, 'guid'), kind: 'remote', source: 'weworkremotely', sourceName: 'We Work Remotely', title, company,
      location: region || 'Remote', ukOk: geoOk(region) || /europe|uk/i.test(region), type: tag(block, 'type'), pay: '', posted: iso(tag(block, 'pubDate')),
      url: tag(block, 'link'), snippet: clip(desc), categories: categorise(title, tag(block, 'category') + ' ' + tag(block, 'skills'), desc),
    });
  }
  return out;
});

// ---------- Freelance projects ----------
await source('freelancer', async () => {
  const out = []; const seen = new Set();
  const terms = [...new Set(keywords.categories.flatMap((c) => c.search.slice(0, 1)).concat(['SQL', 'Power BI', 'Python data analysis', 'SAP', 'Tableau', 'Excel VBA dashboard']))];
  for (const q of terms) {
    const d = await getJSON(`https://www.freelancer.com/api/projects/0.1/projects/active/?query=${encodeURIComponent(q)}&limit=50&full_description=false&compact=true`);
    for (const p of d.result?.projects || []) {
      if (seen.has(p.id) || p.status !== 'active' || p.language && p.language !== 'en') continue; seen.add(p.id);
      const cur = p.currency || {}; const b = p.budget || {}; const hourly = p.type === 'hourly';
      push(out, {
        id: 'freelancer-' + p.id, kind: 'freelance', source: 'freelancer', sourceName: 'Freelancer.com', title: decode(p.title), company: '',
        location: 'Remote', ukOk: true, type: hourly ? 'Hourly' : 'Fixed price', pay: money(cur.sign || '', b.minimum, b.maximum, hourly ? '/hr' : '') + (cur.code && cur.code !== 'USD' && cur.code !== 'GBP' ? ' ' + cur.code : ''),
        bids: p.bid_stats?.bid_count ?? null, posted: iso(p.time_submitted || p.submitdate), url: 'https://www.freelancer.com/projects/' + p.seo_url,
        snippet: clip(decode(p.preview_description || '')), categories: categorise(p.title, '', p.preview_description || '', true),
      });
    }
    await sleep(800);
  }
  return out;
});

// ---------- UK public-sector tenders (Contracts Finder) ----------
await source('contractsfinder', async () => {
  const out = [];
  const from = new Date(Date.now() - 14 * 864e5).toISOString().slice(0, 10);
  let url = `https://www.contractsfinder.service.gov.uk/Published/Notices/OCDS/Search?publishedFrom=${from}&stages=tender&limit=100`;
  for (let page = 0; url && page < 40; page++) {
    const d = await getJSON(url);
    for (const r of d.releases || []) {
      const t = r.tender || {};
      if (t.status && t.status !== 'active') continue;
      const end = t.tenderPeriod?.endDate; if (end && Date.parse(end) < Date.now()) continue;
      const text = `${t.description || ''} ${(t.additionalClassifications || []).map((c) => c.description).join(' ')} ${t.classification?.description || ''}`;
      const v = t.value?.amount || t.minValue?.amount;
      push(out, {
        id: 'cf-' + r.ocid, kind: 'tender', source: 'contractsfinder', sourceName: 'Contracts Finder (GOV.UK)', title: decode(t.title || ''), company: r.buyer?.name || '',
        location: t.items?.[0]?.deliveryAddresses?.[0]?.region || 'UK', ukOk: true, type: t.suitability?.sme ? 'Suitable for small businesses' : '', pay: v ? money('£', v) + ' contract value' : '',
        closes: end || null, posted: iso(t.datePublished || r.date), url: (t.documents || []).find((x) => x.documentType === 'tenderNotice')?.url || `https://www.contractsfinder.service.gov.uk/Search/Results`,
        snippet: clip(strip(t.description || '')), categories: categorise(t.title || '', '', text),
      });
    }
    url = d.links?.next || null;
    await sleep(700);
  }
  return out;
});

// ---------- UK public-sector tenders (Find a Tender: most notices since the Procurement Act 2023) ----------
await source('findatender', async () => {
  const out = [];
  const from = new Date(Date.now() - 4 * 864e5).toISOString().slice(0, 19);
  let url = `https://www.find-tender.service.gov.uk/api/1.0/ocdsReleasePackages?updatedFrom=${from}&limit=100`;
  for (let page = 0; url && page < 60; page++) {
    const d = await getJSON(url);
    for (const r of d.releases || []) {
      if (!(r.tag || []).some((t) => t === 'tender' || t === 'tenderUpdate')) continue;
      const t = r.tender || {};
      if (t.status && t.status !== 'active') continue;
      const end = t.tenderPeriod?.endDate; if (end && Date.parse(end) < Date.now()) continue;
      const cpv = (t.items || []).flatMap((i) => (i.additionalClassifications || []).map((c) => c.description)).join(' ');
      const v = t.value?.amount;
      push(out, {
        id: 'fts-' + r.ocid, kind: 'tender', source: 'findatender', sourceName: 'Find a Tender (GOV.UK)', title: decode(t.title || ''), company: r.buyer?.name || '',
        location: 'UK', ukOk: true, type: t.procurementMethodDetails || '', pay: v ? money('£', v) + ' contract value' : '',
        closes: end || null, posted: iso(r.date), url: `https://www.find-tender.service.gov.uk/Notice/${r.id}`,
        snippet: clip(strip(t.description || '')), categories: categorise(t.title || '', '', `${t.description || ''} ${cpv}`),
      });
    }
    url = d.links?.next || null;
    await sleep(700);
  }
  // tenders stay open for weeks: keep earlier finds until they close
  const ids = new Set(out.map((x) => x.id));
  for (const x of prev.items || []) if (x.source === 'findatender' && !ids.has(x.id) && (!x.closes || Date.parse(x.closes) > Date.now())) out.push(x);
  return out;
});

// ---------- UK contract roles already found by the jobs fetcher ----------
await source('uk-contracts', async () => {
  const jobs = JSON.parse(await fs.readFile('docs/data/jobs.json', 'utf8')).jobs || [];
  return jobs.filter((j) => j.contract || j.fixedTerm).map((j) => ({
    id: 'ukc-' + j.id, kind: 'contract', source: 'uk-contracts', sourceName: /^(reed|adzuna)$/i.test(j.source) ? j.source[0].toUpperCase() + j.source.slice(1).toLowerCase() : (j.source || 'Company careers page'),
    title: j.title, company: j.company, location: j.location, ukOk: true, type: j.contract ? 'Day-rate contract' : 'Fixed-term',
    pay: j.salary?.text || (j.salary?.min ? money('£', j.salary.min, j.salary.max, j.salary.period === 'day' ? '/day' : j.salary.period === 'hour' ? '/hr' : '/yr') : ''),
    posted: j.posted || j.firstSeen, url: j.url, snippet: clip(j.snippet || ''), categories: j.categories || [],
  }));
});

// ---------- tidy, de-duplicate, keep recent ----------
const maxAge = { remote: 30, freelance: 14, contract: 30, tender: 60 };
const byKey = new Map();
for (const x of items) {
  if (!x.url || !x.title) continue;
  if (x.kind === 'tender' ? (x.closes && Date.parse(x.closes) < Date.now()) : (x.posted && Date.now() - Date.parse(x.posted) > maxAge[x.kind] * 864e5)) continue;
  const k = (x.title + '|' + (x.company || '')).toLowerCase().replace(/[^a-z0-9|]/g, '');
  if (!byKey.has(k) && !byKey.has(x.id)) { byKey.set(k, x); }
}
// firstSeen: when this listing first appeared here (drives the daily email). Items from before this field existed use their posted date.
const seenBefore = new Map((prev.items || []).map((p) => [p.id, p.firstSeen || p.posted || prev.generatedAt]));
const nowIso = new Date().toISOString();
for (const x of byKey.values()) {
  x.anywhere = x.kind === 'freelance' || (x.kind === 'remote' && anyGeo(x.location));
  x.firstSeen = seenBefore.get(x.id) || (prev.generatedAt ? nowIso : x.posted || nowIso);
}
const all = [...byKey.values()].sort((a, b) => Date.parse(b.posted || 0) - Date.parse(a.posted || 0));
await fs.writeFile(OUT, JSON.stringify({ generatedAt: new Date().toISOString(), categories: keywords.categories.map(({ id, label }) => ({ id, label })), sources, items: all }));
console.log(`Work from anywhere: ${all.filter((x) => x.anywhere).length}`);
console.log(`Opportunities: ${all.length} (${Object.entries(all.reduce((m, x) => (m[x.kind] = (m[x.kind] || 0) + 1, m), {})).map(([k, v]) => k + ' ' + v).join(', ')})`);
