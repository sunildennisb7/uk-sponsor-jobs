// Practice database: a fictional UK company running SAP-style finance, procurement and access control.
// Deterministic (seeded) so every answer can be checked. "Today" in the data is 2026-12-05.

function rng(seed) { return () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const R = rng(20261205);
const pick = (a) => a[Math.floor(R() * a.length)];
const int = (a, b) => a + Math.floor(R() * (b - a + 1));
const pad = (n) => String(n).padStart(2, '0');
const addDays = (d, n) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const dateBetween = (a, b) => addDays(a, int(0, Math.round((Date.parse(b) - Date.parse(a)) / 864e5)));
const weekday = (d) => { const w = new Date(d + 'T00:00:00Z').getUTCDay(); return w === 6 ? addDays(d, 2) : w === 0 ? addDays(d, 1) : d; }; // move to Monday
const q = (v) => v === null || v === undefined ? 'NULL' : typeof v === 'number' ? String(v) : `'${String(v).replace(/'/g, "''")}'`;

export const SCHEMA = `
CREATE TABLE departments (dept_id INTEGER PRIMARY KEY, name TEXT NOT NULL, cost_center TEXT NOT NULL);
CREATE TABLE employees (emp_id INTEGER PRIMARY KEY, name TEXT NOT NULL, dept_id INTEGER REFERENCES departments(dept_id), manager_id INTEGER REFERENCES employees(emp_id), job_title TEXT, salary REAL, hire_date TEXT, termination_date TEXT, country TEXT);
CREATE TABLE users (user_id INTEGER PRIMARY KEY, username TEXT UNIQUE NOT NULL, emp_id INTEGER REFERENCES employees(emp_id), user_type TEXT, status TEXT, last_login TEXT, valid_to TEXT);
CREATE TABLE roles (role_id INTEGER PRIMARY KEY, role_name TEXT UNIQUE NOT NULL, description TEXT, is_sensitive INTEGER);
CREATE TABLE tcodes (tcode TEXT PRIMARY KEY, description TEXT, risk_area TEXT);
CREATE TABLE role_tcodes (role_id INTEGER REFERENCES roles(role_id), tcode TEXT REFERENCES tcodes(tcode), PRIMARY KEY (role_id, tcode));
CREATE TABLE user_roles (user_id INTEGER REFERENCES users(user_id), role_id INTEGER REFERENCES roles(role_id), assigned_on TEXT, assigned_by INTEGER, PRIMARY KEY (user_id, role_id));
CREATE TABLE sod_rules (rule_id TEXT PRIMARY KEY, tcode_a TEXT, tcode_b TEXT, risk_description TEXT, severity TEXT);
CREATE TABLE vendors (vendor_id INTEGER PRIMARY KEY, name TEXT, country TEXT, bank_account TEXT, created_by INTEGER, created_on TEXT);
CREATE TABLE invoices (invoice_id INTEGER PRIMARY KEY, vendor_id INTEGER REFERENCES vendors(vendor_id), amount REAL, currency TEXT, invoice_date TEXT, posted_by INTEGER, approved_by INTEGER, status TEXT, paid_date TEXT);
CREATE TABLE gl_entries (entry_id INTEGER PRIMARY KEY, account TEXT, account_name TEXT, cost_center TEXT, amount REAL, posting_date TEXT, posted_by INTEGER, entry_type TEXT);
CREATE TABLE change_log (log_id INTEGER PRIMARY KEY, table_name TEXT, record_id INTEGER, field TEXT, old_value TEXT, new_value TEXT, changed_by INTEGER, changed_at TEXT);
CREATE TABLE sales (order_id INTEGER PRIMARY KEY, customer TEXT, region TEXT, product TEXT, qty INTEGER, unit_price REAL, order_date TEXT);
`;

export const TABLE_NOTES = {
  departments: 'Departments and their cost centres',
  employees: 'Staff (manager_id builds the org chart; termination_date = leaver)',
  users: 'System logins, like SAP USR02 (emp_id is NULL for generic/service accounts)',
  roles: 'Security roles, like SAP PFCG roles',
  tcodes: 'Transaction codes and their risk area',
  role_tcodes: 'Which transactions each role allows (like AGR_1251)',
  user_roles: 'Which roles each user has (like AGR_USERS)',
  sod_rules: 'Segregation-of-duties rules: holding tcode_a AND tcode_b is a conflict',
  vendors: 'Supplier master data (like LFA1/LFBK)',
  invoices: 'Supplier invoices; posted_by/approved_by are user_ids',
  gl_entries: 'General ledger postings (like BKPF/BSEG)',
  change_log: 'Change history (like CDHDR/CDPOS)',
  sales: 'Sales orders for analytics practice',
};

export function buildSQL() {
  const out = [SCHEMA];
  const ins = (t, rows) => { for (const r of rows) out.push(`INSERT INTO ${t} VALUES (${r.map(q).join(',')});`); };

  const depts = [[1, 'Operations', 'CC1000'], [2, 'Finance', 'CC2000'], [3, 'Procurement', 'CC3000'], [4, 'IT', 'CC4000'], [5, 'HR', 'CC5000'], [6, 'Sales', 'CC6000'], [7, 'Internal Audit', 'CC7000'], [8, 'Treasury', 'CC8000']];
  ins('departments', depts);

  const first = ['Aisha', 'Ben', 'Chloe', 'Daniel', 'Emily', 'Farhan', 'Grace', 'Harry', 'Isla', 'Jack', 'Kavya', 'Liam', 'Maya', 'Noah', 'Olivia', 'Priya', 'Rhys', 'Sophie', 'Tom', 'Uma', 'Vikram', 'Zara', 'Callum', 'Megan', 'Arjun', 'Hannah', 'Owen', 'Fatima', 'Lewis', 'Niamh'];
  const last = ['Patel', 'Smith', 'Jones', 'Khan', 'Taylor', "O'Brien", 'Williams', 'Brown', 'Singh', 'Evans', 'Thomas', 'Roberts', 'Walker', 'Wright', 'Hughes', 'Ahmed', 'Green', 'Clarke', 'Murphy', 'Shah', 'Lewis', 'Wood', 'Hall', 'Martin', 'Davies'];
  const titles = { 1: ['Operations Analyst', 'Warehouse Lead', 'Operations Manager'], 2: ['Accountant', 'AP Clerk', 'Finance Analyst', 'Financial Controller'], 3: ['Buyer', 'Procurement Analyst', 'Category Manager'], 4: ['SAP Security Analyst', 'SAP Basis Consultant', 'Data Engineer', 'IT Support'], 5: ['HR Advisor', 'Payroll Specialist'], 6: ['Sales Executive', 'Account Manager'], 7: ['Internal Auditor', 'IT Auditor'], 8: ['Treasury Analyst', 'Cash Manager'] };
  const usedNames = new Set();
  const newName = () => { let n; do n = pick(first) + ' ' + pick(last); while (usedNames.has(n)); usedNames.add(n); return n; };
  const emps = [];
  emps.push({ id: 1, name: newName(), dept: 1, mgr: null, title: 'Managing Director', salary: 145000, hire: '2014-03-03', term: null, country: 'UK' });
  // emp 2-8 head Finance..Treasury (emp 2 = Head of Finance, used in exercises); emp 9 runs Operations under the MD
  const heads = [[2, 2, 'Head of Finance'], [3, 3, 'Head of Procurement'], [4, 4, 'Head of IT'], [5, 5, 'Head of HR'], [6, 6, 'Head of Sales'], [7, 7, 'Head of Internal Audit'], [8, 8, 'Head of Treasury'], [9, 1, 'Operations Manager']];
  for (const [id, dept, title] of heads) emps.push({ id, name: newName(), dept, mgr: 1, title, salary: int(78, 105) * 1000, hire: dateBetween('2015-01-01', '2020-12-31'), term: null, country: 'UK' });
  const headOf = { 1: 9, 2: 2, 3: 3, 4: 4, 5: 5, 6: 6, 7: 7, 8: 8 };
  const deptWeights = [1, 2, 2, 2, 3, 3, 3, 4, 4, 4, 5, 6, 6, 7, 8, 2, 3, 4];
  for (let id = 10; id <= 64; id++) {
    const dept = pick(deptWeights);
    const peers = emps.filter((e) => e.dept === dept && e.id !== headOf[dept] && e.id > 9);
    const mgr = peers.length && R() < 0.35 ? pick(peers).id : headOf[dept];
    emps.push({ id, name: newName(), dept, mgr, title: pick(titles[dept]), salary: int(26, 92) * 1000 + int(0, 9) * 100, hire: dateBetween('2016-01-01', '2026-09-30'), term: null, country: R() < 0.85 ? 'UK' : pick(['IE', 'DE', 'IN', 'PL']) });
  }
  const leavers = [];
  while (leavers.length < 7) { const e = pick(emps.filter((x) => x.id > 9 && !x.term)); e.term = dateBetween('2026-02-01', '2026-11-20'); leavers.push(e); }
  ins('employees', emps.map((e) => [e.id, e.name, e.dept, e.mgr, e.title, e.salary, e.hire, e.term, e.country]));

  // users
  const users = []; const unames = new Set();
  for (const e of emps) {
    const [f, ...l] = e.name.split(' ');
    let u = (f[0] + l.join('').replace(/[^A-Za-z]/g, '')).toUpperCase().slice(0, 12); let k = 1;
    while (unames.has(u)) u = u.slice(0, 11) + ++k; unames.add(u);
    let status = 'ACTIVE', valid = '9999-12-31';
    if (e.term) { status = leavers.indexOf(e) < 4 ? 'ACTIVE' : 'LOCKED'; }
    const lastLogin = e.term ? addDays(e.term, -int(0, 10)) : (R() < 0.13 ? dateBetween('2026-03-01', '2026-07-25') : dateBetween('2026-10-01', '2026-12-04'));
    if (!e.term && R() < 0.07) valid = dateBetween('2026-06-30', '2026-11-30');
    users.push({ id: e.id, u, emp: e.id, type: 'DIALOG', status, lastLogin, valid, dept: e.dept, title: e.title });
  }
  for (const [i, u, type, last] of [[65, 'FIREFIGHTER01', 'DIALOG', '2026-11-28'], [66, 'BATCH_JOB', 'SYSTEM', '2026-12-05'], [67, 'TEST_USER', 'DIALOG', '2026-04-14'], [68, 'ADMIN_TEMP', 'DIALOG', '2026-09-02']]) users.push({ id: i, u, emp: null, type, status: 'ACTIVE', lastLogin: last, valid: u === 'ADMIN_TEMP' ? '2026-09-30' : '9999-12-31' });
  ins('users', users.map((u) => [u.id, u.u, u.emp, u.type, u.status, u.lastLogin, u.valid]));

  // roles & tcodes
  const tcodes = [['FB60', 'Enter vendor invoice', 'Accounts payable'], ['MIRO', 'Enter incoming invoice (PO)', 'Accounts payable'], ['F110', 'Automatic payment run', 'Payments'], ['XK01', 'Create vendor', 'Vendor master'], ['XK02', 'Change vendor (incl. bank details)', 'Vendor master'], ['ME21N', 'Create purchase order', 'Purchasing'], ['MIGO', 'Goods receipt', 'Inventory'], ['FB50', 'Post G/L journal', 'General ledger'], ['OB52', 'Open/close posting periods', 'Period close'], ['PA30', 'Maintain HR master data', 'HR'], ['PC00', 'Run payroll', 'Payroll'], ['VA01', 'Create sales order', 'Sales'], ['SU01', 'Maintain users', 'Security admin'], ['PFCG', 'Maintain roles', 'Security admin'], ['SM59', 'RFC destinations', 'Basis'], ['FB03', 'Display document', 'Display'], ['ME23N', 'Display purchase order', 'Display'], ['VA03', 'Display sales order', 'Display'], ['FF7A', 'Cash position', 'Treasury']];
  ins('tcodes', tcodes);
  const roles = [[1, 'Z_AP_CLERK', 'Accounts payable clerk', 0, ['FB60', 'MIRO']], [2, 'Z_AP_PAYMENT', 'Payment run', 1, ['F110']], [3, 'Z_VENDOR_MAINT', 'Vendor master maintenance', 1, ['XK01', 'XK02']], [4, 'Z_PURCHASER', 'Buyer', 0, ['ME21N', 'ME23N']], [5, 'Z_GR_CLERK', 'Goods receipt', 0, ['MIGO']], [6, 'Z_GL_ACCOUNTANT', 'G/L accountant', 0, ['FB50', 'FB03']], [7, 'Z_PERIOD_CLOSE', 'Period close', 1, ['OB52']], [8, 'Z_HR_ADMIN', 'HR administrator', 1, ['PA30']], [9, 'Z_PAYROLL', 'Payroll', 1, ['PC00']], [10, 'Z_SALES_ORDER', 'Sales order entry', 0, ['VA01', 'VA03']], [11, 'Z_BASIS_ADMIN', 'Basis/security admin', 1, ['SU01', 'PFCG', 'SM59']], [12, 'Z_DISPLAY_ALL', 'Display only', 0, ['FB03', 'ME23N', 'VA03']], [13, 'Z_FIREFIGHTER', 'Emergency access', 1, ['SU01', 'FB50', 'XK02', 'F110']], [14, 'Z_TREASURY', 'Treasury', 1, ['FF7A', 'F110']]];
  ins('roles', roles.map((r) => r.slice(0, 4)));
  ins('role_tcodes', roles.flatMap((r) => r[4].map((t) => [r[0], t])));
  ins('sod_rules', [['SOD01', 'XK02', 'F110', 'Change vendor bank details and run payments', 'Critical'], ['SOD02', 'ME21N', 'MIGO', 'Create PO and post goods receipt', 'High'], ['SOD03', 'ME21N', 'MIRO', 'Create PO and enter invoice', 'High'], ['SOD04', 'FB60', 'F110', 'Enter invoice and pay it', 'Critical'], ['SOD05', 'SU01', 'PFCG', 'Create users and maintain roles', 'High'], ['SOD06', 'PA30', 'PC00', 'Change HR data and run payroll', 'High'], ['SOD07', 'FB50', 'OB52', 'Post journals and open closed periods', 'Medium'], ['SOD08', 'XK01', 'FB60', 'Create vendor and enter its invoices', 'High']]);

  const ur = new Map(); const add = (u, r) => { const k = u + '-' + r; if (!ur.has(k)) ur.set(k, [u, r, dateBetween('2023-01-01', '2026-11-30'), 4]); };
  const deptRoles = { 1: [5], 2: [6], 3: [4], 4: [12], 5: [8], 6: [10], 7: [12], 8: [14] };
  for (const u of users.filter((x) => x.emp)) {
    for (const r of deptRoles[u.dept] || []) add(u.id, r);
    if (/AP Clerk/.test(u.title)) add(u.id, 1);
    if (/Controller|Head of Finance/.test(u.title)) add(u.id, 7);
    if (/Payroll/.test(u.title)) add(u.id, 9);
    if (/Security|Basis/.test(u.title)) add(u.id, 11);
    if (/Procurement Analyst|Category/.test(u.title)) add(u.id, 3);
    if (u.dept === 3 && R() < 0.4) add(u.id, 5);
    if (R() < 0.3) add(u.id, 12);
  }
  const dialog = users.filter((x) => x.emp);
  for (let i = 0; i < 16; i++) add(pick(dialog).id, pick([1, 2, 3, 4, 5, 6, 7, 9, 11, 1, 2, 3]));
  add(65, 13); add(66, 12); add(67, 1); add(67, 2); add(68, 11);
  ins('user_roles', [...ur.values()]);

  // vendors (with a few duplicate names)
  const vnames = ['Acme Supplies Ltd', 'Brightline Logistics', 'Castle Office Solutions', 'Delta Cleaning Services', 'Evergreen Packaging', 'Fulcrum IT Services', 'Granite Facilities', 'Harbour Freight UK', 'Ironbridge Consulting', 'Juniper Catering', 'Kestrel Security', 'Lumen Energy', 'Meridian Software', 'Northgate Print', 'Oakwood Furniture', 'Pinnacle Recruitment', 'Quayside Engineering', 'Redwood Legal LLP', 'Summit Training', 'Thames Telecom', 'Unity Insurance', 'Vantage Analytics', 'Westfield Electrical', 'York Data Centres', 'Zenith Marketing', 'Apex Hardware', 'Beacon Travel', 'Crown Stationery', 'Dynamo Couriers', 'Elm Street Media', 'Foxglove HR Ltd', 'Greenfield Waste', 'Hilltop Software', 'Islington Cabs', 'Jade Translation', 'Keystone Audit', 'Lighthouse Cloud'];
  const vendors = vnames.map((n, i) => [i + 1, n, R() < 0.85 ? 'GB' : pick(['IE', 'NL', 'DE', 'US']), 'GB' + int(10, 99) + 'BANK' + int(10000000, 99999999), pick([10, 11, 12, 14, 3]), dateBetween('2019-01-01', '2025-06-30')]);
  vendors.push([38, 'ACME SUPPLIES LTD ', 'GB', 'GB55BANK' + int(10000000, 99999999), 21, '2025-11-03']);
  vendors.push([39, 'Fulcrum IT services', 'GB', 'GB21BANK' + int(10000000, 99999999), 21, '2026-02-17']);
  vendors.push([40, 'kestrel security', 'GB', 'GB78BANK' + int(10000000, 99999999), 30, '2026-05-09']);
  ins('vendors', vendors);

  // invoices
  const ap = [...new Set([...ur.values()].filter((x) => x[1] === 1).map((x) => x[0]))];
  const approvers = users.filter((u) => u.emp && (u.dept === 2 || u.dept === 8)).map((u) => u.id);
  const invoices = [];
  for (let id = 1; id <= 420; id++) {
    const inv = dateBetween('2025-01-06', '2026-11-28');
    const amount = Math.round(Math.exp(4 + R() * 6.6) * 100) / 100;
    const posted = pick(ap);
    const r = R();
    const approved = r < 0.05 ? posted : r < 0.09 ? null : pick(approvers.filter((a) => a !== posted));
    const s = R(); const status = s < 0.7 ? 'PAID' : s < 0.92 ? 'OPEN' : 'BLOCKED';
    invoices.push([id, int(1, 40), amount, 'GBP', inv, posted, approved, status, status === 'PAID' ? addDays(inv, int(5, 45)) : null]);
  }
  for (const src of [12, 57, 133, 201, 288, 349]) { const c = [...invoices[src - 1]]; c[0] = invoices.length + 1; invoices.push(c); }

  // change log: vendor bank account changes, some followed quickly by a payment
  const log = []; let lid = 1;
  for (let i = 0; i < 26; i++) {
    const v = pick(vendors); const at = dateBetween('2025-03-01', '2026-11-20');
    log.push([lid++, 'vendors', v[0], 'bank_account', v[3], 'GB' + int(10, 99) + 'BANK' + int(10000000, 99999999), pick([...ur.values()].filter((x) => [3, 13].includes(x[1])).map((x) => x[0])), at]);
  }
  for (const k of [0, 1, 2, 3, 4]) { // make sure a few suspicious change -> payment patterns exist
    const L = log[k]; const id = invoices.length + 1; const d = addDays(L[7], int(1, 6));
    invoices.push([id, L[2], Math.round((8000 + R() * 30000) * 100) / 100, 'GBP', addDays(d, -int(10, 30)), pick(ap), pick(approvers), 'PAID', d]);
  }
  for (const user of [12, 20, 31]) log.push([lid++, 'users', user, 'status', 'LOCKED', 'ACTIVE', 66, dateBetween('2026-06-01', '2026-11-30')]);
  ins('invoices', invoices);
  ins('change_log', log);

  // general ledger
  const accts = [['400000', 'Revenue'], ['500000', 'Cost of sales'], ['610000', 'Salaries'], ['620000', 'Travel'], ['630000', 'IT costs'], ['640000', 'Consulting'], ['650000', 'Office costs'], ['700000', 'Accruals']];
  const posters = [...new Set([...ur.values()].filter((x) => [6, 13].includes(x[1])).map((x) => x[0]))];
  const gl = [];
  for (let id = 1; id <= 520; id++) {
    const [a, n] = pick(accts); const manual = R() < 0.25;
    const amt = manual && R() < 0.3 ? int(1, 20) * 5000 : Math.round((R() * 18000 + 50) * 100) / 100;
    const d = dateBetween('2025-01-01', '2026-11-30');
    gl.push([id, a, n, depts[int(0, 7)][2], a === '400000' ? -amt : amt, manual && R() < 0.15 ? d : weekday(d), pick(posters), manual ? 'MANUAL' : 'AUTO']);
  }
  ins('gl_entries', gl);

  // sales
  const regions = ['London', 'South East', 'Midlands', 'North West', 'Scotland', 'Wales'];
  const products = [['Laptop Pro', 1150], ['Monitor 27"', 240], ['Dock Station', 165], ['Headset', 85], ['Software Licence', 420]];
  const customers = Array.from({ length: 28 }, (_, i) => `Customer ${String.fromCharCode(65 + (i % 26))}${i >= 26 ? 2 : ''}`);
  const sales = [];
  for (let id = 1; id <= 950; id++) {
    const date = dateBetween('2025-01-02', '2026-11-30');
    let cust = pick(customers);
    if (date >= '2026-01-01' && ['Customer C', 'Customer K', 'Customer T'].includes(cust)) cust = pick(customers.slice(0, 2));
    const [p, price] = pick(products);
    sales.push([id, cust, pick(regions), p, int(1, 25), Math.round(price * (0.9 + R() * 0.2) * 100) / 100, date]);
  }
  ins('sales', sales);
  return out.join('\n');
}

// ---------------- Hands-on tasks (each is checked against the solution's result) ----------------
// topics: basics, joins, aggregation, window, cte, subquery, quality, dates, access, finance, analytics, dml, performance
export const TASKS = [
  { id: 'T01', level: 1, topics: ['basics', 'dates', 'access'], title: 'Dormant users', prompt: 'List the username and last_login of ACTIVE users whose last login was before 2026-08-01 (dormant accounts).', hint: 'Filter on two columns in WHERE. Dates are stored as text in YYYY-MM-DD format, so they compare correctly.', solution: "SELECT username, last_login\nFROM users\nWHERE status = 'ACTIVE' AND last_login < '2026-08-01'\nORDER BY last_login;" },
  { id: 'T02', level: 1, topics: ['basics', 'aggregation', 'joins'], title: 'Headcount by department', prompt: 'Show each department name and its number of employees (include departments with none).', hint: 'LEFT JOIN departments to employees, then GROUP BY. COUNT(e.emp_id) ignores NULLs.', solution: 'SELECT d.name, COUNT(e.emp_id) AS headcount\nFROM departments d\nLEFT JOIN employees e ON e.dept_id = d.dept_id\nGROUP BY d.dept_id, d.name\nORDER BY headcount DESC;' },
  { id: 'T03', level: 1, topics: ['joins', 'access'], title: 'Generic accounts', prompt: 'Find users that are not linked to any employee (generic, test or service accounts). Show username and user_type.', hint: 'LEFT JOIN users to employees and keep rows where the employee side is NULL.', solution: 'SELECT u.username, u.user_type\nFROM users u\nLEFT JOIN employees e ON e.emp_id = u.emp_id\nWHERE e.emp_id IS NULL;' },
  { id: 'T04', level: 1, topics: ['joins', 'access', 'quality'], title: 'Leavers with active access', prompt: 'User access review: list employee name, username and termination_date for leavers whose user account is still ACTIVE.', hint: 'Join employees to users on emp_id. A leaver has a non-NULL termination_date.', solution: "SELECT e.name, u.username, e.termination_date\nFROM employees e\nJOIN users u ON u.emp_id = e.emp_id\nWHERE e.termination_date IS NOT NULL\n  AND u.status = 'ACTIVE';" },
  { id: 'T05', level: 1, topics: ['aggregation', 'joins', 'access'], title: 'Users with many roles', prompt: 'Show username and number of roles for users who hold 3 or more roles.', hint: 'GROUP BY the user, then filter the groups with HAVING (not WHERE).', solution: 'SELECT u.username, COUNT(*) AS role_count\nFROM users u\nJOIN user_roles ur ON ur.user_id = u.user_id\nGROUP BY u.user_id, u.username\nHAVING COUNT(*) >= 3;' },
  { id: 'T06', level: 1, topics: ['joins', 'access', 'sap'], title: 'Who can run payments?', prompt: 'List the distinct usernames that can execute transaction F110 (payment run) through any of their roles.', hint: 'users → user_roles → role_tcodes. Use DISTINCT because a user may get F110 from two roles.', solution: "SELECT DISTINCT u.username\nFROM users u\nJOIN user_roles ur ON ur.user_id = u.user_id\nJOIN role_tcodes rt ON rt.role_id = ur.role_id\nWHERE rt.tcode = 'F110';" },
  { id: 'T07', level: 3, topics: ['access', 'joins', 'cte', 'sap'], title: 'SoD conflicts per user', prompt: 'Find every segregation-of-duties conflict: username, rule_id and severity, where the user holds BOTH tcode_a and tcode_b of a rule (possibly from different roles).', hint: 'First build each user\'s distinct tcodes (a CTE). Then join sod_rules to that CTE twice: once for tcode_a and once for tcode_b, on the same user.', solution: 'WITH user_tcodes AS (\n  SELECT DISTINCT ur.user_id, rt.tcode\n  FROM user_roles ur\n  JOIN role_tcodes rt ON rt.role_id = ur.role_id\n)\nSELECT u.username, s.rule_id, s.severity\nFROM sod_rules s\nJOIN user_tcodes a ON a.tcode = s.tcode_a\nJOIN user_tcodes b ON b.tcode = s.tcode_b AND b.user_id = a.user_id\nJOIN users u ON u.user_id = a.user_id;' },
  { id: 'T08', level: 2, topics: ['access', 'aggregation', 'cte'], title: 'Conflicts by severity', prompt: 'Using the SoD logic from the previous task, count conflicts (user + rule pairs) by severity.', hint: 'Wrap the conflict query in a CTE and GROUP BY severity.', solution: 'WITH user_tcodes AS (\n  SELECT DISTINCT ur.user_id, rt.tcode FROM user_roles ur JOIN role_tcodes rt ON rt.role_id = ur.role_id\n), conflicts AS (\n  SELECT a.user_id, s.rule_id, s.severity\n  FROM sod_rules s\n  JOIN user_tcodes a ON a.tcode = s.tcode_a\n  JOIN user_tcodes b ON b.tcode = s.tcode_b AND b.user_id = a.user_id\n)\nSELECT severity, COUNT(*) AS conflicts\nFROM conflicts\nGROUP BY severity;' },
  { id: 'T09', level: 2, topics: ['access', 'joins', 'sap'], title: 'Roles that conflict by design', prompt: 'Which single roles contain both transactions of an SoD rule on their own? Show role_name and rule_id.', hint: 'Join role_tcodes to itself through sod_rules on the same role_id.', solution: 'SELECT r.role_name, s.rule_id\nFROM sod_rules s\nJOIN role_tcodes a ON a.tcode = s.tcode_a\nJOIN role_tcodes b ON b.tcode = s.tcode_b AND b.role_id = a.role_id\nJOIN roles r ON r.role_id = a.role_id;' },
  { id: 'T10', level: 1, topics: ['finance', 'joins', 'access'], title: 'Self-approved invoices', prompt: 'Control test: list invoice_id, the posting username and amount for invoices approved by the same user who posted them.', hint: 'Compare two columns of the same row, then join users to get the name.', solution: 'SELECT i.invoice_id, u.username, i.amount\nFROM invoices i\nJOIN users u ON u.user_id = i.posted_by\nWHERE i.posted_by = i.approved_by;' },
  { id: 'T11', level: 2, topics: ['finance', 'quality', 'aggregation'], title: 'Duplicate invoices', prompt: 'Find potential duplicate payments: vendor_id, amount, invoice_date and the number of copies, where the same vendor, amount and date appear more than once.', hint: 'GROUP BY all three columns and keep groups with COUNT(*) > 1.', solution: 'SELECT vendor_id, amount, invoice_date, COUNT(*) AS copies\nFROM invoices\nGROUP BY vendor_id, amount, invoice_date\nHAVING COUNT(*) > 1;' },
  { id: 'T12', level: 2, topics: ['finance', 'aggregation', 'joins'], title: 'Top vendors paid in 2026', prompt: 'Show the top 5 vendors by total amount PAID in 2026 (by paid_date): vendor name and total_paid rounded to 2 decimals.', hint: "Filter status = 'PAID' and the paid_date range, GROUP BY vendor, ORDER BY the total DESC, LIMIT 5.", solution: "SELECT v.name, ROUND(SUM(i.amount), 2) AS total_paid\nFROM invoices i\nJOIN vendors v ON v.vendor_id = i.vendor_id\nWHERE i.status = 'PAID' AND i.paid_date BETWEEN '2026-01-01' AND '2026-12-31'\nGROUP BY v.vendor_id, v.name\nORDER BY total_paid DESC\nLIMIT 5;" },
  { id: 'T13', level: 2, topics: ['finance', 'dates'], title: 'Weekend postings', prompt: 'List entry_id, posting_date and amount for general-ledger entries posted on a Saturday or Sunday.', hint: "In SQLite, strftime('%w', date) returns '0' for Sunday and '6' for Saturday.", solution: "SELECT entry_id, posting_date, amount\nFROM gl_entries\nWHERE strftime('%w', posting_date) IN ('0', '6');" },
  { id: 'T14', level: 3, topics: ['finance', 'access', 'joins', 'dates'], title: 'Bank change then payment', prompt: 'Fraud red flag: for vendors whose bank_account was changed (change_log), list vendor name, changed_at, invoice_id and paid_date of PAID invoices paid within 7 days after the change.', hint: "Join change_log (table_name = 'vendors', field = 'bank_account') to vendors and invoices on the vendor id. Use date(changed_at, '+7 days').", solution: "SELECT v.name, c.changed_at, i.invoice_id, i.paid_date\nFROM change_log c\nJOIN vendors v ON v.vendor_id = c.record_id\nJOIN invoices i ON i.vendor_id = c.record_id\nWHERE c.table_name = 'vendors' AND c.field = 'bank_account'\n  AND i.status = 'PAID'\n  AND i.paid_date BETWEEN c.changed_at AND date(c.changed_at, '+7 days');" },
  { id: 'T15', level: 1, topics: ['aggregation', 'dates', 'finance'], title: 'Monthly invoice totals', prompt: 'Total invoice amount per month (YYYY-MM) for invoice_date in 2026, rounded to 2 decimals.', hint: "strftime('%Y-%m', invoice_date) gives the month.", solution: "SELECT strftime('%Y-%m', invoice_date) AS month, ROUND(SUM(amount), 2) AS total\nFROM invoices\nWHERE invoice_date >= '2026-01-01'\nGROUP BY month\nORDER BY month;" },
  { id: 'T16', level: 2, topics: ['aggregation', 'subquery'], title: 'Above-average departments', prompt: 'Which departments have an average salary above the company-wide average? Show department name and average salary rounded to whole pounds.', hint: 'HAVING AVG(...) > (subquery that computes the overall average).', solution: 'SELECT d.name, ROUND(AVG(e.salary), 0) AS avg_salary\nFROM employees e\nJOIN departments d ON d.dept_id = e.dept_id\nGROUP BY d.dept_id, d.name\nHAVING AVG(e.salary) > (SELECT AVG(salary) FROM employees);' },
  { id: 'T17', level: 2, topics: ['window'], title: 'Salary rank in department', prompt: 'For every employee show department name, employee name, salary and their salary rank within the department (1 = highest; equal salaries share a rank, no gaps).', hint: 'DENSE_RANK() OVER (PARTITION BY ... ORDER BY salary DESC).', solution: 'SELECT d.name AS dept, e.name, e.salary,\n       DENSE_RANK() OVER (PARTITION BY e.dept_id ORDER BY e.salary DESC) AS salary_rank\nFROM employees e\nJOIN departments d ON d.dept_id = e.dept_id;' },
  { id: 'T18', level: 2, topics: ['window', 'analytics', 'dates'], title: 'Running revenue total', prompt: 'Monthly sales revenue (qty * unit_price) for 2026 with a running total. Columns: month, revenue, running_total (both rounded to 2 decimals).', hint: 'Aggregate by month in a CTE, then SUM(revenue) OVER (ORDER BY month).', solution: "WITH m AS (\n  SELECT strftime('%Y-%m', order_date) AS month, SUM(qty * unit_price) AS revenue\n  FROM sales WHERE order_date >= '2026-01-01'\n  GROUP BY month\n)\nSELECT month, ROUND(revenue, 2) AS revenue,\n       ROUND(SUM(revenue) OVER (ORDER BY month), 2) AS running_total\nFROM m;" },
  { id: 'T19', level: 3, topics: ['window', 'analytics', 'cte'], title: 'Top 2 products per region', prompt: 'For each region, the 2 products with the highest total revenue: region, product, revenue (rounded to 2 decimals).', hint: 'GROUP BY region, product, then ROW_NUMBER() OVER (PARTITION BY region ORDER BY revenue DESC) and keep rn <= 2.', solution: 'WITH r AS (\n  SELECT region, product, SUM(qty * unit_price) AS revenue,\n         ROW_NUMBER() OVER (PARTITION BY region ORDER BY SUM(qty * unit_price) DESC) AS rn\n  FROM sales\n  GROUP BY region, product\n)\nSELECT region, product, ROUND(revenue, 2) AS revenue\nFROM r WHERE rn <= 2;' },
  { id: 'T20', level: 2, topics: ['window', 'analytics', 'dates'], title: 'Month-over-month change', prompt: 'For every month in the sales data: month, revenue and the change versus the previous month (NULL for the first month), rounded to 2 decimals.', hint: 'LAG(revenue) OVER (ORDER BY month).', solution: "WITH m AS (\n  SELECT strftime('%Y-%m', order_date) AS month, SUM(qty * unit_price) AS revenue\n  FROM sales GROUP BY month\n)\nSELECT month, ROUND(revenue, 2) AS revenue,\n       ROUND(revenue - LAG(revenue) OVER (ORDER BY month), 2) AS change\nFROM m;" },
  { id: 'T21', level: 2, topics: ['window'], title: 'Salary vs department average', prompt: 'Each employee\'s name, salary and the difference between their salary and their department average (rounded to 2 decimals), without using GROUP BY.', hint: 'AVG(salary) OVER (PARTITION BY dept_id) keeps every row.', solution: 'SELECT name, salary,\n       ROUND(salary - AVG(salary) OVER (PARTITION BY dept_id), 2) AS diff_from_dept_avg\nFROM employees;' },
  { id: 'T22', level: 3, topics: ['cte'], title: 'Whole reporting line', prompt: 'List emp_id and name of everyone who reports to emp_id 2 (Head of Finance), directly or indirectly.', hint: 'WITH RECURSIVE: start with direct reports (manager_id = 2), then repeatedly join employees whose manager is already in the set.', solution: 'WITH RECURSIVE r(emp_id) AS (\n  SELECT emp_id FROM employees WHERE manager_id = 2\n  UNION ALL\n  SELECT e.emp_id FROM employees e JOIN r ON e.manager_id = r.emp_id\n)\nSELECT e.emp_id, e.name\nFROM employees e\nJOIN r ON r.emp_id = e.emp_id;' },
  { id: 'T23', level: 2, topics: ['window', 'subquery'], title: 'Second-highest salary', prompt: 'For each department, the second-highest distinct salary: department name and salary.', hint: 'DENSE_RANK() = 2, or MAX(salary) WHERE salary < MAX(salary) per department.', solution: 'WITH x AS (\n  SELECT dept_id, salary, DENSE_RANK() OVER (PARTITION BY dept_id ORDER BY salary DESC) AS dr\n  FROM employees\n)\nSELECT DISTINCT d.name, x.salary\nFROM x JOIN departments d ON d.dept_id = x.dept_id\nWHERE x.dr = 2;' },
  { id: 'T24', level: 2, topics: ['joins'], title: 'Earning more than the boss', prompt: 'Employees who earn more than their manager: employee name, salary, manager name, manager salary.', hint: 'Self-join: employees e JOIN employees m ON m.emp_id = e.manager_id.', solution: 'SELECT e.name, e.salary, m.name AS manager, m.salary AS manager_salary\nFROM employees e\nJOIN employees m ON m.emp_id = e.manager_id\nWHERE e.salary > m.salary;' },
  { id: 'T25', level: 2, topics: ['subquery', 'analytics'], title: 'Lost customers', prompt: 'Customers who ordered in 2025 but not at all in 2026.', hint: 'NOT IN / NOT EXISTS / EXCEPT all work.', solution: "SELECT DISTINCT customer FROM sales WHERE order_date LIKE '2025%'\nEXCEPT\nSELECT DISTINCT customer FROM sales WHERE order_date LIKE '2026%';" },
  { id: 'T26', level: 1, topics: ['finance', 'quality'], title: 'Unapproved high-value invoices', prompt: 'Invoices over £10,000 with no approver: invoice_id and amount.', hint: 'Use IS NULL. "= NULL" never matches anything.', solution: 'SELECT invoice_id, amount\nFROM invoices\nWHERE approved_by IS NULL AND amount > 10000;' },
  { id: 'T27', level: 2, topics: ['quality', 'aggregation', 'finance'], title: 'Duplicate vendors', prompt: 'Find vendor names that appear more than once once you ignore case and leading/trailing spaces. Show the cleaned name and number of records.', hint: 'GROUP BY UPPER(TRIM(name)).', solution: 'SELECT UPPER(TRIM(name)) AS vendor, COUNT(*) AS records\nFROM vendors\nGROUP BY UPPER(TRIM(name))\nHAVING COUNT(*) > 1;' },
  { id: 'T28', level: 1, topics: ['access', 'dates', 'quality'], title: 'Expired but still active', prompt: 'Today is 2026-12-05. List username and valid_to for ACTIVE users whose validity date has already passed.', hint: "valid_to < '2026-12-05'.", solution: "SELECT username, valid_to\nFROM users\nWHERE status = 'ACTIVE' AND valid_to < '2026-12-05';" },
  { id: 'T29', level: 2, topics: ['analytics', 'aggregation', 'dates'], title: 'Quarterly pivot', prompt: 'Revenue per region for 2026 pivoted into quarters: region, q1, q2, q3, q4 (rounded to 2 decimals).', hint: "SUM(CASE WHEN month BETWEEN '01' AND '03' THEN qty*unit_price ELSE 0 END) AS q1, ...", solution: "SELECT region,\n  ROUND(SUM(CASE WHEN strftime('%m', order_date) BETWEEN '01' AND '03' THEN qty * unit_price ELSE 0 END), 2) AS q1,\n  ROUND(SUM(CASE WHEN strftime('%m', order_date) BETWEEN '04' AND '06' THEN qty * unit_price ELSE 0 END), 2) AS q2,\n  ROUND(SUM(CASE WHEN strftime('%m', order_date) BETWEEN '07' AND '09' THEN qty * unit_price ELSE 0 END), 2) AS q3,\n  ROUND(SUM(CASE WHEN strftime('%m', order_date) BETWEEN '10' AND '12' THEN qty * unit_price ELSE 0 END), 2) AS q4\nFROM sales\nWHERE order_date LIKE '2026%'\nGROUP BY region;" },
  { id: 'T30', level: 2, topics: ['analytics', 'subquery'], title: 'Customer share of revenue', prompt: 'Top 10 customers by share of total revenue: customer and percentage of all revenue (rounded to 2 decimals).', hint: 'Divide each customer\'s SUM by a scalar subquery of the grand total. Multiply by 100.0 to avoid integer division.', solution: 'SELECT customer,\n       ROUND(100.0 * SUM(qty * unit_price) / (SELECT SUM(qty * unit_price) FROM sales), 2) AS pct\nFROM sales\nGROUP BY customer\nORDER BY pct DESC\nLIMIT 10;' },
  { id: 'T31', level: 2, topics: ['performance', 'dml'], title: 'Create a composite index', prompt: 'Queries filter invoices by vendor and date. Create an index named idx_inv_vendor_date on invoices(vendor_id, invoice_date).', hint: 'CREATE INDEX name ON table(col1, col2); column order matters.', solution: 'CREATE INDEX idx_inv_vendor_date ON invoices(vendor_id, invoice_date);', check: "SELECT name FROM pragma_index_info('idx_inv_vendor_date') ORDER BY seqno", ordered: true },
  { id: 'T32', level: 2, topics: ['dml', 'access'], title: 'Lock leavers', prompt: "Remediate the access-review finding: set status = 'LOCKED' for every user whose employee has a termination_date.", hint: 'UPDATE users SET ... WHERE emp_id IN (subquery).', solution: "UPDATE users\nSET status = 'LOCKED'\nWHERE emp_id IN (SELECT emp_id FROM employees WHERE termination_date IS NOT NULL);", check: 'SELECT user_id, username, status FROM users ORDER BY user_id' },
  { id: 'T33', level: 2, topics: ['dml', 'access', 'joins'], title: 'Create a reporting view', prompt: 'Create a view v_user_tcodes(username, tcode) listing each user and each distinct transaction they can run.', hint: 'CREATE VIEW v_user_tcodes AS SELECT DISTINCT ...', solution: 'CREATE VIEW v_user_tcodes AS\nSELECT DISTINCT u.username, rt.tcode\nFROM users u\nJOIN user_roles ur ON ur.user_id = u.user_id\nJOIN role_tcodes rt ON rt.role_id = ur.role_id;', check: 'SELECT username, tcode FROM v_user_tcodes' },
  { id: 'T34', level: 3, topics: ['window', 'quality'], title: 'Keep the latest record only', prompt: 'Deduplicate: for each vendor_id keep only its most recent invoice (latest invoice_date; if tied, highest invoice_id). Show vendor_id, invoice_id, invoice_date.', hint: 'ROW_NUMBER() OVER (PARTITION BY vendor_id ORDER BY invoice_date DESC, invoice_id DESC) = 1.', solution: 'WITH ranked AS (\n  SELECT vendor_id, invoice_id, invoice_date,\n         ROW_NUMBER() OVER (PARTITION BY vendor_id ORDER BY invoice_date DESC, invoice_id DESC) AS rn\n  FROM invoices\n)\nSELECT vendor_id, invoice_id, invoice_date FROM ranked WHERE rn = 1;' },
  { id: 'T35', level: 3, topics: ['finance', 'analytics', 'window'], title: 'Unusual journal amounts', prompt: 'Flag MANUAL journal entries whose amount is a round multiple of 5,000 and at least 3 times the average manual amount for the same account. Show entry_id, account, amount.', hint: 'AVG(amount) OVER (PARTITION BY account) in a CTE over manual entries, then filter with amount % 5000 = 0.', solution: "WITH m AS (\n  SELECT entry_id, account, amount, AVG(amount) OVER (PARTITION BY account) AS avg_amt\n  FROM gl_entries WHERE entry_type = 'MANUAL'\n)\nSELECT entry_id, account, amount\nFROM m\nWHERE amount % 5000 = 0 AND ABS(amount) >= 3 * ABS(avg_amt);" },
];

// ---------------- Talk-through questions (model answers) ----------------
export const CONCEPTS = [
  { topics: ['joins', 'basics'], q: 'Explain INNER, LEFT, RIGHT and FULL OUTER joins. When would you use a LEFT JOIN with WHERE … IS NULL?', a: 'INNER keeps only matching rows. LEFT keeps every row from the left table, with NULLs where there is no match (RIGHT is the mirror image). FULL keeps unmatched rows from both sides. LEFT JOIN … WHERE right.key IS NULL is an "anti-join": it finds rows with no match, for example users with no employee record or roles assigned to nobody.' },
  { topics: ['aggregation', 'basics'], q: 'What is the difference between WHERE and HAVING?', a: 'WHERE filters rows before grouping and can’t use aggregates. HAVING filters groups after GROUP BY and can, e.g. HAVING COUNT(*) > 1. Filter in WHERE whenever you can: it reduces the rows that get aggregated.' },
  { topics: ['window'], q: 'How are window functions different from GROUP BY?', a: 'GROUP BY collapses rows into one per group. A window function (OVER (PARTITION BY … ORDER BY …)) calculates across related rows but keeps every row, so you can show a salary next to the department average, a running total, or a rank.' },
  { topics: ['window'], q: 'ROW_NUMBER vs RANK vs DENSE_RANK?', a: 'For values 100, 100, 90: ROW_NUMBER gives 1, 2, 3 (always unique, so it’s used for de-duplication). RANK gives 1, 1, 3 (ties share a rank, then a gap). DENSE_RANK gives 1, 1, 2 (no gaps, so it’s used for "Nth highest").' },
  { topics: ['cte', 'subquery'], q: 'CTE vs subquery vs temporary table: when do you use each?', a: 'A CTE (WITH) names a step so complex logic reads top-down, and it can be recursive (hierarchies). A subquery is fine for a single scalar or IN list. A temp table persists for the session and can be indexed, which helps when an intermediate result is reused many times or is large.' },
  { topics: ['cte'], q: 'How does a recursive CTE work? Give a use case.', a: 'It has an anchor query (the starting rows) UNION ALL a recursive part that joins back to the CTE, repeating until no new rows appear. Use cases: org charts, bill of materials, role hierarchies (composite roles containing single roles in SAP).' },
  { topics: ['performance'], q: 'How would you speed up a slow query?', a: 'Read the execution plan (EXPLAIN / EXPLAIN QUERY PLAN), look for full scans on big tables, add or adjust indexes on join and filter columns, avoid functions on indexed columns in WHERE (they stop the index being used), select only the needed columns, filter early, replace correlated subqueries with joins or window functions, and check statistics are up to date. On very large tables, consider partitioning.' },
  { topics: ['performance'], q: 'What is an index? Clustered vs non-clustered? What are the downsides?', a: 'An index is a sorted structure (usually a B-tree) that lets the database find rows without scanning the table. A clustered index defines the physical order of the table, so there is only one per table. Non-clustered indexes are separate structures pointing to rows. Downsides: extra storage, and slower INSERT/UPDATE/DELETE because every index must be maintained. Composite index column order matters (leftmost prefix rule).' },
  { topics: ['basics', 'quality'], q: 'How does NULL behave in SQL?', a: 'NULL means unknown. Comparisons with NULL give UNKNOWN, so "= NULL" never matches: use IS NULL / IS NOT NULL. COUNT(col) skips NULLs but COUNT(*) doesn’t. NOT IN with a NULL in the list returns nothing, so prefer NOT EXISTS. Use COALESCE to substitute defaults.' },
  { topics: ['basics'], q: 'UNION vs UNION ALL?', a: 'UNION removes duplicates, which needs a sort or hash and so is slower. UNION ALL keeps every row. Use UNION ALL unless you actually need de-duplication.' },
  { topics: ['dml', 'performance'], q: 'What are ACID and transaction isolation levels?', a: 'ACID: Atomic (all or nothing), Consistent (rules hold), Isolated (concurrent transactions don’t interfere), Durable (committed data survives failure). Isolation levels, weakest to strongest: Read Uncommitted (dirty reads), Read Committed (the default in many databases), Repeatable Read, Serializable. Stronger isolation means fewer anomalies but more locking or contention.' },
  { topics: ['dml', 'analytics'], q: 'Normalisation vs denormalisation?', a: 'Normalisation (1NF–3NF) removes redundancy so each fact is stored once, which suits transactional (OLTP) systems like SAP ECC/S4. Denormalisation (star schemas, wide tables) duplicates data on purpose for fast reads in reporting and BI.' },
  { topics: ['analytics'], q: 'Explain a star schema. How does it relate to Power BI?', a: 'A central fact table (events/measures, e.g. sales lines) joins to dimension tables (date, customer, product) through keys. Power BI works best with a star schema: one-to-many relationships from dimensions to facts, a proper date table, and measures written in DAX on top. Avoid many-to-many relationships and bidirectional filters where you can.' },
  { topics: ['analytics'], q: 'SQL vs DAX: where should a calculation live?', a: 'Push row-level shaping, joins and heavy aggregation into SQL or Power Query, close to the source, so the model is smaller and refreshes faster. Keep context-dependent calculations (time intelligence, ratios that must react to slicers) as DAX measures. Mention query folding: Power Query steps that translate back to SQL run on the database.' },
  { topics: ['dml'], q: 'What is a slowly changing dimension (SCD Type 2)?', a: 'It keeps history by adding a new row whenever an attribute changes, with valid_from/valid_to dates and an is_current flag, instead of overwriting. Example: a user’s department or role assignments over time, which auditors need for point-in-time access reviews.' },
  { topics: ['dml'], q: 'How would you design an incremental (delta) load?', a: 'Track a watermark (last modified timestamp or change number), extract only rows changed since then, MERGE/UPSERT into the target, handle deletes (soft-delete flags or change logs), log row counts, and reconcile source vs target totals after each run.' },
  { topics: ['quality'], q: 'How do you find and remove duplicates?', a: 'Find them with GROUP BY the business key HAVING COUNT(*) > 1. Remove them with ROW_NUMBER() OVER (PARTITION BY business key ORDER BY latest first) and keep rn = 1, or delete where rn > 1. Normalise first (TRIM/UPPER) because "Acme Ltd" and "ACME LTD " are the same vendor.' },
  { topics: ['quality', 'finance'], q: 'How would you reconcile two systems’ data with SQL?', a: 'Aggregate both sides to the same grain (e.g. account + period), FULL OUTER JOIN on the key, and flag rows missing on either side or with a difference above a tolerance. Also report record counts and control totals so the reconciliation itself is evidenced.' },
  { topics: ['access', 'sap'], q: 'Which SAP tables would you use for a user access review or SoD analysis?', a: 'USR02 (logon data, lock status, last logon, validity), USR21/ADRP (user → person), AGR_USERS (user → role assignments with dates), AGR_1251 (role authorisation objects/values), AGR_TCODES (role → transactions), UST04/UST12 (user profiles/authorisations), and USOBT/USOBX (tcode → authorisation object checks). SoD logic joins user → roles → tcodes/auth values against a rule set (in GRC Access Control: the rule set and function definitions).' },
  { topics: ['access'], q: 'Walk me through how you’d detect SoD conflicts with SQL.', a: 'Build each user’s effective access (distinct user + tcode, ideally also authorisation object values, because a tcode alone can over-report), expanding composite roles. Join it twice to the rule table (function A and function B) on the same user. Then rank by severity, exclude mitigated users (mitigation controls table), and trend counts over time. Validate against GRC Access Control results.' },
  { topics: ['finance', 'sap'], q: 'Which SAP finance tables do you know?', a: 'BKPF (accounting document header) and BSEG (line items), or ACDOCA (Universal Journal in S/4HANA), LFA1/LFB1/LFBK (vendor general/company/bank data), KNA1 (customers), EKKO/EKPO (purchase orders), RBKP/RSEG (invoice verification), and CDHDR/CDPOS (change documents, e.g. vendor bank changes).' },
  { topics: ['finance'], q: 'Give examples of SQL-based control tests for finance (SOX/ITGC).', a: 'Self-approved invoices (posted_by = approved_by), duplicate invoices (same vendor/amount/date), vendor bank changes followed by payment, journals posted on weekends or by unusual users, round-amount manual journals, postings in closed periods, leavers with active access, and dormant or generic accounts. Each test needs a defined population, logic, exceptions and follow-up evidence.' },
  { topics: ['python'], q: 'How do you use SQL from Python safely?', a: 'Use a driver or SQLAlchemy with parameterised queries (placeholders, never string concatenation) to prevent SQL injection. pandas.read_sql pulls results into a DataFrame for analysis or modelling. Push filtering and aggregation to the database and only bring back what you need. Close connections and use context managers.' },
  { topics: ['python', 'analytics'], q: 'How would you prepare data in SQL for a predictive model in Python?', a: 'Build one row per entity at the prediction date (e.g. per customer per month), create features with window functions (rolling 3-month spend, days since last order, counts), avoid leakage (only use data available before the target period), join the label, then load it with pandas and split train/test by time.' },
  { topics: ['sap'], q: 'How would you get data out of SAP for analysis?', a: 'Options: CDS views and OData services (S/4HANA), SAP HANA SQL views, BW/Datasphere extractors, SAP Analytics Cloud, or standard reports and table extracts (SE16N/SQVI) for one-off audits. Mention authorisations, data volumes (use selection criteria), and keeping extracts reconciled to SAP totals.' },
  { topics: ['basics'], q: 'What is the logical order in which a SELECT statement is processed?', a: 'FROM/JOIN → WHERE → GROUP BY → HAVING → SELECT (incl. window functions) → DISTINCT → ORDER BY → LIMIT/TOP. That’s why a column alias from SELECT can’t be used in WHERE, but can be used in ORDER BY.' },
  { topics: ['behavioural'], q: 'Tell me about a complex SQL query or analysis you built and its impact.', a: 'Use STAR: the Situation and Task (e.g. a quarterly user access review that took days), the Action (the SQL you wrote: joins across users/roles/tcodes, a CTE for effective access, SoD rule matching, automation), and the Result with numbers (time saved, conflicts found and remediated, audit findings closed).' },
];

export const TOPIC_LABELS = { basics: 'SQL basics', joins: 'Joins', aggregation: 'Aggregation & HAVING', window: 'Window functions', cte: 'CTEs & recursion', subquery: 'Subqueries', quality: 'Data quality', dates: 'Dates & time', access: 'Access control & SoD', finance: 'Finance controls / audit', analytics: 'Analytics / BI', dml: 'DDL, DML & data engineering', performance: 'Performance & indexing', sap: 'SAP data', python: 'Python + SQL', behavioural: 'Behavioural' };

// Job description keywords → topics (weights)
export const JD_KEYWORDS = [
  [/\bsql\b|quer(y|ies)|relational/i, { basics: 2, joins: 2, aggregation: 1 }],
  [/join|relational database|data model/i, { joins: 2 }],
  [/report(ing|s)?\b|kpi|metric|aggregat/i, { aggregation: 2, analytics: 1 }],
  [/window function|analytic(al)? function|advanced sql|complex (sql|quer)/i, { window: 3, cte: 2 }],
  [/\bcte\b|recursive|hierarch/i, { cte: 3 }],
  [/data quality|validation|cleans|accuracy|duplicate|reconcil|integrity/i, { quality: 3 }],
  [/trend|time.?series|forecast|month|year.?on.?year|yoy/i, { dates: 2, window: 1 }],
  [/access|authori[sz]ation|\bsod\b|segregation|\bgrc\b|\biam\b|identity|user review|role design|provisioning/i, { access: 3 }],
  [/finance|financial|\bsox\b|controls?\b|audit|invoice|ledger|accounts payable|\bp2p\b|procure|reconcil|\bitgc\b/i, { finance: 3 }],
  [/power ?bi|dashboard|tableau|qlik|\bbi\b|insight|visuali[sz]|\bdax\b|analytics/i, { analytics: 3 }],
  [/performance|tuning|optimi[sz]|index|large (data|volume)|big data|partition/i, { performance: 3 }],
  [/\betl\b|\belt\b|pipeline|warehouse|stored procedure|data engineer|ingest|load|dbt|merge|upsert/i, { dml: 3 }],
  [/\bsap\b|s\/?4 ?hana|\bhana\b|abap|\bbw\b|datasphere/i, { sap: 3 }],
  [/data scien|data analy|analyst|\bdata\b|generative ai|\bai\b|\bllm|cloud|aws|azure|gcp|databricks/i, { basics: 1, joins: 1, aggregation: 1, window: 1 }],
  [/python|pandas|jupyter|notebook|scikit|machine learning|\bml\b|predictive/i, { python: 3 }],
];
export const DIALECTS = [
  [/t-?sql|sql server|ssms|azure sql|synapse/i, 'T-SQL (SQL Server)', 'TOP 10 instead of LIMIT 10 · ISNULL()/COALESCE() · DATEADD/DATEDIFF/EOMONTH · FORMAT(date,\'yyyy-MM\') · string concat with + or CONCAT() · CROSS APPLY · MERGE statement · temp tables #tmp'],
  [/oracle|pl\/sql/i, 'Oracle / PL-SQL', 'FETCH FIRST 10 ROWS ONLY (or ROWNUM) · NVL() · TO_CHAR(date,\'YYYY-MM\') · ADD_MONTHS · || for concatenation · CONNECT BY for hierarchies · DUAL table · PL/SQL blocks, cursors, packages'],
  [/snowflake/i, 'Snowflake', 'QUALIFY to filter window functions (QUALIFY ROW_NUMBER() OVER (...) = 1) · DATE_TRUNC · IFF() · FLATTEN for JSON/VARIANT · time travel (AT/BEFORE) · warehouses & clustering keys'],
  [/bigquery/i, 'BigQuery', 'Backtick `project.dataset.table` names · QUALIFY · DATE_TRUNC · SAFE_DIVIDE · ARRAY/STRUCT and UNNEST · partitioned & clustered tables'],
  [/postgres/i, 'PostgreSQL', 'LIMIT/OFFSET · DATE_TRUNC · :: casts · ILIKE · DISTINCT ON · generate_series · JSONB operators'],
  [/mysql/i, 'MySQL', 'LIMIT · IFNULL · DATE_FORMAT(date,\'%Y-%m\') · GROUP_CONCAT · window functions from 8.0 · ON DUPLICATE KEY UPDATE'],
  [/\bhana\b|s\/?4/i, 'SAP HANA SQL', 'LIMIT or TOP · IFNULL/COALESCE · ADD_DAYS / DAYS_BETWEEN · calculation views and CDS views · column store: avoid SELECT *'],
];
