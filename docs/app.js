const $ = (s) => document.querySelector(s);
const store = {
  get: (k, d) => { try { return JSON.parse(localStorage.getItem('usj.' + k)) ?? d; } catch { return d; } },
  set: (k, v) => localStorage.setItem('usj.' + k, JSON.stringify(v)),
};

const LABEL = {
  eligible: 'Eligible', borderline: 'If paid enough', 'salary-unknown': 'Salary not stated',
  'salary-short': 'Salary too low', 'occupation-ineligible': 'Occupation not eligible',
  contract: 'Contract role', 'unknown-occupation': 'Check SOC code',
};
const RANK = { eligible: 0, borderline: 1, 'salary-unknown': 2, 'salary-short': 3, contract: 4, 'unknown-occupation': 5, 'occupation-ineligible': 6 };
const OK = new Set(['eligible', 'borderline', 'salary-unknown']);
const gbp = (n) => '£' + Math.round(n).toLocaleString('en-GB');
const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let data = { jobs: [], categories: [] };
const state = {
  profile: store.get('profile', 'both'),
  cat: store.get('cat', 'all'),
  custom: store.get('custom', []),
  saved: new Set(store.get('saved', [])),
};
// "new since last visit": remember the previous visit for this whole session
const prevVisit = sessionStorage.getItem('usj.prevVisit') || store.get('lastVisit', null);
sessionStorage.setItem('usj.prevVisit', prevVisit || '');
store.set('lastVisit', new Date().toISOString());

// GitHub repo this page is served from (owner.github.io/repo), for the "edit keywords" link
const ghOwner = location.hostname.endsWith('.github.io') ? location.hostname.split('.')[0] : 'sunildennisb7';
const ghRepo = location.hostname.endsWith('.github.io') ? (location.pathname.split('/')[1] || 'uk-sponsor-jobs') : 'uk-sponsor-jobs';

function verdictFor(j) {
  if (state.profile === 'standard') return j.standard.status;
  if (state.profile === 'newEntrant') return j.newEntrant.status;
  return RANK[j.standard.status] <= RANK[j.newEntrant.status] ? j.standard.status : j.newEntrant.status;
}
function ago(iso) {
  const m = (Date.now() - Date.parse(iso)) / 6e4;
  if (m < 60) return Math.max(1, Math.round(m)) + ' min ago';
  if (m < 1440) return Math.round(m / 60) + ' h ago';
  const d = Math.round(m / 1440); return d === 1 ? 'yesterday' : d + ' days ago';
}
const isNew = (j) => prevVisit && Date.parse(j.firstSeen) > Date.parse(prevVisit);
const textOf = (j) => (j.title + ' ' + j.company + ' ' + j.location + ' ' + j.snippet).toLowerCase();

function matches(j, { ignoreCat = false } = {}) {
  const age = +$('#fAge').value;
  if (Date.now() - Date.parse(j.posted) > age * 864e5) return false;
  if (!ignoreCat && state.cat !== 'all') {
    if (state.cat.startsWith('kw:')) { if (!textOf(j).includes(state.cat.slice(3).toLowerCase())) return false; }
    else if (!j.categories.includes(state.cat)) return false;
  }
  const v = verdictFor(j), fv = $('#fVerdict').value;
  if (fv === 'ok' && !OK.has(v)) return false;
  if (fv === 'eligible' && v !== 'eligible') return false;
  if (fv === 'bad' && OK.has(v)) return false;
  const fs = $('#fSponsor').value;
  if (fs === 'likely' && (j.adRefuses || !(j.adOffers || j.licensedSponsor || j.agency))) return false;
  if (fs === 'ad' && !j.adOffers) return false;
  if (fs === 'notno' && j.adRefuses) return false;
  if ($('#fNoContract').checked && j.contract) return false;
  if ($('#fNoClear').checked && j.clearance) return false;
  if ($('#fNew').checked && !isNew(j)) return false;
  if ($('#fSaved').checked && !state.saved.has(j.id)) return false;
  const q = $('#q').value.trim().toLowerCase();
  if (q && !textOf(j).includes(q)) return false;
  return true;
}

// ---------- Category chips ----------
function renderCats() {
  const base = data.jobs.filter((j) => matches(j, { ignoreCat: true }));
  const count = (pred) => base.filter(pred).length;
  const nav = $('#cats'); nav.innerHTML = '';
  const chip = (id, label, n, custom) => {
    const b = document.createElement('button');
    b.className = 'chip' + (custom ? ' custom' : '');
    b.setAttribute('aria-pressed', String(state.cat === id));
    b.innerHTML = `${esc(label)} <span class="n">${n}</span>` + (custom ? `<span class="x" role="button" aria-label="Remove ${esc(label)}">×</span>` : '');
    b.onclick = (e) => {
      if (e.target.classList.contains('x')) {
        state.custom = state.custom.filter((k) => k !== label); store.set('custom', state.custom);
        if (state.cat === id) state.cat = 'all';
      } else state.cat = id;
      store.set('cat', state.cat); render();
    };
    nav.append(b);
  };
  chip('all', 'All', base.length);
  for (const c of data.categories) chip(c.id, c.label, count((j) => j.categories.includes(c.id)));
  for (const k of state.custom) chip('kw:' + k, k, count((j) => textOf(j).includes(k.toLowerCase())), true);
  const add = document.createElement('button');
  add.className = 'chip add'; add.textContent = '+ Add keyword';
  add.onclick = () => {
    const k = (prompt('Keyword to search for (e.g. "S/4HANA", "SailPoint", "Databricks")') || '').trim();
    if (!k) return;
    if (!state.custom.includes(k)) state.custom.push(k);
    state.cat = 'kw:' + k; store.set('custom', state.custom); store.set('cat', state.cat); render();
  };
  nav.append(add);
  nav.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

// ---------- Search links for boards we can't collect from ----------
function renderKwPanel() {
  const p = $('#kwPanel');
  let label, terms;
  if (state.cat === 'all') { p.hidden = true; return; }
  if (state.cat.startsWith('kw:')) { label = state.cat.slice(3); terms = [label]; }
  else { const c = data.categories.find((x) => x.id === state.cat); if (!c) { p.hidden = true; return; } label = c.label; terms = c.search; }
  const term = terms[0];
  const withVisa = store.get('withVisa', true);
  const q = withVisa ? `${term} visa sponsorship` : term;
  const links = [
    ['LinkedIn (24h)', `https://www.linkedin.com/jobs/search/?keywords=${encodeURIComponent(q)}&location=United%20Kingdom&f_TPR=r86400&sortBy=DD`],
    ['Indeed (24h)', `https://uk.indeed.com/jobs?q=${encodeURIComponent(q)}&l=United+Kingdom&fromage=1&sort=date`],
    ['Reed', `https://www.reed.co.uk/jobs?keywords=${encodeURIComponent(q)}`],
    ['Totaljobs', `https://www.totaljobs.com/jobs/${encodeURIComponent(term.toLowerCase().replace(/\s+/g, '-'))}?postedWithin=1&sort=2`],
    ['CV-Library', `https://www.cv-library.co.uk/search-jobs?q=${encodeURIComponent(q)}&posted=1`],
    ['Find a job (gov.uk)', `https://findajob.dwp.gov.uk/search?q=${encodeURIComponent(term)}&w=UK&d=1`],
  ];
  const isCustom = state.cat.startsWith('kw:');
  p.hidden = false;
  p.innerHTML = `<div class="kw-box">
    <h2>Search “${esc(term)}” on other job sites</h2>
    <div class="kw-links">${links.map(([n, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener">${n} ↗</a>`).join('')}</div>
    ${linkGroupsHtml()}
    <label><input type="checkbox" id="withVisa" ${withVisa ? 'checked' : ''}> Add “visa sponsorship” to these searches</label>
    <p class="hint">LinkedIn and Indeed don’t allow automated collection, so they open in a new tab. Paste a role’s title into the filter box above to compare it with similar roles and their verdicts.${isCustom ? ` Custom keywords filter the jobs already collected. To have this keyword <strong>fetched</strong> from Reed and Adzuna every day, <a href="https://github.com/${ghOwner}/${ghRepo}/edit/main/config/keywords.json" target="_blank" rel="noopener">add it to keywords.json on GitHub</a>.` : ''}</p>
  </div>`;
  $('#withVisa').onchange = (e) => { store.set('withVisa', e.target.checked); renderKwPanel(); };
}

// Employer / recruiter career pages for the selected tab (groups and tabs come from config/companies.json)
function linkGroupsHtml() {
  const groups = Object.entries(data.linkGroups || {}).filter(([, tabs]) => tabs.includes(state.cat)).map(([g]) => g);
  if (!groups.length) return '';
  const html = groups.map((g) => {
    const links = (data.careerLinks || []).filter((c) => c.group === g);
    return links.length ? `<h2 style="margin-top:12px">${esc(g)}</h2>
    <div class="kw-links">${links.map((c) => `<a href="${esc(c.url)}" target="_blank" rel="noopener">${esc(c.name)} ↗</a>`).join('')}</div>` : '';
  }).join('');
  const rec = groups.some((g) => /recruit/i.test(g)) ? 'Recruiters don’t sponsor you themselves: for any role they advertise, ask who the end employer is and which SOC code that employer would use. ' : '';
  return html + `<p class="hint">${rec}These sites can’t be read automatically, so check them here. Paste a role’s title into the filter box above to see its likely SOC code and verdict.</p>`;
}

// ---------- Job cards ----------
function employerQuestion(j) {
  const salaryLine = j.standard?.need ? ` I understand the role would need a salary of at least ${gbp(state.profile === 'newEntrant' ? j.newEntrant.need : j.standard.need)} for sponsorship.` : '';
  return `Hello, I'm interested in the ${j.title} role. I would need Skilled Worker sponsorship. Could you confirm which SOC 2020 occupation code you would use on the Certificate of Sponsorship${j.soc ? ` (I expect ${j.soc} – ${j.socTitle})` : ''}, and that the role is a permanent/fixed-term PAYE position?${salaryLine} Thank you.`;
}

function card(j) {
  const el = $('#tplJob').content.firstElementChild.cloneNode(true);
  const a = el.querySelector('.title'); a.href = j.url; a.textContent = j.title;
  el.querySelector('.open').href = j.url;
  const sal = j.salary?.min ? `${gbp(j.salary.min)}${j.salary.max > j.salary.min ? '–' + gbp(j.salary.max) : ''}${j.salary.period === 'day' ? ' (day-rate, annualised)' : ''}${j.salary.estimated ? ' (est.)' : ''}` : '';
  el.querySelector('.meta').innerHTML = [esc(j.company), esc(j.location), sal && esc(sal), `${ago(j.posted)} · ${esc(j.source)}`].filter(Boolean).join(' · ') + (isNew(j) ? '<span class="badge new">NEW</span>' : '');

  const vs = el.querySelector('.verdicts');
  const pill = (status, who) => `<span class="v v-${status}">${LABEL[status] || status}${who ? ` <small>· ${who}</small>` : ''}</span>`;
  if (state.profile === 'both') {
    vs.innerHTML = j.standard.status === j.newEntrant.status ? pill(j.standard.status, 'both profiles') : pill(j.standard.status, 'experienced') + pill(j.newEntrant.status, 'new entrant');
  } else vs.innerHTML = pill(state.profile === 'standard' ? j.standard.status : j.newEntrant.status);

  const soc = el.querySelector('.soc');
  if (j.soc) {
    soc.innerHTML = `Likely SOC <strong>${j.soc}</strong> ${esc(j.socTitle)}${j.standard?.need ? ` · needs ${gbp(j.standard.need)} (exp.) / ${gbp(j.newEntrant.need)} (new entrant)` : ''} · <span title="How sure the title match is">${j.confidence} confidence</span>`;
  } else soc.textContent = 'Occupation code not recognised from the title';

  const show = state.profile === 'newEntrant' ? [['New entrant', j.newEntrant]] : state.profile === 'standard' ? [['Experienced', j.standard]] : [['Experienced', j.standard], ['New entrant', j.newEntrant]];
  const parts = [];
  if (j.why) parts.push(`<p><span class="lab">Why this code:</span> ${esc(j.why)}.</p>`);
  if (state.profile === 'both' && j.standard.text === j.newEntrant.text) parts.push(`<p>${esc(j.standard.text)}</p>`);
  else for (const [n, v] of show) parts.push(`<p><span class="lab">${n}:</span> ${esc(v.text)}</p>`);
  if (j.alt) parts.push(`<p><span class="lab">Alternative code:</span> ${j.alt} ${esc(j.altTitle)} — ${j.altEligible ? `eligible, going rate ${gbp(j.altRate)}` : 'not eligible (below RQF 6)'}. The employer decides which code applies, based on the duties.</p>`);
  parts.push(`<p><span class="lab">Ask the employer:</span> “Which SOC 2020 code would you use on my Certificate of Sponsorship, and is the role permanent/fixed-term PAYE?”</p>`);
  el.querySelector('.why-body').innerHTML = parts.join('');

  const sig = [];
  if (j.adOffers) sig.push(['good', 'Ad mentions sponsorship']);
  if (j.adRefuses) sig.push(['bad', 'Ad says no sponsorship / right to work required']);
  if (j.licensedSponsor === 'yes' || j.licensedSponsor === true) sig.push(['good', 'On UKVI sponsor register']);
  if (j.licensedSponsor === 'likely') sig.push(['', 'Probably on UKVI register (name match)']);
  if (j.agency) sig.push(['', 'Recruiter: ask who the end employer is']);
  if (j.clearance) sig.push(['warn', 'Security clearance / nationality requirement']);
  if (j.contract) sig.push(['warn', 'Day-rate / IR35 contract']);
  if (j.fixedTerm) sig.push(['', 'Fixed-term: sponsorable if it’s PAYE employment']);
  el.querySelector('.signals').innerHTML = sig.map(([c, t]) => `<span class="sig ${c}">${esc(t)}</span>`).join('');
  el.querySelector('.snippet').textContent = j.snippet;

  const star = el.querySelector('.star');
  const paint = () => { const on = state.saved.has(j.id); star.classList.toggle('on', on); star.textContent = on ? '★' : '☆'; star.setAttribute('aria-pressed', String(on)); };
  paint();
  star.onclick = () => { state.saved.has(j.id) ? state.saved.delete(j.id) : state.saved.add(j.id); store.set('saved', [...state.saved]); paint(); };
  el.querySelector('.prep').onclick = () => {
    store.set('jd', `${j.title}\n${j.company || ''}\n\n${j.snippet || ''}`);
    location.href = 'sql/#prep';
  };
  el.querySelector('.copy').onclick = async () => {
    try { await navigator.clipboard.writeText(employerQuestion(j)); toast('Question copied. Paste it into your application or message.'); }
    catch { prompt('Copy this question:', employerQuestion(j)); }
  };
  return el;
}

function toast(msg) {
  const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.append(t);
  setTimeout(() => t.remove(), 2600);
}

let renderLimit = 60;
function render() {
  document.querySelectorAll('.profile button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.profile === state.profile)));
  renderCats(); renderKwPanel();
  const list = $('#list'); list.innerHTML = '';
  const jobs = data.jobs.filter((j) => matches(j)).sort((a, b) => Date.parse(b.posted) - Date.parse(a.posted));
  $('#count').textContent = `${jobs.length} job${jobs.length === 1 ? '' : 's'}`;
  if (!jobs.length) {
    list.innerHTML = `<div class="empty">No jobs match these filters.<br>Try “Last 30 days”, or set Role verdict / Sponsorship to “Show everything”.</div>`;
    return;
  }
  const frag = document.createDocumentFragment();
  jobs.slice(0, renderLimit).forEach((j) => frag.append(card(j)));
  list.append(frag);
  if (jobs.length > renderLimit) {
    const more = document.createElement('button'); more.className = 'ghost'; more.textContent = `Show more (${jobs.length - renderLimit} left)`;
    more.onclick = () => { renderLimit += 60; render(); };
    list.append(more);
  }
}

// ---------- Boot ----------
const persisted = ['fVerdict', 'fSponsor', 'fAge', 'fNoContract', 'fNoClear'];
for (const id of persisted) {
  const el = document.getElementById(id), v = store.get('f.' + id, null);
  if (v !== null) el.type === 'checkbox' ? (el.checked = v) : (el.value = v);
}
document.querySelectorAll('select, .toggles input').forEach((el) => el.addEventListener('change', () => {
  if (persisted.includes(el.id)) store.set('f.' + el.id, el.type === 'checkbox' ? el.checked : el.value);
  renderLimit = 60; render();
}));
let t; $('#q').addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { renderLimit = 60; render(); }, 150); });
document.querySelectorAll('.profile button').forEach((b) => b.onclick = () => { state.profile = b.dataset.profile; store.set('profile', state.profile); render(); });
$('#helpBtn').onclick = () => $('#help').showModal();
const THEMES = ['auto', 'light', 'dark'];
function applyTheme(t) {
  if (t === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = t;
  $('#themeBtn').textContent = 'Theme: ' + t[0].toUpperCase() + t.slice(1);
  store.set('theme', t);
}
applyTheme(store.get('theme', 'auto'));
$('#themeBtn').onclick = () => applyTheme(THEMES[(THEMES.indexOf(store.get('theme', 'auto')) + 1) % 3]);

try {
  const r = await fetch('data/jobs.json?ts=' + Date.now());
  data = await r.json();
  $('#updated').textContent = `${data.jobs.length} jobs · updated ${ago(data.generatedAt)}`;
  $('#rulesDate').textContent = 'updated ' + new Date(data.rules.updated).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  const src = data.sources || {};
  const s = (n, o) => o ? (o.ok ? `${n} ✓${o.count != null ? ' ' + o.count : ''}${o.skipped ? ' (next run later)' : ''}` : `${n} ✗ (${o.error})`) : '';
  $('#sources').textContent = 'Sources: ' + [s('Reed', src.reed), s('Adzuna', src.adzuna), s('Career pages', src.careerPages), s('UKVI register', src.sponsorRegister)].filter(Boolean).join(' · ');
  if (state.cat !== 'all' && !state.cat.startsWith('kw:') && !data.categories.some((c) => c.id === state.cat)) state.cat = 'all';
  render();
} catch (e) {
  $('#updated').textContent = 'Could not load jobs';
  $('#list').innerHTML = `<div class="empty">Couldn’t load the job list (${esc(e.message)}).</div>`;
}
