// Curated places to find paid work beyond permanent jobs. `q` links get the topic's search phrase.
// topics: category ids from config/keywords.json, or 'all'.
const SAPSEC = ['sap-grc', 'sap-security', 'access-auth', 'iam', 'fin-controls', 'sap-ai', 'sap-other'];
const DATA = ['sql', 'power-bi', 'data-python', 'predictive', 'python-ai-sap', 'sap-ai'];

export const GROUPS = [
  {
    id: 'contract', title: 'UK contract & interim roles', blurb: 'Day-rate and fixed-term work through UK job boards. Inside or outside IR35 changes how you are taxed.',
    items: [
      { name: 'LinkedIn (contract filter)', url: 'https://www.linkedin.com/jobs/search/?keywords={q}&location=United%20Kingdom&f_JT=C', what: 'Contract roles across the UK, filtered to “Contract”.', topics: 'all' },
      { name: 'Indeed UK (contract filter)', url: 'https://uk.indeed.com/jobs?q={q}&sc=0kf%3Ajt%28contract%29%3B', what: 'Contract roles from agencies and employers.', topics: 'all' },
      { name: 'Reed (contract)', url: 'https://www.reed.co.uk/jobs/{slug}-jobs?contract=True', what: 'UK contract listings, many through SAP and data recruiters.', topics: 'all' },
      { name: 'JobServe', url: 'https://www.jobserve.com/gb/en/Job-Search/', what: 'Long-running UK board for IT contractors (SAP, security, data).', topics: 'all' },
      { name: 'freelancermap', url: 'https://www.freelancermap.com/', what: 'IT freelance projects in the UK and Europe, including SAP.', topics: [...SAPSEC, 'sql', 'power-bi'] },
    ],
  },
  {
    id: 'freelance', title: 'Freelance marketplaces', blurb: 'Clients post projects; you bid or get invited. Build a profile around one niche (e.g. “SAP GRC access reviews” or “Power BI finance dashboards”).',
    items: [
      { name: 'Upwork', url: 'https://www.upwork.com/nx/search/jobs/?q={q}', what: 'The largest marketplace; strong demand for SQL, Power BI and Python work, some SAP.', topics: 'all' },
      { name: 'Toptal', url: 'https://www.toptal.com/talent/apply', what: 'Screened network for experienced freelancers; longer, better-paid engagements.', topics: [...DATA, 'sap-other', 'iam'] },
      { name: 'Malt', url: 'https://www.malt.uk/', what: 'European freelance marketplace with UK clients; you set your day rate.', topics: 'all' },
      { name: 'YunoJuno', url: 'https://www.yunojuno.com/', what: 'UK platform that agencies and tech firms use to book freelancers.', topics: [...DATA, 'iam'] },
      { name: 'PeoplePerHour', url: 'https://www.peopleperhour.com/', what: 'UK-based marketplace for smaller projects and hourly work.', topics: 'all' },
      { name: 'Fiverr', url: 'https://www.fiverr.com/start_selling', what: 'Sell fixed-price packages, e.g. “I’ll build a Power BI dashboard from your Excel data”.', topics: DATA },
      { name: 'Contra', url: 'https://contra.com/', what: 'Commission-free freelance profiles and projects.', topics: DATA },
    ],
  },
  {
    id: 'expert', title: 'Paid expert calls (expert networks)', blurb: 'Investment firms and consultancies pay for short phone calls with practitioners. Specialist SAP GRC, SAP security and IAM experience is exactly what they look for.',
    items: [
      { name: 'GLG', url: 'https://glginsights.com/', what: 'The largest expert network; sign up as an expert and get matched to paid calls.', topics: 'all' },
      { name: 'AlphaSights', url: 'https://www.alphasights.com/', what: 'Expert calls and surveys for investors and consultancies.', topics: 'all' },
      { name: 'Guidepoint', url: 'https://www.guidepoint.com/', what: 'Expert network with technology and enterprise software practices.', topics: 'all' },
      { name: 'Third Bridge', url: 'https://www.thirdbridge.com/', what: 'London-based expert network: calls and recorded interviews.', topics: 'all' },
    ],
  },
  {
    id: 'teach', title: 'Teach, mentor and create courses', blurb: 'Turn what you know into income: tutoring, mentoring, or a course you record once.',
    items: [
      { name: 'Udemy (teach)', url: 'https://www.udemy.com/teaching/', what: 'Publish video courses (SAP GRC basics, SQL for audit, Power BI for finance).', topics: 'all' },
      { name: 'MentorCruise', url: 'https://mentorcruise.com/', what: 'Paid long-term mentoring for people entering data, security and tech careers.', topics: 'all' },
      { name: 'Codementor', url: 'https://www.codementor.io/', what: 'Paid 1:1 help sessions and small freelance jobs for developers and analysts.', topics: DATA },
      { name: 'Superprof (UK)', url: 'https://www.superprof.co.uk/', what: 'Private tutoring marketplace; SQL, Python and Excel/Power BI lessons.', topics: DATA },
      { name: 'Medium Partner Program', url: 'https://medium.com/creators', what: 'Get paid when members read your technical articles.', topics: 'all' },
      { name: 'Gumroad', url: 'https://gumroad.com/', what: 'Sell templates and guides: Power BI report templates, SQL control-test packs, cheat sheets.', topics: 'all' },
    ],
  },
  {
    id: 'ai', title: 'AI training & evaluation work', blurb: 'AI companies pay people with SQL, Python and data skills to write and check model answers. Pay is per hour or per task; read recent reviews before committing time.',
    items: [
      { name: 'Outlier', url: 'https://outlier.ai/', what: 'Remote AI training tasks for coders and subject experts.', topics: DATA },
      { name: 'DataAnnotation', url: 'https://www.dataannotation.tech/', what: 'Coding and reasoning tasks to train and evaluate AI models.', topics: DATA },
      { name: 'Mercor', url: 'https://mercor.com/', what: 'Contract roles for experts (incl. finance and data) on AI projects.', topics: 'all' },
      { name: 'Alignerr', url: 'https://www.alignerr.com/', what: 'Expert AI training work, including coding and data.', topics: DATA },
    ],
  },
  {
    id: 'compete', title: 'Competitions & bounties', blurb: 'Prize money and a portfolio at the same time.',
    items: [
      { name: 'Kaggle competitions', url: 'https://www.kaggle.com/competitions', what: 'Data science and predictive modelling competitions with cash prizes.', topics: ['predictive', 'data-python', 'python-ai-sap', 'sql'] },
      { name: 'DrivenData', url: 'https://www.drivendata.org/competitions/', what: 'Data science competitions for social-impact problems, with prizes.', topics: ['predictive', 'data-python', 'python-ai-sap'] },
      { name: 'HackerOne', url: 'https://www.hackerone.com/hackers', what: 'Bug bounties: companies pay for security issues you report, including access-control flaws.', topics: ['iam', 'access-auth', 'sap-security'] },
      { name: 'Intigriti', url: 'https://www.intigriti.com/researchers', what: 'European bug bounty platform.', topics: ['iam', 'access-auth', 'sap-security'] },
      { name: 'Algora', url: 'https://algora.io/', what: 'Bounties for fixing issues in open-source projects (Python and data tools).', topics: ['python-ai-sap', 'data-python', 'sql'] },
    ],
  },
  {
    id: 'tender', title: 'Bid for contracts (as a sole trader or company)', blurb: 'Public bodies publish contracts, many marked suitable for small businesses. Usually needs a limited company or sole-trader status.',
    items: [
      { name: 'Find a Tender (GOV.UK)', url: 'https://www.find-tender.service.gov.uk/Search', what: 'Most UK public-sector tenders, including IT, data and security work.', topics: 'all' },
      { name: 'Contracts Finder (GOV.UK)', url: 'https://www.contractsfinder.service.gov.uk/Search', what: 'Smaller public-sector contracts in England.', topics: 'all' },
    ],
  },
];

export const VISA = [
  ['Skilled Worker visa', 'You can’t be self-employed or freelance, and the visa covers your sponsor’s job. Extra (“supplementary”) work is allowed as an employee for up to 20 hours a week, in an occupation on the eligible list, outside your normal hours. Volunteering is allowed.', 'https://www.gov.uk/skilled-worker-visa'],
  ['Graduate visa', 'You can work in most jobs, including self-employment and freelancing.', 'https://www.gov.uk/graduate-visa'],
  ['Student visa', 'Limited hours in term time (usually 20 a week at degree level) and no permanent full-time job; you can’t be self-employed or freelance.', 'https://www.gov.uk/student-visa'],
  ['Dependant / partner visa', 'Usually allows most work, including self-employment. Check the conditions on your visa.', 'https://www.gov.uk/skilled-worker-visa/your-partner-and-children'],
];
