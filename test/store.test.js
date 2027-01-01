const test = require('node:test');
const assert = require('node:assert/strict');
const Database = require('better-sqlite3');
const { initializeDatabase } = require('../src/database');
const store = require('../src/store');

const logo = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function setupProfile() {
  return {
    schoolName: 'Sample School',
    motto: 'Learning for life',
    ownershipType: 'Public',
    schoolCode: 'GES-12345'
  };
}

function createStore() {
  const db = initializeDatabase(new Database(':memory:'));
  const admin = store.createInitialAdmin(db, {
    name: 'School Owner',
    email: 'owner@example.com',
    password: 'correct horse battery',
    confirmPassword: 'correct horse battery',
    ...setupProfile(),
    primaryLogo: { name: 'school.png', data: logo }
  });
  return { db, admin };
}

test('default school classes are added without removing an existing custom class', () => {
  const db = new Database(':memory:');
  db.exec('CREATE TABLE school_classes (id INTEGER PRIMARY KEY, name TEXT UNIQUE)');
  db.prepare('INSERT INTO school_classes (name) VALUES (?)').run('Custom Level');
  initializeDatabase(db);

  const classes = store.getSchoolSetupData(db).classes;
  assert.ok(classes.includes('Custom Level'));
  assert.ok(classes.includes('Nursery 1'));
  assert.ok(classes.includes('JHS 3'));
  db.close();
});

test('student query schema upgrades an existing database additively', () => {
  const db = new Database(':memory:');
  db.exec(`CREATE TABLE students (
    id INTEGER PRIMARY KEY,
    student_no TEXT NOT NULL UNIQUE,
    first_name TEXT NOT NULL,
    last_name TEXT NOT NULL,
    class_name TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive'))
  )`);
  db.prepare(`INSERT INTO students (student_no, first_name, last_name, class_name)
    VALUES ('9AS-2025-00001', 'Ama', 'Owusu', 'Basic 3')`).run();
  initializeDatabase(db);

  const columns = new Set(db.prepare('PRAGMA table_info(students)').all().map((column) => column.name));
  assert.ok(columns.has('completed_at'));
  assert.ok(columns.has('deleted_at'));
  assert.equal(db.prepare('SELECT student_no FROM students').get().student_no, '9AS-2025-00001');
  assert.equal(db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'student_saved_queries'").get().name,
    'student_saved_queries');
  assert.equal(db.prepare(`
    SELECT COUNT(*) AS count FROM sqlite_master
    WHERE type = 'table' AND name IN ('exam_records', 'exam_record_sheets')
  `).get().count, 2);
  db.close();
});

test('first-run setup creates one super administrator and prevents a second bootstrap', () => {
  const db = initializeDatabase(new Database(':memory:'));
  assert.deepEqual(store.getBootstrapStatus(db), { needsSetup: true, schoolName: '', logos: [] });
  const admin = store.createInitialAdmin(db, {
    name: 'School Owner',
    email: 'owner@example.com',
    password: 'correct horse battery',
    confirmPassword: 'correct horse battery',
    ...setupProfile(),
    primaryLogo: { name: 'school.png', data: logo }
  });

  assert.equal(admin.role, 'super_admin');
  assert.equal(admin.accountType, 'super_admin');
  assert.deepEqual(admin.permissions, store.PORTALS);
  assert.deepEqual(Object.keys(admin.teachingAssignments), store.getSchoolSetupData(db).classes);
  assert.equal(typeof store.getAdministratorData, 'function');
  assert.ok(store.getAdministratorData(db).classes.includes('Nursery 1'));
  assert.throws(() => store.saveSchoolClass(db, { name: 'basic 3' }), /already exists/);
  assert.deepEqual(store.getBootstrapStatus(db), { needsSetup: false, schoolName: 'Sample School', logos: ['primary'] });
  assert.equal(store.getSchoolBranding(db).logos.primary, `data:image/png;base64,${Buffer.from(logo).toString('base64')}`);
  assert.equal(store.getSchoolProfile(db).motto, 'Learning for life');
  assert.throws(() => store.createInitialAdmin(db, {}), /already been completed/);
  db.close();
});

test('user account roles apply department, teaching scope, and automatic Super Admin access', () => {
  const { db, admin } = createStore();
  store.saveSubject(db, { name: 'English', code: 'ENG', classLevel: 'Basic 1' });
  store.saveSubject(db, { name: 'Mathematics', code: 'MATH', classLevel: 'Basic 2' });

  const teacher = store.createUser(db, admin, {
    name: 'Class Teacher',
    email: 'class-teacher@example.com',
    password: 'another safe password',
    accountType: 'teacher',
    permissions: ['admissions'],
    teachingAssignments: { 'Basic 1': ['ENG'] }
  });
  assert.equal(teacher.accountType, 'teacher');
  assert.equal(teacher.role, 'staff');
  assert.equal(teacher.department, '');
  assert.ok(teacher.permissions.includes('tutors'));
  assert.deepEqual(teacher.teachingAssignments, { 'Basic 1': ['ENG'] });
  const teacherPortal = store.getTutorPortal(db, teacher);
  assert.deepEqual(teacherPortal.classes, ['Basic 1']);
  assert.equal(teacherPortal.teacherCount, null);

  const departmentAdmin = store.createUser(db, admin, {
    name: 'Academic Administrator',
    email: 'academic-admin@example.com',
    password: 'another safe password',
    accountType: 'department_admin',
    department: 'academic',
    permissions: ['academics']
  });
  assert.equal(departmentAdmin.role, 'administrator');
  assert.equal(departmentAdmin.accountType, 'department_admin');
  assert.equal(departmentAdmin.department, 'academic');

  const secondAdmin = store.createUser(db, admin, {
    name: 'Second Super Admin',
    email: 'second-admin@example.com',
    password: 'another safe password',
    accountType: 'super_admin',
    permissions: []
  });
  assert.equal(secondAdmin.role, 'super_admin');
  assert.equal(secondAdmin.department, '');
  assert.deepEqual(secondAdmin.permissions, store.PORTALS);
  assert.equal(store.getTutorPortal(db, secondAdmin).teacherCount, 1);
  assert.equal(secondAdmin.teachingAssignments['Basic 1'].includes('ENG'), true);
  assert.equal(secondAdmin.teachingAssignments['Basic 2'].includes('MATH'), true);
  store.saveSchoolClass(db, { name: 'New Class' });
  assert.ok(store.getTutorPortal(db, secondAdmin).classes.includes('New Class'));

  assert.throws(() => store.createUser(db, admin, {
    name: 'Department Missing',
    email: 'department-missing@example.com',
    password: 'another safe password',
    accountType: 'staff',
    permissions: ['admissions']
  }), /Choose a department/);
  db.close();
});

test('existing user records receive a compatible account type during migration', () => {
  const { db, admin } = createStore();
  const user = store.createUser(db, admin, {
    name: 'Existing Staff',
    email: 'existing-staff@example.com',
    password: 'another safe password',
    permissions: ['admissions']
  });
  db.prepare("UPDATE users SET account_type = '' WHERE id = ?").run(user.id);
  initializeDatabase(db);
  assert.equal(store.listUsers(db).find((row) => row.id === user.id).accountType, 'staff');
  db.close();
});

test('school profile requires core identity, persists optional details and limits the Finance projection', () => {
  const { db } = createStore();
  assert.throws(() => store.saveSchoolProfile(db, { ...setupProfile(), schoolCode: '' }), /School code/);
  assert.equal(store.getSchoolProfile(db).schoolCode, 'GES-12345');

  const profile = store.saveSchoolProfile(db, {
    ...setupProfile(),
    physicalAddress: '12 Main Road',
    digitalAddress: 'GA-123-4567',
    region: 'Greater Accra',
    primaryPhone: '+233 24 000 0000',
    officialEmail: 'info@school.example',
    website: 'school.example',
    headmasterName: 'Ama Mensah',
    useHeadmasterSignature: true,
    headmasterSignature: { name: 'signature.png', data: logo },
    bursarName: 'Kojo Owusu',
    officialStamp: { name: 'stamp.png', data: logo },
    bankAccountName: 'Sample School',
    bankName: 'Ghana Bank',
    bankAccountNumber: '1234567890',
    momoNumber: '0240000000',
    merchantId: 'MERCHANT-7',
    tin: 'TIN-123'
  });
  assert.equal(profile.website, 'https://school.example/');
  assert.equal(profile.useHeadmasterSignature, true);
  assert.match(profile.headmasterSignature, /^data:image\/png;base64,/);

  const financeProfile = store.getFinance(db).schoolProfile;
  assert.equal(financeProfile.bankAccountNumber, '1234567890');
  assert.equal(financeProfile.bursarName, 'Kojo Owusu');
  assert.equal(Object.hasOwn(financeProfile, 'tin'), false);
  assert.equal(store.getAdministratorData(db).schoolProfile.tin, 'TIN-123');
  db.close();
});

test('school profile preserves optional images when unchanged and supports explicit removal', () => {
  const { db } = createStore();
  store.saveSchoolProfile(db, {
    ...setupProfile(),
    useHeadmasterSignature: true,
    headmasterSignature: { name: 'signature.png', data: logo },
    officialStamp: { name: 'stamp.png', data: logo }
  });
  const preserved = store.saveSchoolProfile(db, {
    ...setupProfile(), useHeadmasterSignature: true
  });
  assert.ok(preserved.headmasterSignature);
  assert.ok(preserved.officialStamp);
  const cleared = store.saveSchoolProfile(db, {
    ...setupProfile(), headmasterSignatureCleared: true, officialStampCleared: true
  });
  assert.equal(cleared.headmasterSignature, null);
  assert.equal(cleared.officialStamp, null);
  db.close();
});

test('authentication verifies the password and refuses inactive accounts', () => {
  const { db, admin } = createStore();
  assert.equal(store.authenticate(db, { email: 'OWNER@example.com', password: 'correct horse battery' }).id, admin.id);
  assert.throws(() => store.authenticate(db, { email: 'owner@example.com', password: 'incorrect password' }), /incorrect/);
  db.prepare('UPDATE users SET active = 0 WHERE id = ?').run(admin.id);
  assert.throws(() => store.authenticate(db, { email: 'owner@example.com', password: 'correct horse battery' }), /incorrect/);
  db.close();
});

test('student records receive unique 10-digit year-based index numbers on save', () => {
  const { db } = createStore();
  assert.throws(() => store.saveStudent(db, {
    firstName: 'Ama2', lastName: 'Mensah', className: 'Basic 4'
  }), /First name may contain letters/);
  const first = store.saveStudent(db, {
    firstName: 'Ama', lastName: 'Mensah', className: 'Basic 4', studentNo: 'CUSTOM-ID'
  });
  const second = store.saveStudent(db, {
    firstName: 'Kojo', lastName: 'Owusu', className: 'Basic 3'
  });
  const prefix = `${new Date().getFullYear()}02`;

  assert.equal(first.student_no, `${prefix}0001`);
  assert.equal(second.student_no, `${prefix}0002`);
  assert.match(first.student_no, /^\d{10}$/);
  assert.equal(new Set([first.student_no, second.student_no]).size, 2);
  db.close();
});

test('student index allocation continues after existing current-year index numbers', () => {
  const { db } = createStore();
  const prefix = `${new Date().getFullYear()}02`;
  db.prepare(`
    INSERT INTO students (student_no, first_name, last_name, class_name)
    VALUES (?, 'Legacy', 'Student', 'Basic 1')
  `).run(`${prefix}0007`);

  const student = store.saveStudent(db, {
    firstName: 'Esi', lastName: 'Mensah', className: 'Basic 2'
  });
  assert.equal(student.student_no, `${prefix}0008`);
  db.close();
});

test('bulk student import is all-or-nothing and preserves validation errors', () => {
  const { db } = createStore();
  assert.throws(() => store.importStudents(db, { students: [
    { firstName: 'Akua', lastName: 'Mensah', className: 'Basic 2' },
    { firstName: 'Kojo2', lastName: 'Owusu', className: 'Basic 2' }
  ] }), /Import row 2: First name may contain letters/);
  assert.equal(store.listStudents(db).length, 0);

  const imported = store.importStudents(db, { students: [
    { firstName: 'Akua', lastName: 'Mensah', className: 'Basic 2' },
    { firstName: 'Kojo', lastName: 'Owusu', className: 'Basic 3' }
  ] });
  assert.equal(imported.length, 2);
  assert.equal(new Set(imported.map((student) => student.student_no)).size, 2);
  db.close();
});

test('student edits can change status and remove an existing photo', () => {
  const { db } = createStore();
  const student = store.saveStudent(db, {
    firstName: 'Ama', lastName: 'Owusu', className: 'Basic 3',
    photo: { name: 'student.png', data: logo }
  });
  const updated = store.saveStudent(db, {
    id: student.id, firstName: 'Ama', lastName: 'Owusu', className: 'Basic 3',
    status: 'Inactive', photoCleared: true
  });
  assert.equal(updated.status, 'Inactive');
  assert.equal(updated.photo_data, null);
  assert.equal(updated.photo_mime_type, '');
  db.close();
});

test('student query results include Complete, archive, gender filters, exports, and status totals', () => {
  const { db } = createStore();
  const active = store.saveStudent(db, {
    firstName: 'Ama', lastName: 'Owusu', className: 'Basic 3', gender: 'Female',
    guardianPhone: '0240000000', schoolYear: '2026/2027'
  });
  const complete = store.saveStudent(db, {
    firstName: 'Esi', lastName: 'Mensah', className: 'Basic 4', gender: 'Non-binary',
    schoolYear: '2026/2027'
  });
  const inactive = store.saveStudent(db, {
    firstName: 'Yaw', lastName: 'Boateng', className: 'JHS 1', gender: 'Male'
  });
  const archived = store.saveStudent(db, {
    firstName: 'Kojo', lastName: 'Asare', className: 'Basic 2', gender: 'Female'
  });
  store.setStudentStatus(db, { id: complete.id, status: 'Complete' });
  store.setStudentStatus(db, { id: inactive.id, status: 'Inactive' });
  store.setStudentDeleted(db, { id: archived.id, deleted: true });

  assert.equal(store.listStudents(db).find((student) => student.id === complete.id).status, 'Complete');
  assert.deepEqual(store.listActiveStudents(db).map((student) => student.id), [active.id]);
  const results = store.getStudentQueryResults(db, {
    statusFilter: 'Complete', genderFilter: 'Other'
  });
  assert.deepEqual(results.map((student) => student.id), [complete.id]);
  assert.deepEqual(store.getStudentQueryExportData(db, {
    columns: ['studentId', 'status'], statusFilter: 'Complete'
  }), {
    headers: ['Student ID', 'Status'],
    rows: [[complete.student_no, 'Complete']]
  });

  const statistics = store.getStudentStatistics(db);
  assert.deepEqual(statistics.counts, {
    Active: 1, Inactive: 1, Complete: 1, GrandTotal: 3, Archived: 1
  });
  store.setStudentStatus(db, { id: complete.id, status: 'Active' });
  assert.equal(store.listStudents(db).find((student) => student.id === complete.id).status, 'Active');
  db.close();
});

test('student saved queries are visible and deletable only within their sharing scope', () => {
  const { db, admin } = createStore();
  const staff = store.createUser(db, admin, {
    name: 'Student Clerk',
    email: 'students@example.com',
    password: 'another safe password',
    permissions: ['students']
  });
  const config = { columns: ['studentId', 'studentName'], statusFilter: 'Complete' };
  const shared = store.saveStudentQuery(db, admin, { name: 'Completed learners', config });
  const privateQuery = store.saveStudentQuery(db, staff, { name: 'My completed learners', config });

  assert.equal(shared.visibility, 'shared');
  assert.equal(privateQuery.visibility, 'private');
  assert.deepEqual(store.listStudentSavedQueries(db, staff).map((query) => query.id), [shared.id, privateQuery.id]);
  assert.deepEqual(store.listStudentSavedQueries(db, admin).map((query) => query.id), [shared.id]);
  assert.throws(() => store.deleteStudentQuery(db, staff, { id: shared.id }), /permission to delete/);
  store.deleteStudentQuery(db, staff, { id: privateQuery.id });
  store.deleteStudentQuery(db, admin, { id: shared.id });
  assert.deepEqual(store.listStudentSavedQueries(db, admin), []);
  db.close();
});

test('admissions activity is recorded and student reports honor the selected filters', () => {
  const { db, admin } = createStore();
  store.saveStudent(db, {
    firstName: 'Esi', lastName: 'Owusu', className: 'Basic 6', gender: 'Female',
    schoolYear: '2026/2027', admissionDate: '2026-09-01'
  });
  store.saveStudent(db, {
    firstName: 'Yaw', lastName: 'Boateng', className: 'JHS 1', gender: 'Male',
    schoolYear: '2026/2027', admissionDate: '2026-09-02'
  });
  store.recordAdmissionAudit(db, {
    actor: admin, action: 'Student created', details: '9AS-2026-00001'
  });
  assert.equal(store.listAdmissionsAudit(db)[0].actor_email, admin.email);
  assert.equal(store.getAdmissionReport(db, { className: 'Basic 6', gender: 'Female' }).length, 1);
  assert.equal(store.getAdmissionReport(db, { fromDate: '2026-09-02' }).length, 1);
  assert.throws(() => store.getAdmissionReport(db, {
    fromDate: '2026-09-03', toDate: '2026-09-01'
  }), /Start date cannot be after end date/);
  db.close();
});

test('system audit stores actor, portal, record, outcome, and legacy Admissions history', () => {
  const { db, admin } = createStore();
  store.recordAdmissionAudit(db, {
    actor: admin, action: 'Student created', details: '9AS-2026-00001'
  });
  initializeDatabase(db);

  const legacyEntry = store.listSystemAudit(db)[0];
  assert.equal(legacyEntry.portal, 'Admissions');
  assert.equal(legacyEntry.action, 'Student created');
  assert.equal(legacyEntry.actor_email, admin.email);
  assert.equal(legacyEntry.outcome, 'success');

  store.recordSystemAudit(db, {
    actor: admin, portal: 'Finance', action: 'Payment recorded',
    entityType: 'Payment', entityId: 17, details: 'Receipt 9AS-2026-000017',
    sourceChannel: 'finance:record-payment'
  });
  store.recordSystemAudit(db, {
    actorEmail: 'unknown@example.com', actorName: 'Unverified sign-in',
    portal: 'System', action: 'Signed in', outcome: 'failure', sourceChannel: 'auth:login'
  });
  const entries = store.listSystemAudit(db);
  assert.equal(entries.length, 3);
  const paymentEntry = entries.find((entry) => entry.portal === 'Finance');
  const failedLogin = entries.find((entry) => entry.outcome === 'failure');
  assert.equal(paymentEntry.entity_id, '17');
  assert.equal(failedLogin.actor_email, 'unknown@example.com');
  assert.throws(() => store.recordSystemAudit(db, {
    actor: admin, portal: 'Unknown', action: 'Invalid entry'
  }), /Audit portal is invalid/);
  db.close();
});

test('account settings changes a password only after verifying the current password', () => {
  const { db, admin } = createStore();
  assert.throws(() => store.changeOwnPassword(db, admin, {
    currentPassword: 'wrong password', newPassword: 'another strong password',
    confirmPassword: 'another strong password'
  }), /Current password is incorrect/);
  store.changeOwnPassword(db, admin, {
    currentPassword: 'correct horse battery', newPassword: 'another strong password',
    confirmPassword: 'another strong password'
  });
  assert.throws(() => store.authenticate(db, {
    email: admin.email, password: 'correct horse battery'
  }), /incorrect/);
  assert.equal(store.authenticate(db, {
    email: admin.email, password: 'another strong password'
  }).id, admin.id);
  db.close();
});

test('person names and calendar dates are validated server-side', () => {
  const { db } = createStore();
  assert.throws(() => store.saveStudent(db, {
    firstName: 'Ama2', lastName: 'Mensah', className: 'Basic 4'
  }), /letters, spaces, and hyphens only/);
  assert.throws(() => store.saveStudent(db, {
    firstName: 'Ama', lastName: 'Mensah', className: 'Basic 4', dateOfBirth: '2025-02-30'
  }), /valid date/);
  db.close();
});

test('finance tracks partial payments and rejects payments above the invoice balance', () => {
  const { db } = createStore();
  const student = store.saveStudent(db, { firstName: 'Yaw', lastName: 'Boateng', className: 'Basic 5' });
  const invoice = store.createInvoice(db, { studentId: student.id, description: 'First term fees', amount: '125.50' });

  store.recordPayment(db, { invoiceId: invoice.id, amount: 25.50, method: 'Cash' });
  assert.throws(() => store.recordPayment(db, { invoiceId: invoice.id, amount: 101 }), /remaining balance/);
  const finance = store.getFinance(db);
  assert.equal(finance.invoices[0].amount, 125.5);
  assert.equal(finance.invoices[0].paid, 25.5);
  assert.equal(finance.invoices[0].balance, 100);
  db.close();
});

test('academic scores are bounded and user access cannot exceed the assigning admin', () => {
  const { db, admin } = createStore();
  const student = store.saveStudent(db, { firstName: 'Esi', lastName: 'Owusu', className: 'Basic 6' });
  const term = store.saveTerm(db, { name: 'Term 1', schoolYear: '2026/2027', isCurrent: true });
  const subject = store.saveSubject(db, { name: 'Mathematics', code: 'MATH' });

  assert.throws(() => store.saveAcademicRecord(db, {
    studentId: student.id, termId: term.id, subjectId: subject.id, score: 101, maxScore: 100
  }), /between zero and the maximum/);
  store.saveAcademicRecord(db, {
    studentId: student.id, termId: term.id, subjectId: subject.id, score: 84, maxScore: 100
  });
  assert.equal(store.getAcademics(db).records[0].score, 84);

  const clerk = store.createUser(db, admin, {
    name: 'Finance Clerk',
    email: 'clerk@example.com',
    password: 'another safe password',
    permissions: ['finance']
  });
  assert.throws(() => store.updateUser(db, clerk, { id: clerk.id, permissions: ['administrator'] }), /own account access/);
  assert.throws(() => store.updateUser(db, clerk, { id: admin.id, active: false }), /Super administrator/);
  db.close();
});

test('academic report sheets preserve legacy scores and validate class/exam marks transactionally', () => {
  const { db } = createStore();
  const first = store.saveStudent(db, { firstName: 'Ama', lastName: 'Owusu', className: 'Basic 6' });
  const second = store.saveStudent(db, { firstName: 'Kofi', lastName: 'Mensah', className: 'Basic 6' });
  const term = store.saveTerm(db, { name: 'Term 1', schoolYear: '2026/2027' });
  const subject = store.saveSubject(db, { name: 'Mathematics', code: 'MATH' });

  store.saveAcademicRecord(db, {
    studentId: first.id, termId: term.id, subjectId: subject.id, score: 72, maxScore: 100
  });
  initializeDatabase(db);
  let academics = store.getAcademics(db);
  assert.equal(academics.recordSheets.length, 1);
  assert.equal(academics.recordSheets[0].subjects[0].legacy, true);
  assert.equal(academics.recordSheets[0].subjects[0].score, 72);
  assert.throws(() => store.saveAcademicRecordSheets(db, {
    className: 'JHS 1', schoolYear: '2026/2027', term: 'Term 2',
    students: [{ studentId: first.id, subjects: [{ subjectName: 'Mathematics', classScore: 20, examScore: 20 }] }]
  }), /belong to the chosen class/);

  const saved = store.saveAcademicRecordSheets(db, {
    className: 'Basic 6',
    schoolYear: '2026/2027',
    term: 'Term 2',
    status: 'published',
    daysInSession: 180,
    vacationDate: '2027-04-01',
    nextTermBegins: '2027-05-01',
    students: [
      { studentId: first.id, daysAttended: 175, promotedTo: 'JHS 1', subjects: [
        { subjectName: 'English Language', classScore: 40, examScore: 45 },
        { subjectName: 'Mathematics', classScore: 42, examScore: 44 }
      ] },
      { studentId: second.id, daysAttended: 170, subjects: [
        { subjectName: 'English Language', classScore: 30, examScore: 35 },
        { subjectName: 'Mathematics', classScore: 32, examScore: 34 }
      ] }
    ]
  });
  academics = store.getAcademics(db);
  const termTwo = academics.recordSheets.filter((record) => record.term_name === 'Term 2');
  assert.equal(saved.saved, 2);
  assert.equal(termTwo.find((record) => record.student_id === first.id).position, 1);
  assert.equal(termTwo.find((record) => record.student_id === first.id).averageScore, 85.5);
  assert.equal(termTwo.find((record) => record.student_id === first.id).status, 'published');
  assert.equal(termTwo.find((record) => record.student_id === first.id).subjects[0].classScore, 40);
  assert.throws(() => store.saveAcademicRecordSheets(db, {
    className: 'Basic 6', schoolYear: '2026/2027', term: 'Term 2',
    students: [{ studentId: first.id, subjects: [{ subjectName: 'Mathematics', classScore: 20, examScore: 20 }] }]
  }), /already exists/);

  assert.throws(() => store.saveAcademicRecordSheets(db, {
    className: 'Basic 6', schoolYear: '2026/2027', term: 'Term 3', daysInSession: 180,
    students: [
      { studentId: first.id, subjects: [{ subjectName: 'Mathematics', classScore: 51, examScore: 20 }] },
      { studentId: second.id, subjects: [{ subjectName: 'Mathematics', classScore: 20, examScore: 20 }] }
    ]
  }), /between 0 and 50/);
  assert.equal(store.getAcademics(db).recordSheets.length, 3);

  const firstTermRecord = store.getAcademics(db).recordSheets.find((record) => record.term_name === 'Term 1');
  store.setAcademicRecordDeleted(db, { id: firstTermRecord.id, deleted: true });
  assert.ok(store.getAcademics(db).recordSheets.find((record) => record.id === firstTermRecord.id).deleted_at);
  store.setAcademicRecordDeleted(db, { id: firstTermRecord.id, deleted: false });
  db.close();
});

test('academic record imports matching Tutors assessment and exam marks at the report-card scale', () => {
  const { db, admin } = createStore();
  const first = store.saveStudent(db, { firstName: 'Ama', lastName: 'Owusu', className: 'Basic 6' });
  const second = store.saveStudent(db, { firstName: 'Kofi', lastName: 'Mensah', className: 'Basic 6' });
  const subject = store.saveSubject(db, { name: 'Mathematics', code: 'MATH' });
  const assessmentBook = store.createTutorBook(db, admin, {
    bookType: 'assessment', schoolYear: '2026/2027', term: 'Term 1', className: 'Basic 6'
  });
  const examBook = store.createTutorBook(db, admin, {
    bookType: 'exam', schoolYear: '2026/2027', term: 'Term 1', className: 'Basic 6'
  });
  const otherTermBook = store.createTutorBook(db, admin, {
    bookType: 'exam', schoolYear: '2026/2027', term: 'Term 2', className: 'Basic 6'
  });
  for (const [component, score, maxScore] of [
    ['CAT 1', 27, 30], ['CAT 2', 24, 30], ['Group work', 17, 20], ['Project work', 18, 20]
  ]) {
    store.saveTutorScore(db, admin, {
      bookId: assessmentBook.id, studentId: first.id, subjectId: subject.id, component, score, maxScore
    });
  }
  store.saveTutorScore(db, admin, {
    bookId: assessmentBook.id, studentId: second.id, subjectId: subject.id,
    component: 'CAT 1', score: 20, maxScore: 30
  });
  store.saveTutorScore(db, admin, {
    bookId: examBook.id, studentId: first.id, subjectId: subject.id,
    component: 'Examination', score: 81, maxScore: 100
  });
  store.saveTutorScore(db, admin, {
    bookId: otherTermBook.id, studentId: first.id, subjectId: subject.id,
    component: 'Examination', score: 100, maxScore: 100
  });

  const imported = store.importTutorScoresForAcademicRecord(db, {
    className: 'Basic 6', schoolYear: '2026/2027', term: 'term 1'
  });
  assert.equal(imported.assessmentBookFound, true);
  assert.equal(imported.examBookFound, true);
  assert.equal(imported.partialAssessmentCount, 1);
  assert.equal(imported.unmatchedStudentCount, 0);
  assert.deepEqual(imported.scores, [
    {
      studentId: first.id, subjectId: subject.id, subjectName: 'Mathematics',
      assessmentComponents: 4, classScore: 43, examScore: 41
    },
    {
      studentId: second.id, subjectId: subject.id, subjectName: 'Mathematics',
      assessmentComponents: 1, classScore: 10, examScore: null
    }
  ]);
  assert.deepEqual(store.importTutorScoresForAcademicRecord(db, {
    className: 'Basic 6', schoolYear: '2026/2027', term: 'Term 3'
  }), {
    assessmentBookFound: false,
    examBookFound: false,
    unmatchedStudentCount: 0,
    partialAssessmentCount: 0,
    scores: []
  });
  db.close();
});

test('exam reports preserve raw Tutor marks, rank within class and term, and support recovery', () => {
  const { db, admin } = createStore();
  const first = store.saveStudent(db, { firstName: 'Ama', lastName: 'Owusu', className: 'Basic 3' });
  const second = store.saveStudent(db, { firstName: 'Kofi', lastName: 'Mensah', className: 'Basic 3' });
  const subject = store.saveSubject(db, { name: 'English Language', code: 'ENG' });
  const book = store.createTutorBook(db, admin, {
    bookType: 'exam', schoolYear: '2026/2027', term: 'Term 1', className: 'Basic 3'
  });
  store.saveTutorScore(db, admin, {
    bookId: book.id, studentId: first.id, subjectId: subject.id,
    component: 'Examination', score: 85, maxScore: 100
  });
  store.saveTutorScore(db, admin, {
    bookId: book.id, studentId: second.id, subjectId: subject.id,
    component: 'Examination', score: 55, maxScore: 100
  });
  const imported = store.importTutorExamScores(db, {
    className: 'Basic 3', schoolYear: '2026/2027', term: 'term 1'
  });
  assert.equal(imported.bookFound, true);
  assert.equal(imported.scores.find((item) => item.studentId === first.id).score, 85);
  const saved = store.saveExamRecordSheets(db, {
    className: 'Basic 3', schoolYear: '2026/2027', term: 'Term 1',
    daysInSession: 180, status: 'published',
    students: imported.scores.map((item) => ({
      studentId: item.studentId,
      daysAttended: 175,
      subjects: [{ subjectName: item.subjectName, score: item.score }]
    }))
  });
  assert.equal(saved.saved, 2);

  let records = store.getAcademics(db).examRecordSheets;
  const firstRecord = records.find((record) => record.student_id === first.id);
  assert.equal(firstRecord.subjects[0].score, 85);
  assert.equal(firstRecord.subjects[0].maxScore, 100);
  assert.equal(firstRecord.subjects[0].classScore, undefined);
  assert.equal(firstRecord.position, 1);
  assert.equal(firstRecord.averageScore, 85);
  assert.equal(records.find((record) => record.student_id === second.id).position, 2);

  assert.throws(() => store.saveExamRecordSheets(db, {
    className: 'Basic 3', schoolYear: '2026/2027', term: 'Term 1',
    overwriteExisting: true,
    students: [{ studentId: first.id, subjects: [{ subjectName: 'English Language', score: 101 }] }]
  }), /between 0 and 100/);
  assert.throws(() => store.saveExamRecordSheets(db, {
    className: 'Basic 3', schoolYear: '2026/2027', term: 'Term 1',
    students: [{ studentId: first.id, subjects: [{ subjectName: 'English Language', score: 85 }] }]
  }), /already exists/);
  assert.equal(store.getAcademics(db).examRecordSheets.length, 2);

  store.setExamRecordStatus(db, { id: firstRecord.id, status: 'draft' });
  assert.equal(store.getAcademics(db).examRecordSheets.find((record) => record.id === firstRecord.id).status, 'draft');
  store.setExamRecordDeleted(db, { id: firstRecord.id, deleted: true });
  assert.ok(store.getAcademics(db).examRecordSheets.find((record) => record.id === firstRecord.id).deleted_at);
  store.setExamRecordDeleted(db, { id: firstRecord.id, deleted: false });
  assert.equal(store.getAcademics(db).examRecordSheets.find((record) => record.id === firstRecord.id).deleted_at, null);
  db.close();
});

test('JHS mock results validate marks, calculate rankings, and support soft-delete recovery', () => {
  const { db } = createStore();
  const first = store.saveStudent(db, { firstName: 'Ama', lastName: 'Owusu', className: 'JHS 1' });
  const second = store.saveStudent(db, { firstName: 'Kofi', lastName: 'Mensah', className: 'JHS 1' });
  const subjects = [
    ['English Language', 90], ['Mathematics', 85], ['Science', 80],
    ['Social Studies', 75], ['Career Technology', 70], ['French', 65]
  ];
  store.saveMockRecords(db, {
    className: 'JHS 1', academicYear: '2026/2027', term: 'Term 1', mockNumber: 1,
    published: true,
    students: [
      { studentId: first.id, subjects: subjects.map(([subjectName, score]) => ({ subjectName, score })) },
      { studentId: second.id, subjects: subjects.map(([subjectName, score]) => ({ subjectName, score: score - 10 })) }
    ]
  });
  let mocks = store.getAcademics(db).mockRecords;
  assert.equal(mocks.length, 2);
  assert.equal(mocks.find((record) => record.student_id === first.id).position, 1);
  assert.equal(mocks.find((record) => record.student_id === first.id).average_score, 77.5);
  assert.equal(mocks.find((record) => record.student_id === first.id).published, true);

  assert.throws(() => store.saveMockRecords(db, {
    className: 'JHS 1', academicYear: '2026/2027', term: 'Term 1', mockNumber: 1,
    students: [{ studentId: first.id, subjects: [{ subjectName: 'Mathematics', score: 80 }] }]
  }), /already exists/);
  assert.throws(() => store.saveMockRecords(db, {
    className: 'JHS 1', academicYear: '2026/2027', term: 'Term 1', mockNumber: 2,
    students: [{ studentId: first.id, subjects: [{ subjectName: 'Mathematics', score: 101 }] }]
  }), /between 0 and 100/);
  const firstMock = mocks.find((record) => record.student_id === first.id);
  store.setMockRecordDeleted(db, { id: firstMock.id, deleted: true });
  mocks = store.getAcademics(db).mockRecords;
  assert.ok(mocks.find((record) => record.id === firstMock.id).deleted_at);
  store.setMockRecordDeleted(db, { id: firstMock.id, deleted: false });
  assert.equal(store.getAcademics(db).mockRecords.find((record) => record.id === firstMock.id).deleted_at, null);
  db.close();
});

test('tutor books validate mark components, assigned class and subject, and preserve archived marks', () => {
  const { db, admin } = createStore();
  const student = store.saveStudent(db, { firstName: 'Kofi', lastName: 'Mensah', className: 'Basic 3' });
  const subject = store.saveSubject(db, { name: 'English', code: 'ENG' });
  const teacher = store.createUser(db, admin, {
    name: 'Class Teacher',
    email: 'teacher@example.com',
    password: 'another safe password',
    permissions: ['tutors'],
    assignedClasses: ['Basic 3'],
    assignedSubjects: ['ENG']
  });
  const book = store.createTutorBook(db, admin, {
    bookType: 'assessment',
    schoolYear: '2026/2027',
    term: 'First Term',
    className: 'Basic 3'
  });
  assert.throws(() => store.createTutorBook(db, teacher, {
    bookType: 'exam', schoolYear: '2026/2027', term: 'First Term', className: 'Basic 3'
  }), /Only the Super Admin/);

  assert.throws(() => store.saveTutorScore(db, teacher, {
    bookId: book.id, studentId: student.id, subjectId: subject.id,
    component: 'Examination', score: 60, maxScore: 100
  }), /not valid for this book/);
  store.saveTutorScore(db, teacher, {
    bookId: book.id, studentId: student.id, subjectId: subject.id,
    component: 'CAT 1', score: 27, maxScore: 30
  });
  assert.throws(() => store.saveTutorScore(db, teacher, {
    bookId: book.id, studentId: student.id, subjectId: subject.id,
    component: 'CAT 2', score: 20, maxScore: 100
  }), /maximum score/);
  assert.equal(store.getTutorBook(db, book.id, teacher).scores.length, 1);
  assert.throws(() => store.saveTutorScore(db, teacher, {
    bookId: book.id, studentId: student.id, subjectId: subject.id,
    component: 'CAT 2', score: 31, maxScore: 30
  }), /between zero and the maximum/);
  assert.throws(() => store.saveTutorScores(db, teacher, { bookId: book.id, scores: [
    { studentId: student.id, subjectId: subject.id, component: 'CAT 2', score: 20, maxScore: 30 },
    { studentId: student.id, subjectId: subject.id, component: 'CAT 1', score: 101, maxScore: 30 }
  ] }), /between zero and the maximum/);
  assert.equal(store.getTutorBook(db, book.id, teacher).scores.length, 1);
  assert.deepEqual(store.saveTutorScores(db, teacher, { bookId: book.id, scores: [
    { studentId: student.id, subjectId: subject.id, component: 'CAT 2', score: 20, maxScore: 30 },
    { studentId: student.id, subjectId: subject.id, component: 'Group work', score: 17, maxScore: 20 }
  ] }), { saved: 2, cleared: 0 });
  assert.equal(store.getTutorBook(db, book.id, teacher).scores.length, 3);
  assert.deepEqual(store.saveTutorScores(db, teacher, { bookId: book.id, scores: [
    { studentId: student.id, subjectId: subject.id, component: 'CAT 2', score: null, maxScore: 30 }
  ] }), { saved: 0, cleared: 1 });
  assert.equal(store.getTutorBook(db, book.id, teacher).scores.length, 2);
  assert.throws(() => store.setTutorBookStatus(db, teacher, { id: book.id, status: 'Archived' }), /Only the Super Admin/);
  store.setTutorBookStatus(db, admin, { id: book.id, status: 'Archived' });
  assert.equal(store.getTutorBook(db, book.id, teacher).scores[0].score, 27);
  db.close();
});

test('Tutor class-subject permissions apply to staff and administrators while Super Admin can edit closed books', () => {
  const { db, admin } = createStore();
  const basicThreeStudent = store.saveStudent(db, {
    firstName: 'Kofi', lastName: 'Mensah', className: 'Basic 3'
  });
  const basicFourStudent = store.saveStudent(db, {
    firstName: 'Ama', lastName: 'Owusu', className: 'Basic 4'
  });
  const english = store.saveSubject(db, { name: 'English', code: 'ENG', classLevel: 'Basic 3' });
  const mathematics = store.saveSubject(db, { name: 'Mathematics', code: 'MATH', classLevel: 'Basic 3' });
  const science = store.saveSubject(db, { name: 'Science', code: 'SCI', classLevel: 'Basic 4' });
  const tutorAdmin = store.createUser(db, admin, {
    name: 'Limited Administrator',
    email: 'limited-admin@example.com',
    password: 'another safe password',
    role: 'administrator',
    permissions: ['tutors'],
    teachingAssignments: { 'Basic 3': ['ENG'] }
  });
  const basicThreeBook = store.createTutorBook(db, admin, {
    bookType: 'assessment', schoolYear: '2026/2027', term: 'First Term', className: 'Basic 3'
  });
  const basicFourBook = store.createTutorBook(db, admin, {
    bookType: 'exam', schoolYear: '2026/2027', term: 'First Term', className: 'Basic 4'
  });
  for (const [book, student, subject, component, score, maxScore] of [
    [basicThreeBook, basicThreeStudent, english, 'CAT 1', 20, 30],
    [basicThreeBook, basicThreeStudent, mathematics, 'CAT 1', 10, 30],
    [basicFourBook, basicFourStudent, science, 'Examination', 75, 100]
  ]) {
    store.saveTutorScore(db, admin, {
      bookId: book.id, studentId: student.id, subjectId: subject.id, component, score, maxScore
    });
  }

  const visible = store.getTutorPortal(db, tutorAdmin);
  assert.deepEqual(visible.classes, ['Basic 3']);
  assert.deepEqual(visible.students.map((student) => student.class_name), ['Basic 3']);
  assert.deepEqual(visible.subjects.map((subject) => subject.code), ['ENG']);
  assert.deepEqual(visible.books.map((book) => book.class_name), ['Basic 3']);
  assert.equal(visible.books[0].score_count, 1);
  const bookView = store.getTutorBook(db, basicThreeBook.id, tutorAdmin);
  assert.deepEqual(bookView.subjects.map((subject) => subject.code), ['ENG']);
  assert.deepEqual(bookView.scores.map((score) => score.subject_code), ['ENG']);
  assert.throws(() => store.getTutorBook(db, basicFourBook.id, tutorAdmin), /not assigned to this class/);
  assert.throws(() => store.saveTutorScore(db, tutorAdmin, {
    bookId: basicThreeBook.id, studentId: basicThreeStudent.id, subjectId: mathematics.id,
    component: 'CAT 2', score: 15, maxScore: 30
  }), /not assigned to this subject/);
  assert.throws(() => store.saveTutorScores(db, tutorAdmin, { bookId: basicThreeBook.id, scores: [
    { studentId: basicThreeStudent.id, subjectId: mathematics.id, component: 'CAT 1', score: null, maxScore: 30 }
  ] }), /not assigned to this subject/);
  assert.throws(() => store.createUser(db, tutorAdmin, {
    name: 'Out of Scope Tutor',
    email: 'out-of-scope@example.com',
    password: 'another safe password',
    permissions: ['tutors'],
    teachingAssignments: { 'Basic 4': ['SCI'] }
  }), /beyond your own class and subject assignments/);

  store.setTutorBookStatus(db, admin, { id: basicThreeBook.id, status: 'Closed' });
  assert.throws(() => store.saveTutorScore(db, tutorAdmin, {
    bookId: basicThreeBook.id, studentId: basicThreeStudent.id, subjectId: english.id,
    component: 'CAT 2', score: 15, maxScore: 30
  }), /cannot be updated/);
  store.saveTutorScore(db, admin, {
    bookId: basicThreeBook.id, studentId: basicThreeStudent.id, subjectId: english.id,
    component: 'CAT 2', score: 15, maxScore: 30
  });
  store.setTutorBookStatus(db, admin, { id: basicThreeBook.id, status: 'Archived' });
  assert.throws(() => store.saveTutorScore(db, admin, {
    bookId: basicThreeBook.id, studentId: basicThreeStudent.id, subjectId: english.id,
    component: 'CAT 2', score: 16, maxScore: 30
  }), /cannot be updated/);
  db.close();
});

test('legacy tutor class and subject assignments migrate into per-class assignments', () => {
  const { db, admin } = createStore();
  store.saveSubject(db, { name: 'English', code: 'ENG', classLevel: 'Basic 3' });
  store.saveSubject(db, { name: 'Mathematics', code: 'MATH', classLevel: 'Basic 4' });
  const teacher = store.createUser(db, admin, {
    name: 'Legacy Teacher',
    email: 'legacy-teacher@example.com',
    password: 'another safe password',
    permissions: ['tutors'],
    assignedClasses: ['Basic 3', 'Basic 4'],
    assignedSubjects: ['ENG', 'MATH']
  });
  db.prepare("UPDATE users SET teaching_assignments = '{}' WHERE id = ?").run(teacher.id);

  initializeDatabase(db);
  const migrated = store.getUserById(db, teacher.id);
  assert.deepEqual(migrated.teachingAssignments, {
    'Basic 3': ['ENG'],
    'Basic 4': ['MATH']
  });
  db.close();
});
