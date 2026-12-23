const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function loadPortals() {
  const context = vm.createContext({ window: {} });
  const source = (file) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
  vm.runInContext(source('portals/shared/ui.js'), context);
  for (const portal of ['admissions', 'students', 'academics', 'finance', 'tutors', 'administrator']) {
    vm.runInContext(source(`portals/${portal}/renderer.js`), context);
  }
  return context.window.NineAsPortals;
}

test('each isolated portal renderer produces its own page and local workflow', () => {
  const portals = loadPortals();
  const environment = {
    setup: { classes: ['Basic 1'] },
    portals: [
      { id: 'admissions', label: 'Admissions' },
      { id: 'students', label: 'Students' },
      { id: 'academics', label: 'Academics' },
      { id: 'finance', label: 'Finance' },
      { id: 'tutors', label: 'Tutors' },
      { id: 'administrator', label: 'Administrator' }
    ],
    user: { id: 1, name: 'Owner', role: 'super_admin', permissions: [] },
    schoolName: 'Sample School',
    data: {
      applications: [],
      students: [],
      classes: ['Basic 1'],
      terms: [],
      subjects: [],
      records: [],
      invoices: [],
      payments: [],
      totals: { invoiced: 0, paid: 0, outstanding: 0 },
      books: [],
      users: []
    }
  };
  const examples = {
    admissions: 'New application',
    students: 'Student register',
    academics: 'Academic records',
    finance: 'Payments and receipts',
    tutors: 'Create a book',
    administrator: 'School details and logos'
  };

  for (const [portalName, expectedContent] of Object.entries(examples)) {
    const markup = portals[portalName].render(environment.data, environment);
    assert.match(markup, new RegExp(expectedContent, 'i'), `${portalName} page renders its own content`);
  }
});

test('initial setup requests school logos and UI is built without SMS network assets', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const renderer = fs.readFileSync(path.join(__dirname, '..', 'renderer.js'), 'utf8');

  for (const portal of ['admissions', 'students', 'academics', 'finance', 'tutors', 'administrator']) {
    assert.match(html, new RegExp(`portals/${portal}/renderer\\.js`));
  }
  assert.match(renderer, /imageField\('First school logo', 'primaryLogo', '', \{ required: true \}\)/);
  assert.match(renderer, /imageField\('Second school logo \(optional\)', 'secondaryLogo'\)/);
  assert.match(renderer, /Contact Support: <strong>0240 443 532<\/strong>/);
  assert.doesNotMatch(html, /firebase|fonts\.googleapis|cdnjs\.cloudflare/);
});
