const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const grades = require('../portals/academics/grading');

function loadPortals() {
  const context = vm.createContext({ window: {} });
  const source = (file) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
  vm.runInContext(source('portals/shared/ui.js'), context);
  vm.runInContext(source('portals/academics/grading.js'), context);
  for (const portal of ['admissions', 'students', 'academics', 'finance', 'tutors', 'administrator']) {
    vm.runInContext(source(`portals/${portal}/renderer.js`), context);
  }
  context.window.nineAs = { admissions: { listDeleted: () => [], listAudit: () => [] } };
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
      students: [],
      archivedStudents: [],
      audit: [],
      classes: ['Basic 1'],
      terms: [],
      subjects: [],
      recordSheets: [],
      mockRecords: [],
      schoolProfile: { schoolName: 'Sample School' },
      logos: {},
      records: [],
      invoices: [],
      payments: [],
      totals: { invoiced: 0, paid: 0, outstanding: 0 },
      books: [],
      users: []
    }
  };
  const examples = {
    admissions: 'New admission',
    students: 'Query Builder',
    academics: 'Academic records',
    finance: 'Payments and receipts',
    tutors: 'Create a book',
    administrator: 'School Profile'
  };

  const admissionsMarkup = portals.admissions.render(environment.data, environment);
  assert.match(admissionsMarkup, /data-action="new-admission"/);
  assert.doesNotMatch(admissionsMarkup, /application|review|accept|reject/i);

  for (const [portalName, expectedContent] of Object.entries(examples)) {
    const markup = portals[portalName].render(environment.data, environment);
    assert.match(markup, new RegExp(expectedContent, 'i'), `${portalName} page renders its own content`);
  }
});

test('academic grading follows the preschool, Basic, JHS, and aggregate scales', () => {
  assert.deepEqual(grades.getAcademicGrade(80, 'Nursery 2'), { grade: 'A', label: 'Excellent' });
  assert.deepEqual(grades.getAcademicGrade(70, 'Basic 3'), { grade: 'P', label: 'Proficient' });
  assert.deepEqual(grades.getAcademicGrade(55, 'Basic 3'), { grade: 'AP', label: 'Approaching Proficiency' });
  assert.deepEqual(grades.getAcademicGrade(90, 'JHS 2'), { grade: 1, label: 'Highest Performance' });
  assert.equal(grades.calculateJhsAggregate([
    { subjectName: 'English Language', score: 90 },
    { subjectName: 'Mathematics', score: 80 },
    { subjectName: 'Science', score: 70 },
    { subjectName: 'Social Studies', score: 60 },
    { subjectName: 'French', score: 50 },
    { subjectName: 'Computing', score: 40 }
  ]), 23);
  assert.equal(grades.calculateJhsAggregate([{ subjectName: 'English Language', score: 90 }]), null);
});

test('Academics keeps the Exams dashboard explicitly marked as coming soon', async () => {
  const academics = loadPortals().academics;
  const environment = { data: {
    classes: ['JHS 1'], students: [], terms: [], subjects: [], records: [],
    recordSheets: [], mockRecords: [], schoolProfile: {}, logos: {}
  }, render() {} };
  await academics.click('academics-view', { dataset: { view: 'exams' } }, environment);
  assert.match(academics.render(environment.data, environment), /Exams dashboard · Coming soon/);
});

test('Academic Records and Mocks views render query, analytics, report, and recovery sections', async () => {
  const academics = loadPortals().academics;
  const data = {
    classes: ['JHS 1'], terms: [{ name: 'Term 1', school_year: '2026/2027' }],
    subjects: [], schoolProfile: { schoolName: 'Sample School', motto: 'Learning' }, logos: {},
    students: [{ id: 1, student_no: '9AS-2026-00001', first_name: 'Ama', last_name: 'Owusu', class_name: 'JHS 1' }],
    recordSheets: [{
      id: 1, student_id: 1, student_no: '9AS-2026-00001', first_name: 'Ama', last_name: 'Owusu',
      class_name: 'JHS 1', term_name: 'Term 1', school_year: '2026/2027', status: 'published',
      subjects: [{ subjectName: 'Mathematics', score: 80, maxScore: 100, classScore: 40, examScore: 40 }],
      totalScore: 80, maximumScore: 100, averageScore: 80, position: 1, totalStudents: 1
    }],
    mockRecords: [{
      id: 1, student_id: 1, student_no: '9AS-2026-00001', first_name: 'Ama', last_name: 'Owusu',
      class_name: 'JHS 1', academic_year: '2026/2027', term: 'Term 1', mock_number: 1,
      custom_name: '', subjects: [{ subjectName: 'Mathematics', score: 80 }],
      total_score: 80, average_score: 80, published: true, position: 1, total_students: 1
    }]
  };
  const environment = { data, render() {} };
  for (const [view, expected] of [['records', 'Academic records'], ['mocks', 'Mock results'], ['exams', 'Coming soon']]) {
    await academics.click('academics-view', { dataset: { view } }, environment);
    assert.match(academics.render(data, environment), new RegExp(expected, 'i'));
  }
  await academics.click('academics-view', { dataset: { view: 'records' } }, environment);
  for (const [action, view, expected] of [
    ['academic-record-view', 'query', 'Apply filters'],
    ['academic-record-view', 'analytics', 'Academic analytics'],
    ['academic-record-view', 'deleted', 'Deleted / restore']
  ]) {
    await academics.click(action, { dataset: { view } }, environment);
    assert.match(academics.render(data, environment), new RegExp(expected, 'i'));
  }
  await academics.click('academics-view', { dataset: { view: 'mocks' } }, environment);
  for (const [view, expected] of [
    ['sheet', 'Order of Merit'],
    ['ges', 'GES mock reports'],
    ['deleted', 'Deleted / restore']
  ]) {
    await academics.click('academic-mock-view', { dataset: { view } }, environment);
    assert.match(academics.render(data, environment), new RegExp(expected, 'i'));
  }
});

test('Students renders query controls and restricts statistics to the Super Admin', async () => {
  const students = loadPortals().students;
  const statistics = {
    counts: { Active: 0, Inactive: 0, Complete: 0, GrandTotal: 0, Archived: 0 },
    summaries: Object.fromEntries(['Active', 'Inactive', 'Complete'].map((status) => [status, {
      rows: [], totals: { male: 0, female: 0, other: 0, unspecified: 0, total: 0 }
    }])),
    grandGenderTotals: { male: 0, female: 0, other: 0, unspecified: 0, total: 0 }
  };
  const data = {
    students: [{
      id: 1, student_no: '9AS-2026-00001', first_name: 'Ama', last_name: 'Owusu',
      gender: 'Female', class_name: 'Basic 3', school_year: '2026/2027', status: 'Complete'
    }],
    classes: ['Basic 3'],
    savedQueries: [],
    statistics
  };
  const superAdmin = { user: { id: 1, role: 'super_admin' }, data, schoolName: 'Sample School', render() {} };
  const markup = students.render(data, superAdmin);
  assert.match(markup, /Select columns to display/);
  assert.match(markup, /Student Stats/);
  assert.match(markup, /Complete/);
  assert.match(markup, /Select all/);

  await students.click('toggle-all-columns', { dataset: {} }, superAdmin);
  assert.match(students.render(data, superAdmin), /Restore default columns/);

  const staff = {
    ...superAdmin,
    user: { id: 2, role: 'staff' },
    data: { ...data, statistics: null }
  };
  await assert.rejects(students.click('student-statistics', { dataset: {} }, {
    ...superAdmin, user: { id: 2, role: 'staff' }
  }), /restricted to the Super Admin/);
  await students.click('student-statistics', { dataset: {} }, superAdmin);
  assert.match(students.render(data, superAdmin), /Grand Total Summary/);
  assert.match(students.render(staff.data, staff), /Students · Query Builder/);
});

test('Admissions contains isolated directory, reporting, recovery, import, audit, backup, and settings views', async () => {
  const portals = loadPortals();
  const data = {
    applications: [],
    students: [],
    archivedStudents: [],
    audit: [],
    classes: ['Basic 1']
  };
  const environment = {
    data,
    user: { id: 1, name: 'Owner', email: 'owner@example.com', role: 'super_admin', permissions: [] },
    call: async (operation) => operation(),
    render() {}
  };
  const expected = {
    dashboard: 'Admissions dashboard',
    students: 'Student directory',
    reports: 'Student report',
    deleted: 'Archived students',
    import: 'Import student records',
    audit: 'Admissions activity',
    backup: 'Back up the school database',
    settings: 'Change password'
  };
  for (const [view, content] of Object.entries(expected)) {
    await portals.admissions.click('admissions-view', { dataset: { view } }, environment);
    const markup = portals.admissions.render(data, environment);
    assert.match(markup, new RegExp(content, 'i'));
    assert.doesNotMatch(markup, /review applications|accept this application|new application/i);
  }
  await portals.admissions.click('admissions-view', { dataset: { view: 'audit' } }, environment);
  const admissionsStaff = { ...environment, user: { ...environment.user, id: 2, role: 'staff', permissions: ['admissions'] } };
  await assert.rejects(
    portals.admissions.click('admissions-view', { dataset: { view: 'audit' } }, admissionsStaff),
    /restricted to the Super Admin/
  );
  assert.match(portals.admissions.render(data, admissionsStaff), /Admissions dashboard/);
});

test('initial setup collects required identity and optional school details without network assets', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const renderer = fs.readFileSync(path.join(__dirname, '..', 'renderer.js'), 'utf8');

  for (const portal of ['admissions', 'students', 'academics', 'finance', 'tutors', 'administrator']) {
    assert.match(html, new RegExp(`portals/${portal}/renderer\\.js`));
  }
  assert.match(renderer, /textField\('Official school name', 'schoolName'/);
  assert.match(renderer, /imageField\('Primary school crest \/ logo', 'primaryLogo'/);
  assert.match(renderer, /textField\('School motto \/ slogan', 'motto'/);
  assert.match(renderer, /textField\('School type \/ ownership', 'ownershipType'/);
  assert.match(renderer, /textField\('School code \/ GES Registration ID', 'schoolCode'/);
  assert.match(renderer, /<details class="setup-optional-section">/);
  assert.match(renderer, /name="useHeadmasterSignature"/);
  assert.match(renderer, /Contact Support: <strong>0240 443 532<\/strong>/);
  assert.doesNotMatch(html, /firebase|fonts\.googleapis|cdnjs\.cloudflare/);
});

test('Administrator exposes the complete school profile as editable settings', () => {
  const administrator = loadPortals().administrator;
  const markup = administrator.render({
    users: [], classes: [], subjects: [],
    schoolProfile: { schoolName: 'Sample School', motto: 'Learning for life', useHeadmasterSignature: true }
  }, {
    user: { id: 1, name: 'Owner', role: 'super_admin', permissions: [] },
    portals: [{ id: 'administrator', label: 'Administrator' }],
    state: { branding: { logos: { primary: 'data:image/png;base64,AA==' } } },
    schoolName: 'Sample School',
    license: { canWrite: true, message: 'Active' }
  });
  assert.match(markup, /data-form="school-profile"/);
  for (const field of [
    'schoolName', 'motto', 'ownershipType', 'schoolCode', 'physicalAddress', 'digitalAddress',
    'postalAddress', 'circuit', 'district', 'primaryPhone', 'secondaryPhone', 'whatsappNumber',
    'officialEmail', 'website', 'headmasterName', 'useHeadmasterSignature',
    'headmasterSignature', 'bursarName', 'officialStamp', 'bankAccountName', 'bankName',
    'bankBranch', 'bankAccountNumber', 'momoNumber', 'merchantId', 'tin'
  ]) {
    assert.match(markup, new RegExp(`name="${field}"`), `${field} is editable`);
  }
});
