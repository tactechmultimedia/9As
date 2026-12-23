const path = require('node:path');
const { app, BrowserWindow, ipcMain } = require('electron');
const Database = require('better-sqlite3');
const { initializeDatabase } = require('./src/database');
const store = require('./src/store');

app.setName('9As');

let db;
const sessions = new Map();
const portalNames = new Set(['admissions', 'students', 'academics', 'finance', 'tutors', 'administrator']);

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

  window.loadFile(path.join(__dirname, 'index.html'));
  window.on('closed', () => sessions.delete(window.webContents.id));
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

function register(name, callback) {
  ipcMain.handle(name, async (event, ...args) => {
    try {
      return { ok: true, data: await callback(event, ...args) };
    } catch (error) {
      console.error(`IPC ${name}:`, error);
      return {
        ok: false,
        error: error instanceof Error ? error.message : 'The requested operation failed.'
      };
    }
  });
}

function registerHandlers() {
  register('app:bootstrap-status', () => store.getBootstrapStatus(db));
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

  register('admissions:list', (event) => {
    requirePortal(event, 'admissions');
    return { applications: store.listAdmissions(db), classes: store.getSchoolSetupData(db).classes };
  });
  register('admissions:save', (event, input) => {
    requirePortal(event, 'admissions');
    return store.saveAdmission(db, input);
  });
  register('admissions:set-status', (event, input) => {
    requirePortal(event, 'admissions');
    return store.setAdmissionStatus(db, input);
  });

  register('students:list', (event) => {
    requirePortal(event, 'students');
    return { students: store.listStudents(db), classes: store.getSchoolSetupData(db).classes };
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

  register('academics:get', (event) => {
    requirePortal(event, 'academics');
    return store.getAcademics(db);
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

  register('users:list', (event) => {
    requirePortal(event, 'administrator');
    return store.getAdministratorData(db);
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
}

app.whenReady().then(() => {
  db = new Database(path.join(app.getPath('userData'), '9as.sqlite'));
  initializeDatabase(db);
  registerHandlers();
  createWindow();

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
