import { buildSQL, TASKS, CONCEPTS, TOPIC_LABELS, TABLE_NOTES, JD_KEYWORDS, DIALECTS } from './practice-db.js?v=5';

const $ = (s) => document.querySelector(s);
const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = {
  get: (k, d) => { try { return JSON.parse(localStorage.getItem('usj.' + k)) ?? d; } catch { return d; } },
  set: (k, v) => localStorage.setItem('usj.' + k, JSON.stringify(v)),
};
const LEVEL = { 1: 'Easy', 2: 'Medium', 3: 'Hard' };

let SQL, baseBytes, db;
const state = {
  task: null,
  done: store.get('sql.done', {}),
  topic: 'all',
  mock: null,
  plan: store.get('sql.plan', null), // task ids recommended by the last JD analysis
};

// ---------- Theme (shared with the jobs page) ----------
const THEMES = ['auto', 'light', 'dark'];
function applyTheme(t) {
  if (t === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = t;
  $('#themeBtn').textContent = 'Theme: ' + t[0].toUpperCase() + t.slice(1);
  store.set('theme', t);
}
applyTheme(store.get('theme', 'auto'));
$('#themeBtn').onclick = () => applyTheme(THEMES[(THEMES.indexOf(store.get('theme', 'auto')) + 1) % 3]);

// ---------- Tabs ----------
function showTab(name) {
  $('#practice').hidden = name !== 'practice';
  $('#prep').hidden = name !== 'prep';
  $('#tabPractice').setAttribute('aria-selected', String(name === 'practice'));
  $('#tabPrep').setAttribute('aria-selected', String(name === 'prep'));
  history.replaceState(null, '', name === 'prep' ? '#prep' : '#');
}
$('#tabPractice').onclick = () => showTab('practice');
$('#tabPrep').onclick = () => showTab('prep');

// ---------- Database ----------
const fresh = () => new SQL.Database(baseBytes);
function execAll(database, sql) { return database.exec(sql); }

async function init() {
  SQL = await initSqlJs({ locateFile: (f) => `https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.10.3/${f}` });
  const seed = new SQL.Database();
  seed.exec(buildSQL());
  baseBytes = seed.export();
  seed.close();
  db = fresh();
  const counts = Object.keys(TABLE_NOTES).map((t) => [t, db.exec(`SELECT COUNT(*) FROM ${t}`)[0].values[0][0]]);
  $('#dbStatus').textContent = `Practice database ready · ${counts.length} tables · ${counts.reduce((a, [, n]) => a + n, 0).toLocaleString('en-GB')} rows`;
  renderSchema(counts);
}

function renderSchema(counts) {
  const el = $('#schema'); el.innerHTML = '';
  for (const [t, n] of counts) {
    const cols = db.exec(`PRAGMA table_info(${t})`)[0].values.map((r) => `${r[1]} ${r[2] ? '<span>' + esc(r[2].toLowerCase()) + '</span>' : ''}${r[5] ? ' 🔑' : ''}`);
    const d = document.createElement('details');
    d.innerHTML = `<summary><code>${t}</code><span class="muted small">${n} rows</span></summary>
      <p class="note">${esc(TABLE_NOTES[t])}</p>
      <div class="cols">${cols.join('<br>')}</div>
      <button class="ghost">Preview rows</button>`;
    d.querySelector('button').onclick = () => { $('#editor').value = `SELECT * FROM ${t} LIMIT 20;`; run(); };
    el.append(d);
  }
}

// ---------- Run queries ----------
function renderResult(sets, ms, changes) {
  const out = $('#results');
  if (!sets.length) {
    out.innerHTML = `<p>Done${changes ? ` · ${changes} row(s) changed` : ''}. The statement returned no rows.</p>`;
    return;
  }
  const html = sets.map((r, i) => {
    const max = 500;
    const rows = r.values.slice(0, max).map((row) => '<tr>' + row.map((v) => v === null ? '<td class="null">NULL</td>' : `<td class="${typeof v === 'number' ? 'num' : ''}">${esc(typeof v === 'number' && !Number.isInteger(v) ? +v.toFixed(6) : v)}</td>`).join('') + '</tr>').join('');
    return `${sets.length > 1 ? `<p class="muted small">Result ${i + 1} of ${sets.length}</p>` : ''}
      <p class="muted small">${r.values.length} row${r.values.length === 1 ? '' : 's'}${r.values.length > max ? ` (showing first ${max})` : ''}</p>
      <table class="grid"><thead><tr>${r.columns.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table>`;
  }).join('');
  out.innerHTML = html;
  $('#runInfo').textContent = `${ms} ms`;
}

function run() {
  const sql = $('#editor').value.trim();
  if (!sql) return;
  store.set('sql.last', $('#editor').value);
  const t0 = performance.now();
  try {
    const sets = execAll(db, sql);
    renderResult(sets, Math.round(performance.now() - t0), db.getRowsModified());
  } catch (e) {
    $('#results').innerHTML = `<p class="err">${esc(e.message)}</p>${hintForError(e.message)}`;
    $('#runInfo').textContent = '';
  }
}
function hintForError(m) {
  const tips = [
    [/no such table: (\w+)/, (x) => `There is no table <code>${esc(x[1])}</code>. Check the Database panel for table names.`],
    [/no such column: ([\w.]+)/, (x) => `Column <code>${esc(x[1])}</code> doesn’t exist (or its table alias isn’t in FROM/JOIN). Check the column list in the Database panel.`],
    [/ambiguous column name: (\w+)/, (x) => `<code>${esc(x[1])}</code> exists in more than one joined table: prefix it with the table alias, e.g. <code>u.${esc(x[1])}</code>.`],
    [/misuse of aggregate/, () => 'Aggregates like COUNT/SUM can’t be used in WHERE: move that condition to HAVING.'],
    [/near "(TOP|top)"/, () => 'SQLite uses <code>LIMIT n</code> at the end instead of <code>SELECT TOP n</code> (that’s T-SQL).'],
    [/syntax error/, () => 'Check commas between columns, matching brackets and quotes (strings use single quotes).'],
  ];
  for (const [re, f] of tips) { const x = m.match(re); if (x) return `<p class="muted small">💡 ${f(x)}</p>`; }
  return '';
}

$('#runBtn').onclick = run;
$('#resetBtn').onclick = () => { db.close(); db = fresh(); $('#results').innerHTML = '<p>Database reset to its original data.</p>'; };
$('#clearBtn').onclick = () => { $('#editor').value = ''; $('#editor').focus(); };
$('#editor').addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); run(); }
  if (e.key === 'Tab' && !e.shiftKey) { e.preventDefault(); const t = e.target, s = t.selectionStart; t.setRangeText('  ', s, t.selectionEnd, 'end'); }
});
$('#editor').value = store.get('sql.last', '');

// ---------- Answer checking ----------
const isNum = (v) => typeof v === 'number' || (typeof v === 'string' && v.trim() !== '' && !isNaN(+v));
function cellEq(a, b) {
  if (a === null || b === null) return a === b;
  if (isNum(a) && isNum(b)) { const x = +a, y = +b; return Math.abs(x - y) < 0.011 || (Math.abs(x - y) < 0.51 && (Number.isInteger(x) || Number.isInteger(y))); }
  return String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
}
const sortKey = (row) => JSON.stringify(row.map((v) => v === null ? null : isNum(v) ? Math.round(+v) : String(v).trim().toLowerCase()));
function lastSet(database, sql, check) {
  const sets = execAll(database, sql);
  const res = check ? execAll(database, check) : sets;
  return res.length ? res[res.length - 1] : { columns: [], values: [] };
}
function compare(task, userSql) {
  const a = fresh(), b = fresh();
  try {
    const exp = lastSet(a, task.solution, task.check);
    let got;
    try { got = lastSet(b, userSql, task.check); } catch (e) { return { ok: false, msg: `Your SQL gave an error: ${e.message}` }; }
    // sql.js returns no result set at all when a SELECT matches 0 rows
    if (!got.columns.length) {
      if (!exp.values.length) return { ok: true, msg: 'Correct! (No rows, as expected.)' };
      const isSelect = /^\s*(with|select)\b/i.test(userSql.replace(/--.*$/gm, '').trim()) || /\bselect\b/i.test(userSql);
      return { ok: false, msg: isSelect ? `Your query returned 0 rows, expected ${exp.values.length}. Check your filters: e.g. "= NULL" never matches (use IS NULL), and text comparisons are case-sensitive.` : 'Your SQL didn’t return any rows. Finish with a SELECT.' };
    }
    if (got.columns.length !== exp.columns.length) return { ok: false, msg: `Expected ${exp.columns.length} column${exp.columns.length === 1 ? '' : 's'} (${exp.columns.join(', ')}), you returned ${got.columns.length}.` };
    if (got.values.length !== exp.values.length) return { ok: false, msg: `Expected ${exp.values.length} row${exp.values.length === 1 ? '' : 's'}, you returned ${got.values.length}. ${got.values.length > exp.values.length ? 'Check for missing filters, a missing DISTINCT, or a join that multiplies rows.' : 'Check for an over-strict filter, an INNER JOIN that should be LEFT, or a missing group.'}` };
    const E = task.ordered ? exp.values : [...exp.values].sort((x, y) => sortKey(x).localeCompare(sortKey(y)));
    const G = task.ordered ? got.values : [...got.values].sort((x, y) => sortKey(x).localeCompare(sortKey(y)));
    for (let i = 0; i < E.length; i++) {
      for (let c = 0; c < E[i].length; c++) {
        if (!cellEq(G[i][c], E[i][c])) {
          // try column-order-insensitive match before failing (not where order is the point, e.g. index columns)
          if (task.ordered) return { ok: false, msg: `Not quite: expected [${E.map((r) => r.map(fmt).join(', ')).join(' → ')}] but found [${G.map((r) => r.map(fmt).join(', ')).join(' → ')}]. Order matters here.` };
          const pe = E.map((r) => [...r].map(String).sort().join('|')).sort().join('\n');
          const pg = G.map((r) => [...r].map(String).sort().join('|')).sort().join('\n');
          if (pe === pg) return { ok: true, msg: 'Correct! (Your columns are in a different order, which is fine.)' };
          return { ok: false, msg: `Right shape (${E.length} rows × ${E[0].length} columns) but the values differ. For example, expected [${E[i].map(fmt).join(', ')}] but found [${G[i].map(fmt).join(', ')}]. Check rounding, filters and which column you aggregate.` };
        }
      }
    }
    return { ok: true, msg: `Correct! ${exp.values.length} row${exp.values.length === 1 ? '' : 's'} match the expected result.` };
  } finally { a.close(); b.close(); }
}
const fmt = (v) => v === null ? 'NULL' : typeof v === 'number' && !Number.isInteger(v) ? +v.toFixed(2) : String(v);

// ---------- Tasks ----------
function topicOptions() {
  const sel = $('#topicFilter');
  const used = [...new Set(TASKS.flatMap((t) => t.topics))];
  sel.innerHTML = `<option value="all">All topics (${TASKS.length})</option>` + (state.plan ? `<option value="plan">My job prep plan (${state.plan.length})</option>` : '') +
    used.map((t) => `<option value="${t}">${esc(TOPIC_LABELS[t] || t)} (${TASKS.filter((x) => x.topics.includes(t)).length})</option>`).join('');
  sel.value = state.topic;
  if (sel.value !== state.topic) { state.topic = 'all'; sel.value = 'all'; }
}
function visibleTasks() {
  if (state.mock) return state.mock.ids.map((id) => TASKS.find((t) => t.id === id));
  if (state.topic === 'plan' && state.plan) return state.plan.map((id) => TASKS.find((t) => t.id === id)).filter(Boolean);
  return TASKS.filter((t) => state.topic === 'all' || t.topics.includes(state.topic));
}
function renderTasks() {
  const list = $('#taskList'); list.innerHTML = '';
  for (const t of visibleTasks()) {
    const li = document.createElement('li');
    const done = state.mock ? state.mock.solved[t.id] : state.done[t.id];
    li.innerHTML = `<button aria-current="${state.task?.id === t.id}"><span class="tick">${done ? '✓' : ''}</span><span>${esc(t.title)}</span><span class="lvl">${LEVEL[t.level]}</span></button>`;
    li.firstChild.onclick = () => openTask(t.id);
    list.append(li);
  }
  const n = Object.keys(state.done).filter((k) => state.done[k]).length;
  $('#progress').textContent = `${n}/${TASKS.length} solved`;
}
function openTask(id) {
  const t = TASKS.find((x) => x.id === id); if (!t) return;
  state.task = t;
  $('#taskCard').hidden = false;
  $('#taskMeta').textContent = `${t.id} · ${LEVEL[t.level]} · ${t.topics.map((x) => TOPIC_LABELS[x] || x).join(' · ')}`;
  $('#taskTitle').textContent = t.title;
  $('#taskPrompt').textContent = t.prompt;
  $('#taskHint').textContent = t.hint;
  $('#taskHintBox').open = false;
  $('#checkResult').hidden = true;
  $('#solutionBox').hidden = true;
  $('#solutionBtn').hidden = !!state.mock;
  const saved = store.get('sql.ans.' + t.id, null);
  $('#editor').value = saved ?? `-- ${t.title}\n`;
  renderTasks();
  showTab('practice');
  $('#taskCard').scrollIntoView({ behavior: 'smooth', block: 'start' });
}
$('#taskClose').onclick = () => { state.task = null; $('#taskCard').hidden = true; renderTasks(); };
$('#editor').addEventListener('input', () => { if (state.task) store.set('sql.ans.' + state.task.id, $('#editor').value); });
$('#checkBtn').onclick = () => {
  if (!state.task) return;
  const r = compare(state.task, $('#editor').value);
  const box = $('#checkResult'); box.hidden = false; box.className = 'check ' + (r.ok ? 'ok' : 'bad'); box.textContent = (r.ok ? '✅ ' : '❌ ') + r.msg;
  if (r.ok) { state.done[state.task.id] = true; store.set('sql.done', state.done); if (state.mock) state.mock.solved[state.task.id] = true; }
  run(); // also show their output
  renderTasks();
};
$('#solutionBtn').onclick = () => { const b = $('#solutionBox'); b.hidden = !b.hidden; b.textContent = state.task.solution; };
$('#nextBtn').onclick = () => {
  const v = visibleTasks(); const i = v.findIndex((t) => t.id === state.task?.id);
  const next = v.slice(i + 1).find((t) => !(state.mock ? state.mock.solved[t.id] : state.done[t.id])) || v[(i + 1) % v.length];
  if (next) openTask(next.id);
};
$('#topicFilter').onchange = (e) => { state.topic = e.target.value; renderTasks(); };

// ---------- Mock interview ----------
function startMock(ids) {
  state.mock = { ids, solved: {}, end: Date.now() + 30 * 60e3 };
  showTab('practice');
  openTask(ids[0]);
  tickMock();
}
function tickMock() {
  const bar = $('#mockBar');
  if (!state.mock) { bar.hidden = true; return; }
  const left = Math.max(0, state.mock.end - Date.now());
  const solved = Object.keys(state.mock.solved).length;
  bar.hidden = false;
  if (left === 0 || solved === state.mock.ids.length) {
    bar.innerHTML = `<span>🏁 Mock interview finished: <b>${solved}/${state.mock.ids.length}</b> solved${left === 0 ? ' (time up)' : ` with ${Math.ceil(left / 60e3)} min to spare`}. Review the solutions to anything you missed.</span><button class="ghost small" id="mockEnd">Close</button>`;
    $('#mockEnd').onclick = () => { state.mock = null; tickMock(); renderTasks(); $('#solutionBtn').hidden = false; };
    $('#solutionBtn').hidden = false;
    return;
  }
  const m = Math.floor(left / 60e3), s = Math.floor(left / 1000) % 60;
  bar.innerHTML = `<span>⏱ Mock interview: <b>${m}:${String(s).padStart(2, '0')}</b> left · ${solved}/${state.mock.ids.length} solved · explain your approach out loud as you go</span><button class="ghost small" id="mockStop">End now</button>`;
  $('#mockStop').onclick = () => { state.mock.end = Date.now(); tickMock(); };
  setTimeout(tickMock, 1000);
}

// ---------- Job description analysis ----------
const TIPS = {
  access: 'Expect access-control scenarios: leavers with active accounts, dormant and generic users, and SoD conflicts. Be ready to explain the user → role → transaction joins (AGR_USERS, AGR_1251) and how you’d validate results against GRC.',
  finance: 'Expect control-testing SQL: self-approval, duplicate invoices, vendor bank changes before payments, weekend or round-amount journals. Describe population, logic, exceptions and evidence for each.',
  window: 'Window functions are a favourite: be fluent with ROW_NUMBER for de-duplication, RANK/DENSE_RANK for top-N, LAG/LEAD for period-over-period, and SUM() OVER for running totals.',
  analytics: 'For BI-heavy roles, talk about star schemas, a date table, what belongs in SQL vs DAX, and query folding. Be able to write a quarterly pivot and % of total.',
  quality: 'Data-quality questions are likely: duplicates (normalise with TRIM/UPPER first), NULL handling, reconciliations with FULL OUTER JOIN and control totals.',
  performance: 'Prepare to read an execution plan and explain indexes (composite order, covering indexes), sargable WHERE clauses, and when partitioning helps.',
  dml: 'For data-engineering style roles: incremental loads with watermarks, MERGE/UPSERT, SCD Type 2, views vs tables, and testing pipelines with row counts.',
  cte: 'Use CTEs to explain multi-step logic clearly. Know a recursive CTE for hierarchies (org charts, composite roles).',
  sap: 'Mention SAP tables by name (USR02, AGR_USERS, AGR_1251, BKPF/BSEG or ACDOCA, LFA1/LFBK, CDHDR/CDPOS) and how you’d extract them (CDS views, HANA SQL, SE16N for audits).',
  python: 'Expect SQL + Python: parameterised queries, pandas.read_sql, pushing aggregation to the database, and building leak-free feature tables for models.',
  dates: 'Practise date bucketing (month/quarter), period-over-period comparisons and date arithmetic in the dialect they use.',
  joins: 'Be crisp on join types and the anti-join (LEFT JOIN … IS NULL / NOT EXISTS), and on why a join can multiply rows.',
  aggregation: 'Know GROUP BY/HAVING cold, COUNT(*) vs COUNT(col), and conditional aggregation with SUM(CASE …).',
};
// a description must look like a data/tech role before we build a SQL plan (stops e.g. 'stock control' in a chef ad matching)
const TECH_ROLE = /\bsql\b|quer(y|ies)|database|\bdata\b|analy[st]|reporting|python|power ?bi|tableau|\bsap\b|s\/?4 ?hana|\betl\b|warehouse|dashboard|software|developer|engineer|\bgrc\b|\bsox\b|itgc|audit|identity|access (control|management)|\biam\b|cyber|security analyst|\bbi\b/i;
function analyse(text) {
  const score = {}; const hits = new Set();
  if (!TECH_ROLE.test(text)) return { none: true, score, hits: [], tasks: [], concepts: [], topTopics: [], dialects: [] };
  for (const [re, w] of JD_KEYWORDS) {
    const g = new RegExp(re.source, 'gi');
    const m = text.match(g);
    if (m) { m.slice(0, 5).forEach((x) => hits.add(x.trim().toLowerCase())); for (const [t, v] of Object.entries(w)) score[t] = (score[t] || 0) + v * Math.min(m.length, 3); }
  }
  score.basics = (score.basics || 0) + 1; score.joins = (score.joins || 0) + 1;
  const senior = /\b(senior|lead|principal|manager|head of|architect|staff)\b/i.test(text);
  const junior = /\b(junior|graduate|entry[- ]level|trainee|apprentice|intern)\b/i.test(text);
  const wantLevel = senior ? 3 : junior ? 1 : 2;
  // a task's relevance is led by its strongest matching topic, so many weak topics don't outrank one strong one
  const rel = (topics) => { const v = topics.map((t) => score[t] || 0).sort((x, y) => y - x); return v[0] + 0.35 * v.slice(1).reduce((a, b) => a + b, 0); };
  const relC = (topics) => topics.reduce((a, t) => a + (score[t] || 0), 0);
  const ranked = TASKS.map((t) => ({ t, r: rel(t.topics) - Math.abs(t.level - wantLevel) * 1.5 + (score[t.topics[0]] || 0) * 0.05 + (t.kw && t.kw.test(text) ? 5 : 0) })).sort((a, b) => b.r - a.r).map((x) => x.t);
  // cover every skill the ad stresses: the best task for each top topic first, then fill by overall relevance
  const focus = Object.entries(score).filter(([t]) => t !== 'basics').sort((a, b) => b[1] - a[1]).filter(([, v], i, arr) => v > 1 && v >= arr[0][1] * 0.4).slice(0, 6).map(([t]) => t);
  const tasks = [];
  for (const topic of focus) for (const t of ranked.filter((x) => x.topics.includes(topic) && !tasks.includes(x)).slice(0, 1)) tasks.push(t);
  for (const t of ranked) { if (tasks.length >= 12) break; if (!tasks.includes(t)) tasks.push(t); }
  tasks.length = Math.min(tasks.length, 12);
  tasks.sort((a, b) => a.level - b.level);
  const concepts = CONCEPTS.map((c) => ({ c, r: relC(c.topics) })).sort((a, b) => b.r - a.r);
  const pickedC = concepts.filter((x) => x.r > 0).slice(0, 12).map((x) => x.c);
  for (const must of [CONCEPTS.find((c) => c.topics.includes('behavioural')), CONCEPTS.find((c) => /logical order/.test(c.q))]) if (!pickedC.includes(must)) pickedC.push(must);
  const topTopics = Object.entries(score).filter(([t]) => t !== 'basics').sort((a, b) => b[1] - a[1]).filter(([, v]) => v > 1).slice(0, 6);
  const dialects = DIALECTS.filter(([re]) => re.test(text));
  return { score, hits: [...hits], senior, junior, wantLevel, tasks, concepts: pickedC, topTopics, dialects };
}

function renderPrep(a) {
  const out = $('#prepOut');
  if (a.none || (!a.topTopics.length && a.hits.length === 0)) {
    out.innerHTML = `<section class="panel"><h2>No SQL skills found</h2><p class="muted">This description doesn’t mention SQL-related skills I recognise. Paste the full description, including the requirements section. Meanwhile, try the general plan from the Practice tab.</p></section>`;
    return;
  }
  const lvlTxt = a.senior ? 'Senior-level role: expect harder, open-ended questions and design trade-offs.' : a.junior ? 'Junior/graduate role: expect fundamentals, joins and aggregation, plus how you think.' : 'Mid-level role: expect solid fundamentals plus some window functions and CTEs.';
  out.innerHTML = `<div class="prep-out">
    <section class="panel">
      <h2>What this interview is likely to test</h2>
      <p class="muted small">${esc(lvlTxt)}</p>
      <div class="chips">${a.topTopics.map(([t, v]) => `<span><b>${esc(TOPIC_LABELS[t] || t)}</b> · ${v >= 6 ? 'high' : v >= 3 ? 'medium' : 'some'} focus</span>`).join('')}</div>
      ${a.hits.length ? `<p class="muted small" style="margin-top:8px">Matched in the description: ${a.hits.slice(0, 18).map(esc).join(', ')}</p>` : ''}
    </section>

    <section class="panel">
      <div class="panel-head"><h2>Hands-on SQL tasks for this role (${a.tasks.length})</h2><button class="primary" id="mockBtn">Start 30-min mock interview</button></div>
      <p class="muted small">Ordered easy → hard. Each one runs against the practice database and is checked automatically.</p>
      <ol class="plan-list">${a.tasks.map((t) => `<li><button class="link-btn" data-task="${t.id}">${esc(t.title)}</button> <span class="muted small">· ${LEVEL[t.level]}${state.done[t.id] ? ' · ✓ solved' : ''}</span><span class="why">${esc(t.prompt)}</span></li>`).join('')}</ol>
    </section>

    <section class="panel qa">
      <h2>Interview questions to practise out loud (${a.concepts.length})</h2>
      <p class="muted small">Answer in your own words first (you can type notes below each question), then compare with the model answer.</p>
      ${a.concepts.map((c, i) => `<details><summary>${i + 1}. ${esc(c.q)}</summary>
        <textarea rows="2" placeholder="Your answer / notes (saved on this device)" data-note="${esc(c.q)}"></textarea>
        <p class="ans"><b>Model answer:</b> ${esc(c.a)}</p></details>`).join('')}
    </section>

    <section class="panel tips">
      <h2>Talking points for this job</h2>
      <ul>${a.topTopics.map(([t]) => TIPS[t] ? `<li><b>${esc(TOPIC_LABELS[t])}:</b> ${esc(TIPS[t])}</li>` : '').join('')}
        <li><b>Sponsorship:</b> check the role’s likely SOC code and salary on the jobs page before the interview, so you can confirm the Certificate of Sponsorship details with confidence.</li></ul>
    </section>

    ${a.dialects.length ? `<section class="panel dialect"><h2>SQL dialect notes</h2><p class="muted small">This practice database is SQLite. The job mentions:</p>${a.dialects.map(([, n, d]) => `<b>${esc(n)}</b>${esc(d)}`).join('')}</section>` : ''}
  </div>`;
  out.querySelectorAll('[data-task]').forEach((b) => b.onclick = () => openTask(b.dataset.task));
  const notes = store.get('sql.notes', {});
  out.querySelectorAll('[data-note]').forEach((t) => { t.value = notes[t.dataset.note] || ''; t.oninput = () => { notes[t.dataset.note] = t.value; store.set('sql.notes', notes); }; });
  $('#mockBtn').onclick = () => {
    const byLevel = (l) => a.tasks.filter((t) => t.level === l);
    const ids = [...byLevel(1).slice(0, 1), ...byLevel(2).slice(0, 2), ...byLevel(3).slice(0, 2)];
    for (const t of a.tasks) if (ids.length < 5 && !ids.includes(t)) ids.push(t);
    startMock(ids.slice(0, 5).map((t) => t.id));
  };
}

$('#analyseBtn').onclick = () => {
  const text = $('#jd').value.trim();
  if (text.length < 40) { $('#prepOut').innerHTML = '<section class="panel"><p>Paste a longer job description (at least a few sentences).</p></section>'; return; }
  store.set('sql.jd', text);
  const a = analyse(text);
  if (!a.none && a.tasks.length) { state.plan = a.tasks.map((t) => t.id); store.set('sql.plan', state.plan); state.topic = 'plan'; topicOptions(); renderTasks(); }
  renderPrep(a);
};
$('#jdClear').onclick = () => { $('#jd').value = ''; $('#prepOut').innerHTML = ''; store.set('sql.jd', ''); };

// ---------- Boot ----------
topicOptions();
renderTasks();
const handoff = store.get('jd', null); // set by "Prep SQL interview" on a job card
if (handoff) { $('#jd').value = handoff; localStorage.removeItem('usj.jd'); showTab('prep'); }
else { $('#jd').value = store.get('sql.jd', ''); showTab(location.hash === '#prep' ? 'prep' : 'practice'); }
try {
  await init();
  if ($('#jd').value.trim().length >= 40 && (handoff || location.hash === '#prep')) $('#analyseBtn').click();
} catch (e) {
  $('#dbStatus').textContent = 'Could not load the database engine';
  $('#results').innerHTML = `<p class="err">The SQL engine failed to load (${esc(e.message)}). Check your internet connection and reload.</p>`;
}
