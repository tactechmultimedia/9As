const path = require('node:path');
const fs = require('node:fs/promises');
const { app, BrowserWindow, dialog, ipcMain, safeStorage, shell } = require('electron');
const Database = require('better-sqlite3');
const { initializeDatabase } = require('./src/database');
const { createLicenseService } = require('./src/licensing');
const { checkForUpdate } = require('./src/update-check');
const store = require('./src/store');
const packageInfo = require('./package.json');

app.setName('9As');

let db;
let licenseService;
const sessions = new Map();
const portalNames = new Set(['admissions', 'students', 'academics', 'finance', 'tutors', 'administrator']);
const mutatingChannels = new Set([
  'auth:setup-admin',
  'school:save-logos',
  'school:save-profile',
  'admissions:save-student',
  'admissions:set-student-status',
  'admissions:set-student-deleted',
  'admissions:import-students',
  'admissions:change-password',
  'students:save',
  'students:set-status',
  'students:set-deleted',
  'students:save-query',
  'students:delete-query',
  'academics:save-term',
  'academics:save-subject',
  'academics:save-record',
  'academics:save-record-sheets',
  'academics:save-exam-record-sheets',
  'academics:set-record-status',
  'academics:set-record-deleted',
  'academics:set-exam-record-status',
  'academics:set-exam-record-deleted',
  'academics:save-mocks',
  'academics:set-mock-status',
  'academics:set-mock-deleted',
  'finance:create-invoice',
  'finance:record-payment',
  'tutors:create-book',
  'tutors:set-book-status',
  'tutors:save-score',
  'tutors:save-scores',
  'users:create',
  'users:update',
  'school:update-name',
  'school:save-class'
]);
const untrackedChannels = new Set([
  'app:bootstrap-status',
  'app:license-status',
  'app:school-setup-data',
  'app:school-branding',
  'app:current-user',
  'system-audit:list'
]);
const auditPortalLabels = {
  admissions: 'Admissions',
  students: 'Students',
  academics: 'Academics',
  finance: 'Finance',
  tutors: 'Tutors',
  users: 'Administrator',
  school: 'Administrator',
  license: 'Administrator',
  auth: 'System',
  dashboard: 'Dashboard'
};
const auditActionLabels = {
  'auth:setup-admin': 'Initial Super Admin account created',
  'auth:login': 'Signed in',
  'auth:logout': 'Signed out',
  'dashboard:get': 'Opened dashboard',
  'admissions:list': 'Opened Admissions portal',
  'students:list': 'Opened Students portal',
  'academics:get': 'Opened Academics portal',
  'finance:get': 'Opened Finance portal',
  'tutors:get': 'Opened Tutors portal',
  'users:list': 'Opened Administrator portal',
  'admissions:list-deleted': 'Viewed archived student records',
  'admissions:list-audit': 'Viewed Admissions audit history',
  'system-audit:list': 'Viewed system audit logs',
  'tutors:get-book': 'Opened tutor marks book',
  'academics:import-tutor-scores': 'Loaded Tutors assessment marks for import',
  'academics:import-tutor-exam-scores': 'Loaded Tutors exam marks for import'
};
const cancellableChannels = new Set([
  'admissions:export-report',
  'admissions:export-template',
  'students:export-query',
  'students:export-stats',
  'academics:export',
  'license:export-request',
  'license:import',
  'school:backup'
]);

function auditActor(event) {
  const userId = sessions.get(event.sender.id);
  return userId ? store.getUserById(db, userId) : null;
}

function auditPortal(channel) {
  return auditPortalLabels[channel.split(':', 1)[0]] || 'System';
}

function auditAction(channel, outcome) {
  if (channel === 'auth:login' && outcome === 'failure') return 'Sign-in failed';
  if (auditActionLabels[channel]) return auditActionLabels[channel];
  const operation = channel.split(':')[1] || channel;
  const verb = operation.split('-').map((word) => word[0].toUpperCase() + word.slice(1)).join(' ');
  return `${auditPortal(channel)}: ${verb}`;
}

function auditEntity(channel, args, data) {
  const input = args[0] && typeof args[0] === 'object' ? args[0] : {};
  const record = data && typeof data === 'object' ? data : {};
  const entity = { entityType: '', entityId: '', details: '' };
  const pickId = (...values) => values.find((value) => value !== undefined && value !== null && value !== '');
  const setRecord = (type, id) => {
    entity.entityType = type;
    entity.entityId = pickId(record.id, id, '');
  };
  switch (channel) {
    case 'admissions:save-student':
    case 'admissions:set-student-status':
    case 'admissions:set-student-deleted':
    case 'students:save':
    case 'students:set-status':
    case 'students:set-deleted':
      setRecord('Student', input.id);
      entity.details = [
        record.student_no && `Student index ${record.student_no}`,
        input.status && `Status: ${input.status}`,
        typeof input.deleted === 'boolean' && (input.deleted ? 'Record archived' : 'Record restored')
      ].filter(Boolean).join(' · ');
      break;
    case 'admissions:import-students':
      entity.entityType = 'Student import';
      entity.details = `Imported ${Array.isArray(data) ? data.length : 0} student records`;
      break;
    case 'students:save-query':
    case 'students:delete-query':
      setRecord('Saved student query', input.id);
      break;
    case 'academics:save-term':
      setRecord('Academic term', input.id);
      entity.details = [input.name, input.schoolYear].filter(Boolean).join(' · ');
      break;
    case 'academics:save-subject':
      setRecord('Subject', input.id);
      entity.details = [input.name, input.code, input.classLevel].filter(Boolean).join(' · ');
      break;
    case 'academics:save-record':
    case 'academics:save-record-sheets':
    case 'academics:save-exam-record-sheets':
    case 'academics:save-mocks':
      entity.entityType = 'Academic records';
      entity.entityId = pickId(record.id, record.termId, '');
      entity.details = [
        input.className,
        input.schoolYear,
        input.term,
        Number.isInteger(record.saved) && `Saved ${record.saved} student record${record.saved === 1 ? '' : 's'}`
      ].filter(Boolean).join(' · ');
      break;
    case 'academics:set-record-status':
    case 'academics:set-record-deleted':
    case 'academics:set-exam-record-status':
    case 'academics:set-exam-record-deleted':
    case 'academics:set-mock-status':
    case 'academics:set-mock-deleted':
      setRecord('Academic record', input.id);
      if (input.status) entity.details = `Status: ${input.status}`;
      else if (typeof input.deleted === 'boolean') entity.details = input.deleted ? 'Record archived' : 'Record restored';
      break;
    case 'finance:create-invoice':
      setRecord('Invoice', '');
      entity.details = input.studentId ? `Student record ${input.studentId}` : '';
      break;
    case 'finance:record-payment':
      setRecord('Payment', '');
      entity.details = [record.receipt_no && `Receipt ${record.receipt_no}`,
        input.invoiceId && `Invoice ${input.invoiceId}`].filter(Boolean).join(' · ');
      break;
    case 'tutors:create-book':
      setRecord('Tutor book', '');
      entity.details = [record.book_type, record.class_name, record.school_year, record.term]
        .filter(Boolean).join(' · ');
      break;
    case 'tutors:set-book-status':
    case 'tutors:get-book':
      setRecord('Tutor book', input.id);
      if (input.status) entity.details = `Status: ${input.status}`;
      break;
    case 'tutors:save-score':
      setRecord('Tutor score', '');
      entity.details = record.book_id ? `Book ${record.book_id}` : '';
      break;
    case 'tutors:save-scores':
      entity.entityType = 'Tutor score batch';
      entity.entityId = input.bookId || '';
      entity.details = `Saved ${record.saved || 0}; cleared ${record.cleared || 0} mark entries`;
      break;
    case 'users:create':
      setRecord('User account', '');
      entity.details = record.accountType ? `Role: ${record.accountType}` : '';
      break;
    case 'users:update':
      setRecord('User account', input.id);
      entity.details = typeof input.active === 'boolean'
        ? `Account ${input.active ? 'activated' : 'deactivated'}`
        : input.department ? `Department: ${input.department}` : 'Access settings updated';
      break;
    case 'school:save-class':
      entity.entityType = 'School classes';
      entity.details = input.name ? `Class ${input.name} added` : 'Class list updated';
      break;
    case 'school:save-profile':
    case 'school:save-logos':
      entity.entityType = 'School profile';
      break;
    case 'school:update-name':
      entity.entityType = 'School profile';
      entity.details = 'School name updated';
      break;
    default:
      break;
  }
  return entity;
}

function recordIpcAudit(channel, event, args, data, actor, outcome) {
  if (untrackedChannels.has(channel)) return;
  const resolvedActor = actor
    || (['auth:login', 'auth:setup-admin'].includes(channel) && data?.id ? data : null);
  const attemptedEmail = channel === 'auth:login' && !resolvedActor
    ? String(args[0]?.email || '').slice(0, 254) : '';
  const entity = auditEntity(channel, args, data);
  store.recordSystemAudit(db, {
    actor: resolvedActor,
    actorName: attemptedEmail ? 'Unverified sign-in' : undefined,
    actorEmail: attemptedEmail || undefined,
    portal: auditPortal(channel),
    action: auditAction(channel, outcome),
    ...entity,
    outcome,
    sourceChannel: channel
  });
}

function createWindow() {
  const window = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1024,
    minHeight: 680,
    title: '9As School Management',
    backgroundColor: '#f5f7fb',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  const webContentsId = window.webContents.id;
  window.loadFile(path.join(__dirname, 'index.html'));
  window.on('closed', () => sessions.delete(webContentsId));
  return window;
}

function currentUser(event) {
  const userId = sessions.get(event.sender.id);
  if (!userId) throw new Error('Please sign in again.');
  const user = store.getUserById(db, userId);
  if (!user || !user.active) {
    sessions.delete(event.sender.id);
    throw new Error('This account is no longer active. Please sign in again.');
  }
  return user;
}

function requirePortal(event, portal) {
  const user = currentUser(event);
  if (!portalNames.has(portal)) throw new Error('Unknown portal.');
  if (user.role !== 'super_admin' && !user.permissions.includes(portal)) {
    throw new Error('You do not have permission to access this portal.');
  }
  return user;
}

function requireSuperAdmin(event, purpose = 'This Admissions administration tool') {
  const user = currentUser(event);
  if (user.role !== 'super_admin') throw new Error(`${purpose} is restricted to the Super Admin.`);
  return user;
}

function admissionMutation(event, action, operation, describe, adminOnly = false) {
  const actor = adminOnly ? requireSuperAdmin(event) : requirePortal(event, 'admissions');
  return db.transaction(() => {
    const result = operation(actor);
    store.recordAdmissionAudit(db, { actor, action, details: describe(result) });
    return result;
  })();
}

function register(name, callback) {
  ipcMain.handle(name, async (event, ...args) => {
    let actor = null;
    try {
      actor = auditActor(event);
      const creatingFirstAdmin = name === 'auth:setup-admin' && store.getBootstrapStatus(db).needsSetup;
      if (mutatingChannels.has(name) && !creatingFirstAdmin) {
        const license = licenseService.getStatus();
        if (!license.canWrite) throw new Error(license.message);
      }
      const data = await callback(event, ...args);
      const outcome = cancellableChannels.has(name) && data === null ? 'cancelled' : 'success';
      try {
        recordIpcAudit(name, event, args, data, actor, outcome);
      } catch (auditError) {
        console.error(`Audit logging failed for IPC ${name}:`, auditError);
        return {
          ok: false,
          error: 'The operation completed, but its audit entry could not be saved. Do not retry; contact the Super Admin.'
        };
      }
      return { ok: true, data };
    } catch (error) {
      console.error(`IPC ${name}:`, error);
      try {
        recordIpcAudit(name, event, args, null, actor, 'failure');
      } catch (auditError) {
        console.error(`Failure audit logging failed for IPC ${name}:`, auditError);
      }
      return {
        ok: false,
        error: error instanceof Error ? error.message : 'The requested operation failed.'
      };
    }
  });
}

function registerHandlers() {
  register('app:bootstrap-status', () => store.getBootstrapStatus(db));
  register('app:license-status', () => licenseService.getStatus());
  register('app:school-setup-data', (event) => {
    currentUser(event);
    return store.getSchoolSetupData(db);
  });
  register('app:school-branding', (event) => {
    currentUser(event);
    return store.getSchoolBranding(db);
  });
  register('auth:setup-admin', (_event, input) => store.createInitialAdmin(db, input));
  register('auth:login', (event, input) => {
    const user = store.authenticate(db, input);
    sessions.set(event.sender.id, user.id);
    return store.publicUser(user);
  });
  register('auth:logout', (event) => {
    sessions.delete(event.sender.id);
  });
  register('app:current-user', (event) => store.publicUser(currentUser(event)));
  register('dashboard:get', (event) => store.getDashboard(db, currentUser(event)));
  register('school:save-logos', (event, input) => {
    requirePortal(event, 'administrator');
    return store.setSchoolLogos(db, input);
  });
  register('school:save-profile', (event, input) => {
    requirePortal(event, 'administrator');
    return store.saveSchoolProfile(db, input);
  });

  register('admissions:list', (event) => {
    const actor = requirePortal(event, 'admissions');
    return {
      students: store.listStudents(db),
      archivedStudents: [],
      archivedCount: actor.role === 'super_admin' ? store.countArchivedStudents(db) : 0,
      audit: [],
      classes: store.getSchoolSetupData(db).classes
    };
  });
  register('admissions:list-deleted', (event) => {
    requireSuperAdmin(event);
    return store.listArchivedStudents(db);
  });
  register('admissions:list-audit', (event) => {
    requireSuperAdmin(event);
    return store.listAdmissionsAudit(db);
  });
  register('admissions:save-student', (event, input = {}) => {
    return admissionMutation(event, input.id ? 'Student updated' : 'Student created',
      () => store.saveStudent(db, input),
      (student) => `${student.student_no} (record ${student.id})`);
  });
  register('admissions:set-student-status', (event, input = {}) => {
    return admissionMutation(event, `Student status set to ${input.status}`,
      () => store.setStudentStatus(db, input),
      (student) => `${student.student_no} (record ${student.id})`);
  });
  register('admissions:set-student-deleted', (event, input = {}) => {
    const adminOnly = input.deleted === false;
    return admissionMutation(event, input.deleted ? 'Student archived' : 'Student restored',
      () => store.setStudentDeleted(db, input),
      (student) => `${student.student_no} (record ${student.id})`, adminOnly);
  });
  register('admissions:import-students', (event, input) => {
    return admissionMutation(event, 'Students imported',
      () => store.importStudents(db, input),
      (students) => `${students.length} student record${students.length === 1 ? '' : 's'}`, true);
  });
  register('admissions:change-password', (event, input) => {
    return admissionMutation(event, 'Account password changed',
      (actor) => store.changeOwnPassword(db, actor, input),
      () => 'Current user changed their password');
  });
  register('admissions:export-report', async (event, filters) => {
    requirePortal(event, 'admissions');
    const rows = store.getAdmissionReport(db, filters);
    const headers = [
      'Student number', 'First name', 'Other names', 'Last name', 'Gender', 'Date of birth',
      'Class', 'School year', 'Admission date', 'Guardian', 'Guardian phone', "Mother's name",
      "Mother's phone", "Father's name", "Father's phone", 'Parent email', 'Address', 'Status'
    ];
    const columns = [
      'student_no', 'first_name', 'other_names', 'last_name', 'gender', 'date_of_birth',
      'class_name', 'school_year', 'admission_date', 'guardian_name', 'guardian_phone',
      'mother_name', 'mother_phone', 'father_name', 'father_phone', 'parent_email', 'address', 'status'
    ];
    const csvCell = (value) => {
      let text = String(value ?? '');
      if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
      return `"${text.replace(/"/g, '""')}"`;
    };
    const content = [headers, ...rows.map((row) => columns.map((column) => row[column]))]
      .map((row) => row.map(csvCell).join(',')).join('\r\n');
    const result = await dialog.showSaveDialog(BrowserWindow.fromWebContents(event.sender), {
      title: 'Export student report',
      defaultPath: `9as-student-report-${new Date().toISOString().slice(0, 10)}.csv`,
      filters: [{ name: 'CSV spreadsheet', extensions: ['csv'] }]
    });
    if (result.canceled || !result.filePath) return null;
    await fs.writeFile(result.filePath, `\uFEFF${content}\r\n`, { encoding: 'utf8', mode: 0o600 });
    return { filePath: result.filePath, count: rows.length };
  });
  register('admissions:export-template', async (event) => {
    requireSuperAdmin(event);
    const result = await dialog.showSaveDialog(BrowserWindow.fromWebContents(event.sender), {
      title: 'Save student import template',
      defaultPath: '9as-student-import-template.csv',
      filters: [{ name: 'CSV spreadsheet', extensions: ['csv'] }]
    });
    if (result.canceled || !result.filePath) return null;
    const headers = [
      'first_name', 'last_name', 'other_names', 'class', 'gender', 'date_of_birth', 'school_year',
      'admission_date', 'guardian_name', 'guardian_phone', 'mother_name', 'mother_phone',
      'mother_residence', 'father_name', 'father_phone', 'father_residence', 'parent_email', 'address'
    ];
    await fs.writeFile(result.filePath, `\uFEFF${headers.join(',')}\r\n`, { encoding: 'utf8', mode: 0o600 });
    return { filePath: result.filePath };
  });

  register('students:list', (event) => {
    const actor = requirePortal(event, 'students');
    return {
      students: store.listStudents(db),
      classes: store.getSchoolSetupData(db).classes,
      savedQueries: store.listStudentSavedQueries(db, actor),
      statistics: actor.role === 'super_admin' ? store.getStudentStatistics(db) : null
    };
  });
  register('students:save', (event, input) => {
    requirePortal(event, 'students');
    return store.saveStudent(db, input);
  });
  register('students:set-status', (event, input) => {
    requirePortal(event, 'students');
    return store.setStudentStatus(db, input);
  });
  register('students:set-deleted', (event, input) => {
    requirePortal(event, 'students');
    return store.setStudentDeleted(db, input);
  });
  register('students:save-query', (event, input) => {
    const actor = requirePortal(event, 'students');
    return store.saveStudentQuery(db, actor, input);
  });
  register('students:delete-query', (event, input) => {
    const actor = requirePortal(event, 'students');
    return store.deleteStudentQuery(db, actor, input);
  });
  register('students:export-query', async (event, input) => {
    requirePortal(event, 'students');
    const { headers, rows } = store.getStudentQueryExportData(db, input);
    if (!rows.length) throw new Error('There are no student records to export for this query.');
    const csvCell = (value) => {
      let text = String(value ?? '');
      if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
      return `"${text.replace(/"/g, '""')}"`;
    };
    const content = [headers, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n');
    const result = await dialog.showSaveDialog(BrowserWindow.fromWebContents(event.sender), {
      title: 'Export student query',
      defaultPath: `9as-student-query-${new Date().toISOString().slice(0, 10)}.csv`,
      filters: [{ name: 'CSV spreadsheet', extensions: ['csv'] }]
    });
    if (result.canceled || !result.filePath) return null;
    await fs.writeFile(result.filePath, `\uFEFF${content}\r\n`, { encoding: 'utf8', mode: 0o600 });
    return { filePath: result.filePath, count: rows.length };
  });
  register('students:export-stats', async (event) => {
    requireSuperAdmin(event, 'Student statistics export');
    const stats = store.getStudentStatistics(db);
    const rows = [
      ['Summary', 'Value'],
      ['Total Active Students', stats.counts.Active],
      ['Total Inactive Students', stats.counts.Inactive],
      ['Total Complete Students', stats.counts.Complete],
      ['Grand Total', stats.counts.GrandTotal],
      ['Archived Records', stats.counts.Archived]
    ];
    for (const status of ['Active', 'Inactive', 'Complete']) {
      const { rows: classRows, totals } = stats.summaries[status];
      rows.push([], [`${status} Students Statistics`], ['Class', 'Male', 'Female', 'Other / unrecorded', 'Total']);
      rows.push(...classRows.map((row) => [
        row.className, row.male, row.female, row.other + row.unspecified, row.total
      ]));
      rows.push(['Total', totals.male, totals.female, totals.other + totals.unspecified, totals.total]);
    }
    rows.push([], ['Grand Total by gender'], [
      'Male', 'Female', 'Other / unrecorded', 'Total'
    ], [
      stats.grandGenderTotals.male, stats.grandGenderTotals.female,
      stats.grandGenderTotals.other + stats.grandGenderTotals.unspecified,
      stats.grandGenderTotals.total
    ]);
    const csvCell = (value) => {
      let text = String(value ?? '');
      if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
      return `"${text.replace(/"/g, '""')}"`;
    };
    const content = rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
    const result = await dialog.showSaveDialog(BrowserWindow.fromWebContents(event.sender), {
      title: 'Export student statistics',
      defaultPath: `9as-student-statistics-${new Date().toISOString().slice(0, 10)}.csv`,
      filters: [{ name: 'CSV spreadsheet', extensions: ['csv'] }]
    });
    if (result.canceled || !result.filePath) return null;
    await fs.writeFile(result.filePath, `\uFEFF${content}\r\n`, { encoding: 'utf8', mode: 0o600 });
    return { filePath: result.filePath };
  });

  register('academics:get', (event) => {
    requirePortal(event, 'academics');
    return store.getAcademics(db);
  });
  register('academics:import-tutor-scores', (event, input) => {
    requirePortal(event, 'academics');
    return store.importTutorScoresForAcademicRecord(db, input);
  });
  register('academics:import-tutor-exam-scores', (event, input) => {
    requirePortal(event, 'academics');
    return store.importTutorExamScores(db, input);
  });
  register('academics:save-term', (event, input) => {
    requirePortal(event, 'academics');
    return store.saveTerm(db, input);
  });
  register('academics:save-subject', (event, input) => {
    requirePortal(event, 'academics');
    return store.saveSubject(db, input);
  });
  register('academics:save-record', (event, input) => {
    requirePortal(event, 'academics');
    return store.saveAcademicRecord(db, input);
  });
  register('academics:save-record-sheets', (event, input) => {
    requirePortal(event, 'academics');
    return store.saveAcademicRecordSheets(db, input);
  });
  register('academics:save-exam-record-sheets', (event, input) => {
    requirePortal(event, 'academics');
    return store.saveExamRecordSheets(db, input);
  });
  register('academics:set-record-status', (event, input) => {
    requirePortal(event, 'academics');
    return store.setAcademicRecordStatus(db, input);
  });
  register('academics:set-record-deleted', (event, input) => {
    requirePortal(event, 'academics');
    return store.setAcademicRecordDeleted(db, input);
  });
  register('academics:set-exam-record-status', (event, input) => {
    requirePortal(event, 'academics');
    return store.setExamRecordStatus(db, input);
  });
  register('academics:set-exam-record-deleted', (event, input) => {
    requirePortal(event, 'academics');
    return store.setExamRecordDeleted(db, input);
  });
  register('academics:save-mocks', (event, input) => {
    requirePortal(event, 'academics');
    return store.saveMockRecords(db, input);
  });
  register('academics:set-mock-status', (event, input) => {
    requirePortal(event, 'academics');
    return store.setMockRecordStatus(db, input);
  });
  register('academics:set-mock-deleted', (event, input) => {
    requirePortal(event, 'academics');
    return store.setMockRecordDeleted(db, input);
  });
  register('academics:export', async (event, input = {}) => {
    requirePortal(event, 'academics');
    const type = input.type;
    if (!['records', 'exams', 'mocks'].includes(type)) throw new Error('Academic export type is invalid.');
    if (!Array.isArray(input.ids) || input.ids.length > 100000) throw new Error('Academic export selection is invalid.');
    const ids = new Set(input.ids.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0));
    const academics = store.getAcademics(db);
    const records = (type === 'records' ? academics.recordSheets
      : type === 'exams' ? academics.examRecordSheets : academics.mockRecords)
      .filter((record) => !record.deleted_at && ids.has(Number(record.id)));
    const rows = type === 'records'
      ? [
        ['Student ID', 'Student name', 'Class', 'School year', 'Term', 'Status', 'Position', 'Total score',
          'Maximum score', 'Percentage', 'Days attended', 'Days in session', 'Promoted to', 'Subject scores', 'Remarks'],
        ...records.map((record) => [
          record.student_no,
          [record.first_name, record.other_names, record.last_name].filter(Boolean).join(' '),
          record.class_name, record.school_year, record.term_name, record.status, record.position,
          record.totalScore, record.maximumScore, record.averageScore, record.days_attended,
          record.days_in_session, record.promoted_to,
          record.subjects.map((subject) => `${subject.subjectName}: ${subject.score}/${subject.maxScore}`).join('; '),
          record.remarks
        ])
      ]
      : type === 'exams'
        ? (() => {
          const subjects = [...new Set(records.flatMap((record) => record.subjects.map((subject) => subject.subjectName)))]
            .sort((left, right) => left.localeCompare(right));
          return [
            ['Student ID', 'Student name', 'Class', 'School year', 'Term', 'Status', 'Position', 'Total raw exam score',
              'Maximum raw score', 'Average raw score', 'Days attended', 'Days in session', 'Promoted to',
              ...subjects, 'Remarks'],
            ...records.map((record) => {
              const subjectMarks = new Map(record.subjects.map((subject) => [subject.subjectName, subject.score]));
              return [
                record.student_no,
                [record.first_name, record.other_names, record.last_name].filter(Boolean).join(' '),
                record.class_name, record.school_year, record.term_name, record.status, record.position,
                record.totalScore, record.maximumScore, record.averageScore, record.days_attended,
                record.days_in_session, record.promoted_to,
                ...subjects.map((subject) => subjectMarks.get(subject) ?? ''),
                record.remarks
              ];
            })
          ];
        })()
      : (() => {
        const subjects = [...new Set(records.flatMap((record) => record.subjects.map((subject) => subject.subjectName)))]
          .sort((left, right) => left.localeCompare(right));
        return [
          ['Student ID', 'Student name', 'Class', 'School year', 'Term', 'Mock', 'Published', 'Position',
            'Total score', 'Average score', ...subjects, 'Remarks'],
          ...records.map((record) => {
            const subjectMarks = new Map(record.subjects.map((subject) => [subject.subjectName, subject.score]));
            return [
              record.student_no,
              [record.first_name, record.other_names, record.last_name].filter(Boolean).join(' '),
              record.class_name, record.academic_year, record.term,
              record.custom_name || `Mock ${record.mock_number}`, record.published ? 'Yes' : 'No',
              record.position, record.total_score, record.average_score,
              ...subjects.map((subject) => subjectMarks.get(subject) ?? ''),
              record.remarks
            ];
          })
        ];
      })();
    const csvCell = (value) => {
      let text = String(value ?? '');
      if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
      return `"${text.replace(/"/g, '""')}"`;
    };
    const content = rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
    const result = await dialog.showSaveDialog(BrowserWindow.fromWebContents(event.sender), {
      title: `Export academic ${type}`,
      defaultPath: `9as-academic-${type}-${new Date().toISOString().slice(0, 10)}.csv`,
      filters: [{ name: 'CSV spreadsheet', extensions: ['csv'] }]
    });
    if (result.canceled || !result.filePath) return null;
    await fs.writeFile(result.filePath, `\uFEFF${content}\r\n`, { encoding: 'utf8', mode: 0o600 });
    return { filePath: result.filePath };
  });

  register('finance:get', (event) => {
    requirePortal(event, 'finance');
    return store.getFinance(db);
  });
  register('finance:create-invoice', (event, input) => {
    requirePortal(event, 'finance');
    return store.createInvoice(db, input);
  });
  register('finance:record-payment', (event, input) => {
    requirePortal(event, 'finance');
    return store.recordPayment(db, input);
  });

  register('tutors:get', (event) => {
    const actor = requirePortal(event, 'tutors');
    return store.getTutorPortal(db, actor);
  });
  register('tutors:create-book', (event, input) => {
    const actor = requirePortal(event, 'tutors');
    return store.createTutorBook(db, actor, input);
  });
  register('tutors:set-book-status', (event, input) => {
    const actor = requirePortal(event, 'tutors');
    return store.setTutorBookStatus(db, actor, input);
  });
  register('tutors:get-book', (event, input) => {
    const actor = requirePortal(event, 'tutors');
    return store.getTutorBook(db, input.id, actor);
  });
  register('tutors:save-score', (event, input) => {
    const actor = requirePortal(event, 'tutors');
    return store.saveTutorScore(db, actor, input);
  });
  register('tutors:save-scores', (event, input) => {
    const actor = requirePortal(event, 'tutors');
    return store.saveTutorScores(db, actor, input);
  });

  register('users:list', (event) => {
    requirePortal(event, 'administrator');
    return store.getAdministratorData(db);
  });
  register('system-audit:list', (event) => {
    const actor = requireSuperAdmin(event, 'System audit logs');
    store.recordSystemAudit(db, {
      actor,
      portal: 'Administrator',
      action: 'Viewed system audit logs',
      entityType: 'Audit log',
      outcome: 'success',
      sourceChannel: 'system-audit:list'
    });
    return store.listSystemAudit(db);
  });
  register('users:create', (event, input) => {
    const actor = requirePortal(event, 'administrator');
    return store.createUser(db, actor, input);
  });
  register('users:update', (event, input) => {
    const actor = requirePortal(event, 'administrator');
    return store.updateUser(db, actor, input);
  });
  register('school:update-name', (event, input) => {
    requirePortal(event, 'administrator');
    return store.updateSchoolName(db, input);
  });
  register('school:save-class', (event, input) => {
    requirePortal(event, 'administrator');
    return store.saveSchoolClass(db, input);
  });

  register('license:export-request', async (event) => {
    requirePortal(event, 'administrator');
    const request = licenseService.createActivationRequest({
      schoolName: store.getBootstrapStatus(db).schoolName,
      appVersion: packageInfo.version
    });
    const result = await dialog.showSaveDialog(BrowserWindow.fromWebContents(event.sender), {
      title: 'Save 9As license activation request',
      defaultPath: `9as-license-request-${request.schoolName.replace(/[^a-z0-9-]+/gi, '-').toLowerCase()}.json`,
      filters: [{ name: 'JSON files', extensions: ['json'] }]
    });
    if (result.canceled || !result.filePath) return null;
    await fs.writeFile(result.filePath, `${JSON.stringify(request, null, 2)}\n`, { mode: 0o600 });
    return { filePath: result.filePath };
  });
  register('license:import', async (event) => {
    requirePortal(event, 'administrator');
    const result = await dialog.showOpenDialog(BrowserWindow.fromWebContents(event.sender), {
      title: 'Select a 9As license file',
      properties: ['openFile'],
      filters: [{ name: '9As license files', extensions: ['json'] }]
    });
    if (result.canceled || !result.filePaths[0]) return null;
    const licenseFile = await fs.stat(result.filePaths[0]);
    if (licenseFile.size > 32 * 1024) throw new Error('The license file is too large.');
    const license = await fs.readFile(result.filePaths[0], 'utf8');
    return licenseService.installLicense(license);
  });
  register('school:backup', async (event) => {
    requirePortal(event, 'administrator');
    const result = await dialog.showSaveDialog(BrowserWindow.fromWebContents(event.sender), {
      title: 'Back up 9As school database',
      defaultPath: `9as-school-backup-${new Date().toISOString().slice(0, 10)}.sqlite`,
      filters: [{ name: 'SQLite database', extensions: ['sqlite'] }]
    });
    if (result.canceled || !result.filePath) return null;
    if (path.resolve(result.filePath) === path.resolve(db.name)) {
      throw new Error('Choose a different file from the active school database.');
    }
    await db.backup(result.filePath);
    return { filePath: result.filePath };
  });
}

app.whenReady().then(() => {
  const userDataPath = app.getPath('userData');
  db = new Database(path.join(userDataPath, '9as.sqlite'));
  initializeDatabase(db);
  const canEncryptLicenseState = safeStorage.isEncryptionAvailable();
  if (!canEncryptLicenseState) {
    console.warn('OS-backed license-state encryption is unavailable; license-state tamper resistance is reduced.');
  }
  licenseService = createLicenseService({
    statePath: path.join(userDataPath, 'license-state.json'),
    encodeState: (state) => canEncryptLicenseState
      ? JSON.stringify({
        format: 'encrypted-v1',
        data: safeStorage.encryptString(JSON.stringify(state)).toString('base64')
      })
      : JSON.stringify({ format: 'plain-v1', state }),
    decodeState: (text) => {
      const saved = JSON.parse(text);
      if (saved?.format === 'plain-v1' && saved.state) return saved.state;
      if (saved?.format === 'encrypted-v1' && typeof saved.data === 'string') {
        return JSON.parse(safeStorage.decryptString(Buffer.from(saved.data, 'base64')));
      }
      throw new Error('Unsupported license-state format.');
    }
  });
  registerHandlers();
  const window = createWindow();
  window.webContents.once('did-finish-load', () => {
    setTimeout(async () => {
      try {
        const result = await checkForUpdate({
          statePath: path.join(userDataPath, 'update-check.json'),
          currentVersion: packageInfo.version
        });
        if (!result.update || window.isDestroyed()) return;
        const response = await dialog.showMessageBox(window, {
          type: 'info',
          title: '9As update available',
          message: `9As version ${result.update.version} is available.`,
          detail: `${result.update.releaseNotes ? `${result.update.releaseNotes}\n\n` : ''}The installer will open in your browser. Your school database stays outside the installation folder.`,
          buttons: ['Download update', 'Later'],
          defaultId: 1,
          cancelId: 1
        });
        if (response.response === 0) await shell.openExternal(result.update.downloadUrl);
      } catch (error) {
        console.warn('Unable to check for 9As updates:', error.message);
      }
    }, 3000);
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
}).catch((error) => {
  console.error('Unable to start 9As:', error);
  app.quit();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('before-quit', () => {
  if (db) {
    db.close();
    db = null;
  }
});
