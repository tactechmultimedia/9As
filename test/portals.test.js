const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const grades = require('../portals/academics/grading');

function loadPortals() {
  const modalRoot = { innerHTML: '', querySelector: () => null };
  const context = vm.createContext({
    window: {},
    document: { getElementById: () => modalRoot }
  });
  const source = (file) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
  vm.runInContext(source('portals/shared/ui.js'), context);
  vm.runInContext(source('portals/academics/grading.js'), context);
  for (const portal of ['admissions', 'students', 'academics', 'finance', 'tutors', 'administrator']) {
    vm.runInContext(source(`portals/${portal}/renderer.js`), context);
  }
  context.window.nineAs = {
    admissions: { listDeleted: () => [], listAudit: () => [] },
    audit: {
      list: async () => [{
        id: 1, created_at: '2026-12-31 22:00:00', actor_name: 'School Owner',
        actor_email: 'owner@example.com', portal: 'Finance', action: 'Payment recorded',
        entity_type: 'Payment', entity_id: '17', details: 'Receipt 9AS-2026-000017',
        outcome: 'success', source_channel: 'finance:record-payment'
      }]
    },
    academics: { importTutorScores: async () => ({}) },
    tutors: {
      getBook: async () => ({
        book: {
          id: 1, book_type: 'assessment', school_year: '2026/2027',
          term: 'First Term', class_name: 'Basic 1', status: 'Open'
        },
        students: [{
          id: 1, student_no: '2026020001', first_name: 'Ama', last_name: 'Owusu', class_name: 'Basic 1'
        }],
        subjects: [{ id: 1, name: 'English', code: 'ENG', class_level: 'Basic 1' }],
        scores: []
      }),
      createBook: async () => ({}),
      setBookStatus: async () => ({}),
      saveScores: async () => []
    }
  };
  context.window.NineAsPortals.testModalRoot = modalRoot;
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
    tutors: 'Assessments',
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

test('Tutors follows SMS book, class, subject, and marks-sheet steps with role-limited controls', async () => {
  const tutors = loadPortals().tutors;
  const data = {
    books: [{
      id: 1, book_type: 'assessment', school_year: '2026/2027', term: 'First Term',
      class_name: 'Basic 1', status: 'Open', student_count: 1, score_count: 0
    }],
    classes: ['Basic 1'],
    students: [{
      id: 1, student_no: '2026020001', first_name: 'Ama', last_name: 'Owusu', class_name: 'Basic 1'
    }],
    subjects: [{ id: 1, name: 'English', code: 'ENG', class_level: 'Basic 1' }]
  };
  const admin = {
    data, user: { id: 1, role: 'super_admin' }, render() {},
    call: async (operation, ...args) => operation(...args)
  };

  tutors.render(data, admin);
  await tutors.click('tutor-books', { dataset: { type: 'assessment' } }, admin);
  const books = tutors.render(data, admin);
  assert.match(books, /Create New Assessment Book/);
  assert.match(books, /tutor-assessment-book-grid/);
  assert.match(books, /Search books by term, year, or class/);
  const bookCards = [
    { dataset: { search: 'first term basic 1' }, hidden: false },
    { dataset: { search: 'second term jhs 1' }, hidden: false }
  ];
  const bookGrid = { querySelectorAll: () => bookCards };
  const bookFilter = {
    dataset: { filter: 'tutor-assessment-books' }, value: 'basic',
    closest: () => bookGrid
  };
  tutors.input({ target: { closest: () => bookFilter } });
  assert.deepEqual(bookCards.map((card) => card.hidden), [false, true]);
  await tutors.click('tutor-book-open', { dataset: { id: '1' } }, admin);
  const subjects = tutors.render(data, admin);
  assert.match(subjects, /Select Subject/);
  assert.match(subjects, /tutor-assessment-context/);
  assert.match(subjects, /Search subjects/);
  assert.match(subjects, /English/);
  await tutors.click('tutor-subject-open', { dataset: { id: '1' } }, admin);
  const sheet = tutors.render(data, admin);
  for (const text of ['CAT 1', 'CAT 2', 'Group work', 'Project work', 'Class score / 50', 'Save marks',
    'Assessment Scores', 'Open · Editable', 'Completed', 'Not Started']) {
    assert.match(sheet, new RegExp(text));
  }

  const staff = {
    ...admin, user: {
      id: 2, role: 'staff', name: 'Class Teacher',
      teachingAssignments: { 'Basic 1': ['ENG'] }
    }
  };
  tutors.render(data, staff);
  await tutors.click('tutor-books', { dataset: { type: 'assessment' } }, staff);
  const staffMarkup = tutors.render(data, staff);
  assert.doesNotMatch(staffMarkup, /data-form="tutor-book"/);
  assert.doesNotMatch(staffMarkup, /data-action="tutor-book-status"/);
});

test('Tutors dashboard mirrors the SMS quick-action layout with scoped stats and admin-only audit logs', async () => {
  const portals = loadPortals();
  const tutors = portals.tutors;
  const data = {
    teacherCount: 1,
    books: [
      { id: 1, book_type: 'assessment', class_name: 'Basic 1', status: 'Open', student_count: 2, score_count: 3 },
      { id: 2, book_type: 'exam', class_name: 'Basic 1', status: 'Open', student_count: 2, score_count: 2 },
      { id: 3, book_type: 'mock', class_name: 'Basic 1', status: 'Closed', student_count: 2, score_count: 0 }
    ],
    classes: ['Basic 1'],
    students: [
      { id: 1, first_name: 'Ama', last_name: 'Owusu', class_name: 'Basic 1' },
      { id: 2, first_name: 'Kojo', last_name: 'Mensah', class_name: 'Basic 1' }
    ],
    subjects: [
      { id: 1, name: 'English', code: 'ENG', class_level: 'Basic 1' },
      { id: 2, name: 'Mathematics', code: 'MATH', class_level: 'Basic 1' }
    ]
  };
  const environment = {
    data,
    user: {
      id: 4, name: 'Class Teacher', role: 'staff',
      teachingAssignments: { 'Basic 1': ['ENG'] }
    },
    call: (operation, ...args) => operation(...args),
    render() {}
  };

  const markup = tutors.render(data, environment);
  assert.match(markup, /Welcome back, Class Teacher/);
  assert.match(markup, /data-stat="students">2/);
  assert.match(markup, /data-stat="teachers">—/);
  assert.match(markup, /data-stat="assessments">1/);
  assert.match(markup, /data-stat="pending">1/);
  for (const action of [
    'tutor-books" data-type="assessment', 'tutor-books" data-type="exam',
    'tutor-books" data-type="mock', 'tutor-documents', 'tutor-reports',
    'tutor-settings', 'tutor-help'
  ]) {
    assert.match(markup, new RegExp(`data-action="${action}`));
  }
  assert.doesNotMatch(markup, /data-action="tutor-audit"/);

  await tutors.click('tutor-documents', { dataset: {} }, environment);
  assert.match(portals.testModalRoot.innerHTML, /not available in the offline Tutors portal yet/);
  await tutors.click('tutor-help', { dataset: {} }, environment);
  assert.match(portals.testModalRoot.innerHTML, /Contact Support: 0240 443 532/);
  await assert.rejects(
    tutors.click('tutor-audit', { dataset: {} }, environment),
    /Only the Super Admin/
  );

  const superAdmin = {
    ...environment,
    user: { id: 1, name: 'School Owner', role: 'super_admin' }
  };
  const adminMarkup = tutors.render(data, superAdmin);
  assert.match(adminMarkup, /data-action="tutor-audit"/);
  assert.match(adminMarkup, /data-stat="teachers">1/);
  await tutors.click('tutor-audit', { dataset: {} }, superAdmin);
  assert.match(portals.testModalRoot.innerHTML, /System Audit Logs/);
  assert.match(portals.testModalRoot.innerHTML, /Payment recorded/);
});

test('Tutors hides unassigned subjects and prevents non-Super Admins from creating books', async () => {
  const tutors = loadPortals().tutors;
  const data = {
    books: [{
      id: 1, book_type: 'assessment', school_year: '2026/2027', term: 'First Term',
      class_name: 'Basic 1', status: 'Open', student_count: 1, score_count: 0
    }],
    classes: ['Basic 1'],
    students: [{
      id: 1, student_no: '2026020001', first_name: 'Ama', last_name: 'Owusu', class_name: 'Basic 1'
    }],
    subjects: []
  };
  const teacher = {
    data,
    user: {
      id: 2, name: 'Class Teacher', role: 'administrator', permissions: ['tutors'],
      teachingAssignments: { 'Basic 1': ['ENG'] }
    },
    render() {},
    async call() {
      return {
        book: { id: 1, book_type: 'assessment', class_name: 'Basic 1', term: 'First Term',
          school_year: '2026/2027', status: 'Closed' },
        students: data.students,
        subjects: [
          { id: 1, name: 'English', code: 'ENG', class_level: 'Basic 1' },
          { id: 2, name: 'Mathematics', code: 'MATH', class_level: 'Basic 1' }
        ],
        scores: []
      };
    }
  };

  tutors.render(data, teacher);
  await tutors.click('tutor-books', { dataset: { type: 'assessment' } }, teacher);
  const books = tutors.render(data, teacher);
  assert.doesNotMatch(books, /data-form="tutor-book"/);
  await tutors.click('tutor-book-open', { dataset: { id: '1' } }, teacher);
  const subjects = tutors.render(data, teacher);
  assert.match(subjects, /English/);
  assert.doesNotMatch(subjects, /Mathematics/);
  assert.match(subjects, /Marks are read-only until this book is reopened/);
  await assert.rejects(
    tutors.click('tutor-subject-open', { dataset: { id: '2' } }, teacher),
    /not assigned to this subject in this class/
  );
  await tutors.click('tutor-subject-open', { dataset: { id: '1' } }, teacher);
  const teacherSheet = tutors.render(data, teacher);
  assert.match(teacherSheet, /Closed · Read-only/);
  assert.match(teacherSheet, /data-score-input[^>]*disabled/);

  const superAdmin = {
    ...teacher,
    user: { id: 1, name: 'School Owner', role: 'super_admin', permissions: [] }
  };
  tutors.render(data, superAdmin);
  await tutors.click('tutor-books', { dataset: { type: 'assessment' } }, superAdmin);
  await tutors.click('tutor-book-open', { dataset: { id: '1' } }, superAdmin);
  await tutors.click('tutor-subject-open', { dataset: { id: '1' } }, superAdmin);
  const superAdminSheet = tutors.render(data, superAdmin);
  assert.match(superAdminSheet, /Closed · Super Admin editable/);
  assert.doesNotMatch(superAdminSheet, /data-score-input[^>]*disabled/);
});

test('non-Super Admin user forms can assign only their own class-subject scope', async () => {
  const portals = loadPortals();
  const data = {
    users: [], classes: ['Basic 1', 'Basic 2'],
    subjects: [
      { name: 'English', code: 'ENG', class_level: 'Basic 1' },
      { name: 'Mathematics', code: 'MATH', class_level: 'Basic 2' }
    ]
  };
  const environment = {
    data,
    user: {
      id: 2, name: 'Teaching Administrator', role: 'administrator',
      permissions: ['administrator', 'tutors'], teachingAssignments: { 'Basic 1': ['ENG'] }
    },
    portals: [{ id: 'administrator', label: 'Administrator' }, { id: 'tutors', label: 'Tutors' }]
  };

  await portals.administrator.click('admin-open-user-create', { dataset: {} }, environment);
  const form = portals.testModalRoot.innerHTML;
  assert.match(form, /name="teachingAssignments"/);
  assert.match(form, /Basic 1/);
  assert.match(form, /English \(ENG\)/);
  assert.doesNotMatch(form, /Basic 2|Mathematics|MATH/);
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

test('Academic Records creation imports matching Tutors scores into the class and exam fields', async () => {
  const portals = loadPortals();
  const data = {
    classes: ['Basic 1'],
    terms: [{ name: 'Term 1', school_year: '2026/2027', is_current: true }],
    subjects: [{ id: 1, name: 'English Language', code: 'ENG', class_level: 'Basic 1' }],
    students: [{
      id: 1, student_no: '2026020001', first_name: 'Ama', last_name: 'Owusu',
      class_name: 'Basic 1', status: 'Active'
    }],
    recordSheets: [], mockRecords: [], schoolProfile: {}, logos: {}
  };
  const environment = {
    data,
    render() {},
    notify(message, type) { this.notifications.push({ message, type }); },
    notifications: [],
    async call(_operation, input) {
      assert.equal(input.className, 'Basic 1');
      assert.equal(input.schoolYear, '2026/2027');
      assert.equal(input.term, 'Term 1');
      return {
        assessmentBookFound: true,
        examBookFound: true,
        unmatchedStudentCount: 0,
        partialAssessmentCount: 0,
        scores: [{
          studentId: 1, subjectId: 1, subjectName: 'English Language',
          assessmentComponents: 4, classScore: 42, examScore: 35
        }]
      };
    }
  };
  await portals.academics.click('create-record', { dataset: {} }, environment);
  assert.match(portals.testModalRoot.innerHTML, /Import Tutors scores/);

  const classMark = { value: '' };
  const examMark = { value: '' };
  const subjectRow = {
    dataset: { subjectName: 'English Language' },
    querySelector(selector) {
      return selector.includes('classScore') ? classMark : examMark;
    }
  };
  const studentGroup = {
    dataset: { entryStudent: '1' },
    querySelectorAll: () => [subjectRow]
  };
  const form = {
    elements: {
      className: { value: 'Basic 1' },
      schoolYear: { value: '2026/2027' },
      term: { value: 'Term 1' }
    },
    querySelectorAll(selector) {
      if (selector.includes('data-mark-field')) return [classMark, examMark];
      if (selector === '[data-entry-student]') return [studentGroup];
      return [];
    }
  };
  await portals.academics.click('import-tutor-scores', { closest: () => form }, environment);
  assert.equal(classMark.value, '42');
  assert.equal(examMark.value, '35');
  assert.match(environment.notifications[0].message, /Imported 1 class score\(s\) and 1 exam score\(s\)/);
});

test('Exams mirrors Academic Records with raw marks and imports unscaled Tutors Exam scores', async () => {
  const portals = loadPortals();
  const academics = portals.academics;
  const data = {
    classes: ['Basic 1'], students: [{
      id: 1, student_no: '2026020001', first_name: 'Ama', last_name: 'Owusu',
      class_name: 'Basic 1', status: 'Active'
    }],
    terms: [{ name: 'Term 1', school_year: '2026/2027', is_current: true }],
    subjects: [{ id: 1, name: 'English Language', code: 'ENG', class_level: 'Basic 1' }],
    recordSheets: [], examRecordSheets: [], mockRecords: [], schoolProfile: { schoolName: 'Sample School' }, logos: {}
  };
  const environment = {
    data, render() {}, notifications: [],
    notify(message, type) { this.notifications.push({ message, type }); },
    async call(_operation, input) {
      assert.equal(input.className, 'Basic 1');
      assert.equal(input.schoolYear, '2026/2027');
      assert.equal(input.term, 'Term 1');
      return {
        bookFound: true,
        unmatchedStudentCount: 0,
        scores: [{ studentId: 1, subjectId: 1, subjectName: 'English Language', score: 83 }]
      };
    }
  };
  await academics.click('academics-view', { dataset: { view: 'exams' } }, environment);
  const markup = academics.render(data, environment);
  assert.match(markup, /Examination records/);
  assert.match(markup, /raw exam marks out of 100/);
  assert.doesNotMatch(markup, /Coming soon/);
  await academics.click('academic-exam-view', { dataset: { view: 'analytics' } }, environment);
  assert.match(academics.render(data, environment), /Exam analytics/);
  await academics.click('academic-exam-view', { dataset: { view: 'deleted' } }, environment);
  assert.match(academics.render(data, environment), /Deleted exam records/);

  await academics.click('create-exam-record', { dataset: {} }, environment);
  assert.match(portals.testModalRoot.innerHTML, /Import raw exam marks/);
  assert.match(portals.testModalRoot.innerHTML, /Enter raw examination marks out of 100 only/);
  assert.doesNotMatch(portals.testModalRoot.innerHTML, /Class score: 50/);

  const rawMark = { value: '' };
  const subjectRow = {
    dataset: { subjectName: 'English Language' },
    querySelector: () => rawMark
  };
  const studentGroup = {
    dataset: { examStudent: '1' },
    querySelectorAll: () => [subjectRow]
  };
  const form = {
    elements: {
      className: { value: 'Basic 1' },
      schoolYear: { value: '2026/2027' },
      term: { value: 'Term 1' }
    },
    querySelectorAll(selector) {
      if (selector === '[data-exam-mark]') return [rawMark];
      if (selector === '[data-exam-student]') return [studentGroup];
      return [];
    }
  };
  await academics.click('import-tutor-exam-scores', { closest: () => form }, environment);
  assert.equal(rawMark.value, '83');
  assert.match(environment.notifications[0].message, /Imported 1 raw exam mark\(s\) out of 100/);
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
    examRecordSheets: [],
    mockRecords: [{
      id: 1, student_id: 1, student_no: '9AS-2026-00001', first_name: 'Ama', last_name: 'Owusu',
      class_name: 'JHS 1', academic_year: '2026/2027', term: 'Term 1', mock_number: 1,
      custom_name: '', subjects: [{ subjectName: 'Mathematics', score: 80 }],
      total_score: 80, average_score: 80, published: true, position: 1, total_students: 1
    }]
  };
  const environment = { data, render() {} };
  for (const [view, expected] of [['records', 'Academic records'], ['mocks', 'Mock results'], ['exams', 'Examination records']]) {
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
  assert.match(markup, /class="button warning student-stats-button" data-action="student-statistics"/);
  assert.match(markup, /<svg class="student-stats-icon" viewBox="0 0 20 20"/);
  assert.match(markup, />Student Stats<\/span>/);
  assert.doesNotMatch(markup, /Add student|new-student|student-save|edit-student|student-delete|<th>Actions<\/th>/i);
  assert.match(markup, /Complete/);
  assert.match(markup, /Select all/);
  assert.equal(await students.click('new-student', { dataset: {} }, superAdmin), false);
  assert.equal(await students.click('edit-student', { dataset: { id: '1' } }, superAdmin), false);
  assert.equal(await students.click('student-delete', { dataset: { id: '1' } }, superAdmin), false);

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
  const staffMarkup = students.render(staff.data, staff);
  assert.doesNotMatch(staffMarkup, /student-statistics|Student Stats|Add student/i);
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

test('Administrator groups school settings into feature cards that open focused modals', async () => {
  const portals = loadPortals();
  const administrator = portals.administrator;
  const data = {
    users: [{
      id: 2, name: 'Staff Member', email: 'staff@example.com', role: 'staff', active: true,
      department: 'Teaching', permissions: ['admissions'], assignedClasses: ['Basic 1'], assignedSubjects: ['ENG'],
      teachingAssignments: { 'Basic 1': ['ENG'] }
    }],
    classes: ['Basic 1'],
    subjects: [{ name: 'English Language', code: 'ENG' }],
    schoolProfile: { schoolName: 'Sample School', motto: 'Learning for life', useHeadmasterSignature: true }
  };
  const environment = {
    data,
    user: { id: 1, name: 'Owner', role: 'super_admin', permissions: [] },
    portals: [{ id: 'admissions', label: 'Admissions' }, { id: 'administrator', label: 'Administrator' }],
    state: { branding: { logos: { primary: 'data:image/png;base64,AA==' } } },
    schoolName: 'Sample School',
    license: { canWrite: true, message: 'Active' },
    call: (operation, ...args) => operation(...args)
  };
  const markup = administrator.render(data, environment);
  for (const action of [
    'admin-open-profile', 'admin-open-classes', 'admin-open-user-create', 'admin-open-users', 'admin-open-license'
  ]) {
    assert.match(markup, new RegExp(`data-action="${action}"`), `${action} has a feature card`);
  }
  assert.match(markup, /data-action="admin-open-audit"/);
  assert.doesNotMatch(administrator.render(data, {
    ...environment,
    user: { id: 3, name: 'Manager', role: 'staff', permissions: ['administrator'] }
  }), /data-action="admin-open-audit"/);
  assert.doesNotMatch(markup, /data-form="school-profile"|data-form="school-class"|data-form="user-create"|data-filter="admin-users"/);
  assert.match(markup, /School Classes/);
  assert.match(markup, /1 active · 0 inactive/);

  await administrator.click('admin-open-profile', { dataset: {} }, environment);
  const profileModal = portals.testModalRoot.innerHTML;
  assert.match(profileModal, /data-form="school-profile"/);
  for (const field of [
    'schoolName', 'motto', 'ownershipType', 'schoolCode', 'physicalAddress', 'digitalAddress',
    'postalAddress', 'circuit', 'district', 'primaryPhone', 'secondaryPhone', 'whatsappNumber',
    'officialEmail', 'website', 'headmasterName', 'useHeadmasterSignature',
    'headmasterSignature', 'bursarName', 'officialStamp', 'bankAccountName', 'bankName',
    'bankBranch', 'bankAccountNumber', 'momoNumber', 'merchantId', 'tin'
  ]) {
    assert.match(profileModal, new RegExp(`name="${field}"`), `${field} is editable`);
  }

  await administrator.click('admin-open-classes', { dataset: {} }, environment);
  assert.match(portals.testModalRoot.innerHTML, /data-form="school-class"/);
  assert.match(portals.testModalRoot.innerHTML, /Basic 1/);

  await administrator.click('admin-open-user-create', { dataset: {} }, environment);
  const createUserMarkup = portals.testModalRoot.innerHTML;
  assert.match(createUserMarkup, /data-form="user-create"/);
  assert.match(createUserMarkup, /value="teacher"/);
  assert.match(createUserMarkup, /Admissions/);
  assert.match(createUserMarkup, /Academics/);
  assert.match(createUserMarkup, /name="teachingAssignments"/);
  assert.match(createUserMarkup, /value="\[&quot;Basic 1&quot;,&quot;ENG&quot;\]"/);
  const teacherPermission = { checked: false };
  const departmentSelect = { required: true };
  const departmentField = { hidden: false, querySelector: () => departmentSelect };
  const permissionField = { hidden: false, querySelector: () => teacherPermission };
  const assignmentField = { hidden: true };
  const superAdminAccess = { hidden: true };
  const roleSelect = { value: 'teacher' };
  const createForm = {
    querySelector(selector) {
      return {
        '[data-user-account-type]': roleSelect,
        '[data-user-role-field="department"]': departmentField,
        '[data-user-role-field="permissions"]': permissionField,
        '[data-user-role-field="super-admin-access"]': superAdminAccess,
        '[data-user-role-field="assignments"]': assignmentField
      }[selector];
    }
  };
  const roleChange = { target: { closest: () => createForm } };
  assert.equal(administrator.change(roleChange), true);
  assert.equal(departmentField.hidden, true);
  assert.equal(departmentSelect.required, false);
  assert.equal(teacherPermission.checked, true);
  assert.equal(assignmentField.hidden, false);

  roleSelect.value = 'super_admin';
  administrator.change(roleChange);
  assert.equal(departmentField.hidden, true);
  assert.equal(permissionField.hidden, true);
  assert.equal(superAdminAccess.hidden, false);
  assert.equal(assignmentField.hidden, true);

  await administrator.click('admin-open-audit', { dataset: {} }, environment);
  assert.match(portals.testModalRoot.innerHTML, /System Audit Logs/);
  assert.match(portals.testModalRoot.innerHTML, /data-filter="admin-audit"/);
  assert.match(portals.testModalRoot.innerHTML, /Payment recorded/);
  assert.match(portals.testModalRoot.innerHTML, /finance:record-payment/);

  await administrator.click('admin-open-users', { dataset: {} }, environment);
  assert.match(portals.testModalRoot.innerHTML, /data-filter="admin-users"/);
  assert.match(portals.testModalRoot.innerHTML, /data-search="staff member staff@example\.com/);
  assert.match(portals.testModalRoot.innerHTML, /Basic 1: ENG/);
  assert.match(portals.testModalRoot.innerHTML, /data-action="edit-user"/);
  await administrator.click('edit-user', { dataset: { id: '2' } }, environment);
  assert.match(portals.testModalRoot.innerHTML, /name="teachingAssignments"/);
  assert.match(portals.testModalRoot.innerHTML, /value="\[&quot;Basic 1&quot;,&quot;ENG&quot;\]"\s*checked/);

  await administrator.click('admin-open-license', { dataset: {} }, environment);
  assert.match(portals.testModalRoot.innerHTML, /data-action="export-license-request"/);
  assert.match(portals.testModalRoot.innerHTML, /data-action="backup-school-database"/);
});
