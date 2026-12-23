const test = require('node:test');
const assert = require('node:assert/strict');
const Database = require('better-sqlite3');
const { initializeDatabase } = require('../src/database');
const store = require('../src/store');

const logo = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function createStore() {
  const db = initializeDatabase(new Database(':memory:'));
  const admin = store.createInitialAdmin(db, {
    name: 'School Owner',
    email: 'owner@example.com',
    password: 'correct horse battery',
    confirmPassword: 'correct horse battery',
    schoolName: 'Sample School',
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

test('first-run setup creates one super administrator and prevents a second bootstrap', () => {
  const db = initializeDatabase(new Database(':memory:'));
  assert.deepEqual(store.getBootstrapStatus(db), { needsSetup: true, schoolName: '', logos: [] });
  const admin = store.createInitialAdmin(db, {
    name: 'School Owner',
    email: 'owner@example.com',
    password: 'correct horse battery',
    confirmPassword: 'correct horse battery',
    schoolName: 'Sample School',
    primaryLogo: { name: 'school.png', data: logo }
  });

  assert.equal(admin.role, 'super_admin');
  assert.deepEqual(admin.permissions, store.PORTALS);
  assert.equal(typeof store.getAdministratorData, 'function');
  assert.ok(store.getAdministratorData(db).classes.includes('Nursery 1'));
  assert.throws(() => store.saveSchoolClass(db, { name: 'basic 3' }), /already exists/);
  assert.deepEqual(store.getBootstrapStatus(db), { needsSetup: false, schoolName: 'Sample School', logos: ['primary'] });
  assert.equal(store.getSchoolBranding(db).logos.primary, `data:image/png;base64,${Buffer.from(logo).toString('base64')}`);
  assert.throws(() => store.createInitialAdmin(db, {}), /already been completed/);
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

test('accepting an admission creates exactly one student and status can be restored', () => {
  const { db } = createStore();
  const admission = store.saveAdmission(db, {
    firstName: 'Ama-K',
    lastName: 'Mensah',
    className: 'Basic 4',
    guardianName: 'Kojo Mensah',
    guardianPhone: '0240000000',
    motherName: 'Ama Mensah',
    motherPhone: '0240000001',
    motherResidence: 'Accra',
    fatherName: 'Kojo Mensah',
    fatherPhone: '0240000002',
    fatherResidence: 'Tema',
    parentEmail: 'parents@example.com',
    photo: { name: 'student.png', data: logo }
  });

  const firstDecision = store.setAdmissionStatus(db, { id: admission.id, status: 'Accepted' });
  const secondDecision = store.setAdmissionStatus(db, { id: admission.id, status: 'Accepted' });
  assert.equal(firstDecision.studentId, secondDecision.studentId);
  assert.equal(store.listStudents(db).length, 1);
  assert.match(store.listStudents(db)[0].student_no, /^9AS-\d{4}-\d{5}$/);
  assert.equal(store.listStudents(db)[0].first_name, 'Ama-K');
  assert.equal(store.listStudents(db)[0].mother_phone, '0240000001');
  assert.equal(store.listStudents(db)[0].parent_email, 'parents@example.com');
  assert.equal(store.listStudents(db)[0].photo, `data:image/png;base64,${Buffer.from(logo).toString('base64')}`);
  assert.equal(store.setAdmissionStatus(db, { id: admission.id, status: 'Rejected' }).admission.status, 'Rejected');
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
  const book = store.createTutorBook(db, teacher, {
    bookType: 'assessment',
    schoolYear: '2026/2027',
    term: 'First Term',
    className: 'Basic 3'
  });

  assert.throws(() => store.saveTutorScore(db, teacher, {
    bookId: book.id, studentId: student.id, subjectId: subject.id,
    component: 'Examination', score: 60, maxScore: 100
  }), /not valid for this book/);
  store.saveTutorScore(db, teacher, {
    bookId: book.id, studentId: student.id, subjectId: subject.id,
    component: 'CAT 1', score: 27, maxScore: 30
  });
  assert.equal(store.getTutorBook(db, book.id, teacher).scores.length, 1);
  assert.throws(() => store.saveTutorScore(db, teacher, {
    bookId: book.id, studentId: student.id, subjectId: subject.id,
    component: 'CAT 2', score: 31, maxScore: 30
  }), /between zero and the maximum/);
  store.setTutorBookStatus(db, teacher, { id: book.id, status: 'Archived' });
  assert.equal(store.getTutorBook(db, book.id, teacher).scores[0].score, 27);
  db.close();
});
