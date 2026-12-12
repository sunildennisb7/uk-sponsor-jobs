import { GROUPS, VISA } from './ideas.js?v=1';

const $ = (s) => document.querySelector(s);
const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = {
  get: (k, d) => { try { return JSON.parse(localStorage.getItem('usj.' + k)) ?? d; } catch { return d; } },
  set: (k, v) => localStorage.setItem('usj.' + k, JSON.stringify(v)),
};
const KIND = { remote: 'Remote job', contract: 'UK contract', freelance: 'Freelance project', tender: 'Public tender' };

const state = {
  tab: store.get('opps.tab', 'all'),
  cat: store.get('opps.cat', 'all'),
  ukOnly: store.get('opps.uk', true),
  payOnly: false,
  age: store.get('opps.age', 14),
  q: '',
  custom: store.get('custom', []), // keywords added on the jobs page
  data: null,
};
let limit = 60;

// ---------- theme (shared with the other pages) ----------
const THEMES = ['auto', 'light', 'dark'];
function applyTheme(t) {
  if (t === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = t;
  $('#themeBtn').textContent = 'Theme: ' + t[0].toUpperCase() + t.slice(1);
  store.set('theme', t);
}
applyTheme(store.get('theme', 'auto'));
$('#themeBtn').onclick = () => applyTheme(THEMES[(THEMES.indexOf(store.get('theme', 'auto')) + 1) % 3]);

// ---------- visa summary ----------
$('#visaList').innerHTML = VISA.map(([v, t, u]) => `<li><b>${esc(v)}:</b> ${esc(t)} <a href="${u}" rel="external">GOV.UK</a></li>`).join('');
if (!store.get('opps.visaSeen', false)) { $('#visaBox').open = true; store.set('opps.visaSeen', true); }

// ---------- helpers ----------
const ago = (iso) => {
  if (!iso) return '';
  const h = (Date.now() - Date.parse(iso)) / 3600e3;
  return h < 1 ? 'just now' : h < 24 ? `${Math.round(h)}h ago` : `${Math.round(h / 24)}d ago`;
};
const fmtDate = (iso) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const catLabel = (id) => state.data?.categories.find((c) => c.id === id)?.label || id;
const textOf = (x) => `${x.title} ${x.company} ${x.location} ${x.snippet}`.toLowerCase();

function matches(x, ignoreCat = false, ignoreKind = false) {
  const any = state.tab === 'anywhere';
  if (!ignoreKind && state.tab !== 'all' && (any ? !x.anywhere : x.kind !== state.tab)) return false;
  if (state.ukOnly && !x.ukOk && !any) return false;
  if (state.payOnly && !x.pay) return false;
  if (x.kind !== 'tender' && x.posted && Date.now() - Date.parse(x.posted) > state.age * 864e5) return false;
  if (state.q && !textOf(x).includes(state.q)) return false;
  if (!ignoreCat && state.cat !== 'all') {
    if (state.cat.startsWith('kw:')) { if (!textOf(x).includes(state.cat.slice(3).toLowerCase())) return false; }
    else if (!x.categories.includes(state.cat)) return false;
  }
  return true;
}

// ---------- render ----------
function renderTabs() {
  document.querySelectorAll('#tabs [data-tab]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === state.tab)));
  if (!state.data) return;
  const base = state.data.items.filter((x) => matches(x, false, true));
  const anyBase = state.data.items.filter((x) => x.anywhere && matches({ ...x, ukOk: true }, false, true));
  document.querySelectorAll('#tabs [data-n]').forEach((s) => { const k = s.dataset.n; s.textContent = k === 'all' ? base.length : k === 'anywhere' ? anyBase.length : base.filter((x) => x.kind === k).length; });
}
function renderCats() {
  const nav = $('#cats');
  const isWays = state.tab === 'ways';
  const pool = state.data ? state.data.items.filter((x) => matches(x, true)) : [];
  const chip = (id, label, n) => `<button class="chip${id.startsWith('kw:') ? ' custom' : ''}" data-cat="${esc(id)}" aria-pressed="${state.cat === id}">${esc(label)}${n == null ? '' : ` <span class="n">${n}</span>`}</button>`;
  const cats = state.data?.categories || [];
  nav.innerHTML = chip('all', 'All topics', isWays ? null : pool.length) +
    cats.map((c) => chip(c.id, c.label, isWays ? null : pool.filter((x) => x.categories.includes(c.id)).length)).join('') +
    (isWays ? '' : state.custom.map((k) => chip('kw:' + k, k, pool.filter((x) => textOf(x).includes(k.toLowerCase())).length)).join(''));
  nav.querySelectorAll('[data-cat]').forEach((b) => b.onclick = () => { state.cat = b.dataset.cat; store.set('opps.cat', state.cat); limit = 60; render(); });
}
function card(x) {
  const meta = [x.company, x.location].filter(Boolean).map(esc).join(' · ');
  const extra = [
    x.type ? esc(x.type) : '',
    x.kind === 'freelance' && x.bids != null ? `${x.bids} bid${x.bids === 1 ? '' : 's'} so far` : '',
    x.kind === 'tender' && x.closes ? `Closes ${fmtDate(x.closes)}` : '',
    x.anywhere && state.tab !== 'anywhere' ? '🌍 Open worldwide' : '',
    !x.ukOk ? '<span class="where no">May be limited to another country</span>' : '',
  ].filter(Boolean).join(' · ');
  return `<article class="job">
    <div class="job-head"><div>
      <h3><a href="${esc(x.url)}" target="_blank" rel="noopener external">${esc(x.title)}</a></h3>
      <p class="meta">${meta}</p>
    </div><span class="kind k-${x.kind}">${KIND[x.kind]}</span></div>
    ${x.pay ? `<div class="pay">${esc(x.pay)}</div>` : ''}
    ${extra ? `<p class="meta">${extra}</p>` : ''}
    ${x.snippet ? `<p class="snippet">${esc(x.snippet)}</p>` : ''}
    <div class="signals">${x.categories.map((c) => `<span class="sig">${esc(catLabel(c))}</span>`).join('')}</div>
    <p class="meta">${esc(x.sourceName)}${x.posted ? ' · ' + ago(x.posted) : ''}</p>
    <div class="actions"><a class="primary" href="${esc(x.url)}" target="_blank" rel="noopener external">${x.kind === 'tender' ? 'View tender' : x.kind === 'freelance' ? 'View project' : 'View & apply'}</a></div>
  </article>`;
}
function renderWays() {
  const topic = state.cat;
  const cat = state.data?.categories.find((c) => c.id === topic);
  const phrase = cat ? cat.label.replace(/\s*\(.*\)$/, '').replace(/ – .*$/, '') : 'SAP GRC';
  const fill = (u) => u.replace('{q}', encodeURIComponent(phrase)).replace('{slug}', phrase.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''));
  $('#ways').innerHTML = `<p class="count">${cat ? `Ideas for <b>${esc(cat.label)}</b>. Search links use “${esc(phrase)}”.` : 'Pick a topic above to tailor the list and search links (they use “SAP GRC” until you do).'} These are well-known platforms, not endorsements. Check each one’s fees and terms.</p>
  <div class="ways">${GROUPS.map((g) => {
    const items = g.items.filter((i) => topic === 'all' || topic.startsWith('kw:') || i.topics === 'all' || i.topics.includes(topic));
    if (!items.length) return '';
    return `<section class="way"><h2>${esc(g.title)}</h2><p>${esc(g.blurb)}</p><ul>${items.map((i) => `<li><a href="${esc(fill(i.url))}" target="_blank" rel="noopener external">${esc(i.name)}</a><span>${esc(i.what)}</span></li>`).join('')}</ul></section>`;
  }).join('')}</div>`;
}
function render() {
  renderTabs(); renderCats();
  const isWays = state.tab === 'ways';
  $('#toolbar').hidden = isWays; $('#list').hidden = isWays; $('#ways').hidden = !isWays;
  $('#anyNote').hidden = state.tab !== 'anywhere';
  $('#fUk').closest('label').hidden = state.tab === 'anywhere';
  if (isWays) { $('#count').textContent = ''; renderWays(); return; }
  if (!state.data) return;
  const list = state.data.items.filter((x) => matches(x));
  $('#count').textContent = `${list.length} opportunit${list.length === 1 ? 'y' : 'ies'}`;
  $('#list').innerHTML = list.length
    ? list.slice(0, limit).map(card).join('') + (list.length > limit ? `<button class="ghost more" id="more">Show more (${list.length - limit} left)</button>` : '')
    : `<div class="empty">Nothing matches right now. Try another topic, a longer time range, or untick “Only work I can do from the UK”.${state.tab === 'freelance' ? ' Freelance projects come and go quickly; the “More ways to earn” tab has marketplaces you can search directly.' : ''}</div>`;
  const m = $('#more'); if (m) m.onclick = () => { limit += 60; render(); };
}

// ---------- events ----------
document.querySelectorAll('#tabs [data-tab]').forEach((b) => b.onclick = () => { state.tab = b.dataset.tab; store.set('opps.tab', state.tab); limit = 60; render(); });
$('#fUk').checked = state.ukOnly; $('#fUk').onchange = (e) => { state.ukOnly = e.target.checked; store.set('opps.uk', state.ukOnly); render(); };
$('#fPay').onchange = (e) => { state.payOnly = e.target.checked; render(); };
$('#fAge').value = String(state.age); $('#fAge').onchange = (e) => { state.age = +e.target.value; store.set('opps.age', state.age); render(); };
let t; $('#q').addEventListener('input', (e) => { clearTimeout(t); t = setTimeout(() => { state.q = e.target.value.trim().toLowerCase(); limit = 60; render(); }, 150); });

render();
try {
  const r = await fetch('../data/opps.json?t=' + Math.floor(Date.now() / 600000), { cache: 'no-cache' });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  state.data = await r.json();
  const failed = Object.entries(state.data.sources || {}).filter(([, s]) => !s.ok).map(([k]) => k);
  $('#updated').textContent = `Updated ${ago(state.data.generatedAt)} · ${state.data.items.length} live listings${failed.length ? ` · ${failed.length} source${failed.length > 1 ? 's' : ''} unavailable last time` : ''}`;
  if (state.cat !== 'all' && !state.cat.startsWith('kw:') && !state.data.categories.some((c) => c.id === state.cat)) state.cat = 'all';
  render();
} catch (e) {
  $('#updated').textContent = 'Could not load listings';
  $('#list').innerHTML = `<div class="empty">The listings haven’t been built yet or couldn’t load (${esc(e.message)}). The “More ways to earn” tab still works.</div>`;
}
