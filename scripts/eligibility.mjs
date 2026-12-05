// Role-level Skilled Worker eligibility.
// Answers: "is THIS ROLE, at THIS SALARY, sponsorable?" — not "is the employer a sponsor?".
//
// Source: GOV.UK Immigration Rules, Appendix Skilled Occupations (updated 30 Nov 2026), Table 1.
// General threshold £41,700 (since 22 July 2025). New entrants: 70% of going rate, floor £33,400.
// Minimum skill level RQF 6 for new applicants since 22 July 2025: RQF 3-5 occupations
// (e.g. 3544 Data analysts) can't be sponsored for new applicants unless on the
// Temporary Shortage List or the person already held Skilled Worker permission before that date.

export const RULES = {
  updated: '2026-11-30',
  source: 'https://www.gov.uk/guidance/immigration-rules/immigration-rules-appendix-skilled-occupations',
  generalThreshold: 41700,
  newEntrantFloor: 33400,
  newEntrantFactor: 0.7,
  hourlyFloor: 17.13,
};

// Eligible (Table 1, RQF 6+) occupations relevant to these searches.
export const SOC = {
  '1131': { title: 'Financial managers and directors', rate: 75100, eligible: true },
  '1136': { title: 'Human resource managers and directors', rate: 52900, eligible: true },
  '1137': { title: 'Information technology directors', rate: 86000, eligible: true },
  '2131': { title: 'IT project managers', rate: 58200, eligible: true },
  '2132': { title: 'IT managers', rate: 55000, eligible: true },
  '2133': { title: 'IT business analysts, architects and systems designers', rate: 54900, eligible: true },
  '2134': { title: 'Programmers and software development professionals', rate: 54700, eligible: true },
  '2135': { title: 'Cyber security professionals', rate: 48500, eligible: true },
  '2136': { title: 'IT quality and testing professionals', rate: 41200, eligible: true },
  '2137': { title: 'IT network professionals', rate: 45600, eligible: true },
  '2139': { title: 'IT professionals not elsewhere classified (incl. IT consultants)', rate: 52300, eligible: true },
  '2141': { title: 'Web design professionals', rate: 43800, eligible: true },
  '3534': { title: 'Financial accounts managers', rate: 44700, eligible: true },
  '2421': { title: 'Chartered and certified accountants', rate: 49200, eligible: true },
  '2422': { title: 'Finance and investment analysts and advisers', rate: 45800, eligible: true },
  '2431': { title: 'Management consultants and business analysts', rate: 50200, eligible: true },
  '2433': { title: 'Actuaries, economists and statisticians (incl. statistical data scientists)', rate: 55100, eligible: true },
  '2434': { title: 'Business and related research professionals', rate: 38800, eligible: true },
  '2439': { title: 'Business, research and administrative professionals n.e.c.', rate: 56600, eligible: true },
  // RQF 3-5: NOT eligible for new Skilled Worker applicants since 22 July 2025
  '3131': { title: 'IT operations technicians', eligible: false },
  '3132': { title: 'IT user support technicians', eligible: false },
  '3133': { title: 'Database administrators and web content technicians', eligible: false },
  '3544': { title: 'Data analysts', eligible: false },
  '4122': { title: 'Book-keepers, payroll managers and wages clerks', eligible: false },
};

// Ordered rules: first match on the job TITLE wins. `alt` = other code an employer might reasonably use.
const T = (re) => new RegExp(re, 'i');
const TITLE_RULES = [
  { re: T('\\b(cio|cto|ciso|chief (information|technology|data|digital|security)|(head|director) of (it|technology|data|engineering|security|information|digital|sap|erp|cyber))\\b'), soc: '1137', alt: '2132', why: 'IT/technology director-level title' },
  { re: T('financial controller|finance director|\\bcfo\\b|head of finance'), soc: '1131', why: 'Senior finance management title' },
  { re: T('service desk|help ?desk|desktop support|it support|technician|1st line|2nd line|first line|second line|support engineer'), soc: '3132', alt: '2139', why: 'IT support/technician title (RQF 3–5)' },
  { re: T('\\b(sap )?(grc|governance,? risk)|sap.*(process control|access control|controls)'), soc: '2139', alt: '2135', why: 'SAP GRC consultant work is usually coded as IT consultant (2139); some employers use Cyber security governance (2135)' },
  { re: T('sap.*(security|authori[sz]ation)|(security|authori[sz]ation).*sap'), soc: '2139', alt: '2135', why: 'SAP security/authorisation consultant: IT consultant (2139) or Cyber security governance (2135)' },
  { re: T('identity|\\biam\\b|\\bpam\\b|privileged access|access management|sailpoint|okta|cyberark|saviynt|forgerock'), soc: '2135', alt: '2139', why: 'Identity & access management is listed under Cyber security professionals' },
  { re: T('cyber|information security|infosec|security (engineer|analyst|architect|consultant|specialist|manager)|soc analyst'), soc: '2135', alt: '2139', why: 'Cyber/information security title' },
  { re: T('(access|user|account) (provisioning|administrator|admin)|access (control )?analyst|joiner|leaver'), soc: '2135', alt: '3131', why: 'Access administration: graduate-level governance work fits 2135; purely operational provisioning may be coded RQF 3–5' },
  { re: T('treasury|product control|financial control|finance control'), soc: '2422', alt: '2431', why: 'Finance/product control analysts fit Finance and investment analysts (2422)' },
  { re: T('finance business partner|fp&a|financial planning|anaplan|planning analyst|commercial finance'), soc: '2422', alt: '2421', why: 'Finance business partnering / FP&A fits Finance and investment analysts (2422)' },
  { re: T('payroll|accounts payable|accounts receivable|purchase ledger|sales ledger|bookkeep|credit control'), soc: '4122', alt: '3534', why: 'Payroll / ledger / credit control roles are coded RQF 3–5 (4122) unless they are genuinely management-level (3534)' },
  { re: T('(accounting|accounts|finance) manager|revenue accounting'), soc: '3534', alt: '2421', why: 'Accounting/finance managers: Financial accounts managers (3534) or Chartered accountants (2421)' },
  { re: T('(it|technology|sox|internal|controls?) audit|auditor'), soc: '2421', alt: '2439', why: 'Audit roles: accountants/auditors (2421) or business professionals n.e.c. (2439)' },
  { re: T('(risk|controls?|compliance|sox|itgc).*(analyst|consultant|manager|specialist|lead|tester)|(analyst|consultant|manager).*(risk|controls?|compliance)'), soc: '2431', alt: '2439', why: 'Risk & controls roles are often coded as consultants/business analysts (2431) or business professionals n.e.c. (2439)' },
  { re: T('(project|programme|program|delivery) (manager|lead)|scrum master|pmo'), soc: '2131', alt: '2132', why: 'IT project/programme management title' },
  { re: T('\\b(test|qa|quality assurance)\\b.*(engineer|analyst|lead|manager)|tester'), soc: '2136', why: 'Testing/QA title' },
  { re: T('architect'), soc: '2133', why: 'Architect title (IT solution/data/enterprise architect)' },
  { re: T('data engineer|analytics engineer|etl|data platform'), soc: '2133', alt: '2134', why: 'Data engineers are listed under 2133' },
  { re: T('data scientist|statistician|actuar|quant(itative)? (analyst|researcher)|econometric|predictive model|forecasting (analyst|scientist)|decision scientist'), soc: '2433', alt: '2134', why: 'Statistical data scientists are listed under 2433' },
  { re: T('(machine learning|\\bml\\b|\\bai\\b|llm|genai|nlp|computer vision) (engineer|developer|specialist|scientist)|mlops'), soc: '2134', alt: '2433', why: 'AI/ML engineering is software development (2134)' },
  { re: T('(power ?bi|\\bbi\\b|business intelligence|tableau|qlik) (developer|engineer|architect|consultant)'), soc: '2134', alt: '3544', why: 'BI developers build software/data models (2134). If duties are mainly reporting, an employer may code it as Data analyst (3544, not eligible)' },
  { re: T('developer|programmer|software engineer|abap|full ?stack|back ?end|front ?end|python engineer|\\bsre\\b'), soc: '2134', why: 'Software development title' },
  { re: T('predictive|analytics (lead|manager|consultant|scientist)|head of analytics'), soc: '2433', alt: '2133', why: 'Predictive/advanced analytics leadership fits statisticians/data scientists (2433)' },
  { re: T('(data|bi|business intelligence|reporting|\\bmi\\b|insight|power ?bi|analytics|product|data quality|automation) analyst|data analysis|reporting (expert|specialist)|dashboard (designer|developer)|power ?bi (specialist|expert|lead)'), soc: '3544', alt: '2433', why: 'Data analyst roles are coded 3544 (RQF 3–5: not eligible for new applicants). Only if duties are graduate-level statistics/data science might an employer use 2433' },
  { re: T('(it|systems?|sap|erp|technical|functional|crm|solution|digital) (business )?analyst|business systems'), soc: '2133', why: 'IT/systems business analyst (2133)' },
  { re: T('business analyst|management consultant|strategy consultant|transformation'), soc: '2431', alt: '2133', why: 'Business analyst (non-IT) / management consultant' },
  { re: T('(data|ai|automation|analytics|digital) (lead|manager)|head of (ai|automation)'), soc: '2133', alt: '2132', why: 'Data/AI leadership roles are usually coded as IT architects/designers (2133) or IT managers (2132)' },
  { re: T('devops|cloud|platform engineer|infrastructure engineer|sap basis|basis (consultant|administrator)'), soc: '2139', alt: '2137', why: 'DevOps/cloud/infrastructure is listed under 2139' },
  { re: T('network'), soc: '2137', why: 'Network professional' },
  { re: T('(it|technology|sap|erp|systems|engineering|data) manager|manager.*(sap|erp|systems)'), soc: '2132', alt: '2131', why: 'IT manager title' },
  { re: T('database administrator|\\bdba\\b'), soc: '3133', alt: '2139', why: 'Database administrators are coded 3133 (RQF 3–5)' },
  { re: T('administrator|\\badmin\\b'), soc: '3131', alt: '2139', why: 'Administrator titles are often coded RQF 3–5 (IT operations technicians)' },
  { re: T('accountant|\\bacca\\b|\\baca\\b|\\bcima\\b'), soc: '2421', why: 'Accountant title' },
  { re: T('financial analyst|finance analyst|fp&a|investment analyst'), soc: '2422', why: 'Finance analyst title' },
  { re: T('\\bsap\\b|s/?4 ?hana|\\berp\\b|oracle|workday|servicenow|salesforce|dynamics|consultant|specialist'), soc: '2139', alt: '2133', why: 'SAP/ERP/IT consultant title (IT consultants are listed under 2139)' },
  { re: T('engineer'), soc: '2139', alt: '2134', why: 'General IT engineering title' },
];

const DESC_RULES = [
  { re: T('sap grc|access control|process control|segregation of duties'), soc: '2139', alt: '2135', why: 'Duties describe SAP GRC/security consulting' },
  { re: T('identity and access|identity & access|sailpoint|cyberark|okta'), soc: '2135', alt: '2139', why: 'Duties describe identity & access management' },
  { re: T('python|machine learning|software'), soc: '2134', alt: '2433', why: 'Duties describe programming/ML' },
];

// Clearly non-technical titles: don't guess an IT code from words in the description
const NON_TECH = T('account (manager|executive|director)|\\bsales\\b|business development|marketing|recruit(er|ment)|talent acquisition|customer success|partnerships?|\\bpr\\b|communications|office manager|executive assistant|legal counsel|paralegal');

export function classifySoc(title, text) {
  for (const r of TITLE_RULES) if (r.re.test(title)) return { ...pick(r), confidence: r.alt ? 'medium' : 'high', basis: 'title' };
  if (NON_TECH.test(title)) return null;
  for (const r of DESC_RULES) if (r.re.test(text)) return { ...pick(r), confidence: 'low', basis: 'description' };
  return null;
}
const pick = (r) => ({ soc: r.soc, alt: r.alt || null, why: r.why });

// ---------- Salary ----------
const num = (s) => {
  if (!s) return null;
  let v = parseFloat(String(s).replace(/[,£\s]/g, ''));
  if (/k$/i.test(String(s).trim())) v *= 1000;
  return isFinite(v) ? v : null;
};

export function parseSalaryFromText(text) {
  const t = text.replace(/ /g, ' ');
  // day rates
  const day = t.match(/£\s?(\d{3,4})(?:\s?[-–to]+\s?£?\s?(\d{3,4}))?\s?(?:p\/?d\b|per day|a day|\/day|daily)/i);
  if (day) return { min: num(day[1]), max: num(day[2] || day[1]), period: 'day' };
  const hr = t.match(/£\s?(\d{1,3}(?:\.\d{1,2})?)(?:\s?[-–to]+\s?£?\s?(\d{1,3}(?:\.\d{1,2})?))?\s?(?:per hour|p\/?h\b|an hour|\/hour|\/hr)/i);
  if (hr) return { min: num(hr[1]) * 1950, max: num(hr[2] || hr[1]) * 1950, period: 'hour' };
  const yr = t.match(/£\s?(\d{2,3}(?:,\d{3}|k|K)|\d{5,6})(?:\s?(?:-|–|to)\s?£?\s?(\d{2,3}(?:,\d{3}|k|K)|\d{5,6}))?/);
  if (yr) {
    const min = num(yr[1]), max = num(yr[2] || yr[1]);
    if (min >= 15000 && min <= 400000) return { min, max: Math.max(min, max), period: 'year' };
  }
  return null;
}

// ---------- Ad signals ----------
const POS = /visa sponsorship (is |can be |will be )?(available|offered|provided|considered|supported)|sponsorship (is |can be |will be )?(available|offered|provided|considered)|(we|can|will|able to|happy to|open to) (offer |provide |consider )?(visa )?sponsor(ing|ship)?\b|skilled worker (visa )?sponsorship|certificate of sponsorship|sponsorship opportunit|offer(s|ing)? (visa )?sponsorship/i;
const NEG = /(no|not|unable to|cannot|can['’]?t|do not|don['’]?t|won['’]?t|will not|are not able to|is not able to)\s+(currently\s+)?(offer|provide|support|consider)?\s*(any\s+)?(visa\s+)?sponsor|sponsorship (is )?(not|unavailable)|without (the need for |requiring |any )?(visa |any |employer |company )?sponsorship|sponsorship (is )?(not available|unavailable|not offered)|not (in a position|able) to (offer|provide) (visa )?sponsorship|(applicants|candidates) (must|will need to) (have|hold|possess)[^.]{0,60}(right|authori[sz]ation) to work|no visa sponsorship|must (already )?have (the |a |full |existing |valid |unrestricted )*right to work|only (consider )?(applicants|candidates) (who|with)[^.]{0,40}right to work|not (be )?able to sponsor/i;
const CLEARANCE = /\b(sc|dv|security|nppv|bpss\s*&\s*sc)\s*(cleared|clearance|clear)\b|eligible (for|to obtain) (sc|security) clearance|british (citizen|national)s? only/i;
const CONTRACT = /\b(inside|outside) ir35\b|day rate|umbrella company|per day\b|\bp\/d\b/i;

export function adSignals(text) {
  const neg = NEG.test(text);
  return {
    adOffers: !neg && POS.test(text),
    adRefuses: neg,
    clearance: CLEARANCE.test(text),
  };
}

// ---------- Verdict ----------
const gbp = (n) => '£' + Math.round(n).toLocaleString('en-GB');

function salaryVerdict(code, salary, profile) {
  const s = SOC[code];
  const need = profile === 'newEntrant'
    ? Math.max(RULES.newEntrantFloor, Math.round(s.rate * RULES.newEntrantFactor / 100) * 100)
    : Math.max(RULES.generalThreshold, s.rate);
  const ruleTxt = profile === 'newEntrant'
    ? `new-entrant rate: 70% of ${gbp(s.rate)} going rate, at least ${gbp(RULES.newEntrantFloor)}`
    : `the higher of ${gbp(RULES.generalThreshold)} and the ${gbp(s.rate)} going rate`;
  if (!salary || salary.min == null) {
    return { status: 'salary-unknown', need, text: `Occupation is eligible. The salary must be at least ${gbp(need)} (${ruleTxt}). The ad doesn't state a salary, so ask the employer.` };
  }
  const est = salary.estimated ? ' (salary is an estimate by the job board)' : '';
  if (salary.min >= need) return { status: 'eligible', need, text: `Eligible: advertised ${gbp(salary.min)}${salary.max > salary.min ? '–' + gbp(salary.max) : ''} meets ${gbp(need)} (${ruleTxt})${est}.` };
  if (salary.max >= need) return { status: 'borderline', need, text: `Eligible only if they offer at least ${gbp(need)} (${ruleTxt}). The advertised ${gbp(salary.min)}–${gbp(salary.max)} range spans that figure${est}.` };
  return { status: 'salary-short', need, text: `Salary too low: advertised up to ${gbp(salary.max)}, but sponsorship needs ${gbp(need)} (${ruleTxt})${est}.` };
}

export function assess({ title, text, salary, contractType }) {
  const sig = adSignals(text);
  const isContract = salary?.period === 'day' || CONTRACT.test(title + ' ' + text.slice(0, 3000));
  const fixedTerm = !isContract && (contractType === 'contract' || contractType === 'temporary' || /fixed[- ]term|\bftc\b|\b\d{1,2}[- ]month contract/i.test(title + ' ' + text.slice(0, 2000)));
  const cls = classifySoc(title, text);
  const out = { ...sig, contract: isContract, fixedTerm, soc: null, socTitle: null, alt: null, why: null, confidence: null, standard: null, newEntrant: null };

  if (!cls) {
    const v = { status: 'unknown-occupation', text: (NON_TECH.test(title) ? 'This looks like a sales/marketing/business role rather than one of your target occupations. ' : '') + 'Couldn\'t match this title to an occupation code. Ask the employer which SOC 2020 code they would put on the Certificate of Sponsorship, then check it against Table 1.' };
    out.standard = v; out.newEntrant = v;
    return out;
  }
  const s = SOC[cls.soc];
  Object.assign(out, { soc: cls.soc, socTitle: s.title, alt: cls.alt, altTitle: cls.alt ? SOC[cls.alt].title : null, altEligible: cls.alt ? SOC[cls.alt].eligible : null, altRate: cls.alt ? SOC[cls.alt].rate || null : null, why: cls.why, confidence: cls.confidence });

  if (!s.eligible) {
    const altTxt = cls.alt && SOC[cls.alt].eligible ? ` It could only be sponsored if the duties genuinely match ${cls.alt} ${SOC[cls.alt].title} (going rate ${gbp(SOC[cls.alt].rate)}). Ask the employer which code they would use.` : '';
    const v = { status: 'occupation-ineligible', text: `Not eligible for new applicants: SOC ${cls.soc} ${s.title} is below RQF 6, the skill level required since 22 July 2025. Exceptions are roles on the Temporary Shortage List, or if you already held Skilled Worker permission before that date.${altTxt}` };
    out.standard = v; out.newEntrant = v;
  } else {
    out.standard = salaryVerdict(cls.soc, salary, 'standard');
    out.newEntrant = salaryVerdict(cls.soc, salary, 'newEntrant');
  }
  if (isContract) {
    const note = ' Contract warning: this looks like a day-rate/IR35 contract. Skilled Worker sponsorship needs direct employment (permanent or fixed-term) on PAYE with the sponsor, so contractor/umbrella roles generally can\'t be sponsored.';
    out.standard = { ...out.standard, status: out.standard.status === 'occupation-ineligible' ? out.standard.status : 'contract', text: out.standard.text + note };
    out.newEntrant = { ...out.newEntrant, status: out.newEntrant.status === 'occupation-ineligible' ? out.newEntrant.status : 'contract', text: out.newEntrant.text + note };
  }
  return out;
}
