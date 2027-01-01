const { contextBridge, ipcRenderer } = require('electron');

const invoke = (channel) => (...args) => ipcRenderer.invoke(channel, ...args);

contextBridge.exposeInMainWorld('nineAs', Object.freeze({
  bootstrapStatus: invoke('app:bootstrap-status'),
  licenseStatus: invoke('app:license-status'),
  schoolSetupData: invoke('app:school-setup-data'),
  schoolBranding: invoke('app:school-branding'),
  setupAdmin: invoke('auth:setup-admin'),
  login: invoke('auth:login'),
  logout: invoke('auth:logout'),
  currentUser: invoke('app:current-user'),
  dashboard: invoke('dashboard:get'),
  audit: Object.freeze({
    list: invoke('system-audit:list')
  }),
  saveSchoolLogos: invoke('school:save-logos'),
  saveSchoolProfile: invoke('school:save-profile'),
  exportLicenseRequest: invoke('license:export-request'),
  importLicense: invoke('license:import'),
  backupSchoolDatabase: invoke('school:backup'),
  saveSchoolClass: invoke('school:save-class'),
  admissions: Object.freeze({
    list: invoke('admissions:list'),
    listDeleted: invoke('admissions:list-deleted'),
    listAudit: invoke('admissions:list-audit'),
    saveStudent: invoke('admissions:save-student'),
    setStudentStatus: invoke('admissions:set-student-status'),
    setStudentDeleted: invoke('admissions:set-student-deleted'),
    importStudents: invoke('admissions:import-students'),
    changePassword: invoke('admissions:change-password'),
    exportReport: invoke('admissions:export-report'),
    exportTemplate: invoke('admissions:export-template')
  }),
  students: Object.freeze({
    list: invoke('students:list'),
    save: invoke('students:save'),
    setStatus: invoke('students:set-status'),
    setDeleted: invoke('students:set-deleted'),
    saveQuery: invoke('students:save-query'),
    deleteQuery: invoke('students:delete-query'),
    exportQuery: invoke('students:export-query'),
    exportStats: invoke('students:export-stats')
  }),
  academics: Object.freeze({
    get: invoke('academics:get'),
    importTutorScores: invoke('academics:import-tutor-scores'),
    saveTerm: invoke('academics:save-term'),
    saveSubject: invoke('academics:save-subject'),
    saveRecord: invoke('academics:save-record'),
    saveRecordSheets: invoke('academics:save-record-sheets'),
    importTutorExamScores: invoke('academics:import-tutor-exam-scores'),
    saveExamRecordSheets: invoke('academics:save-exam-record-sheets'),
    setRecordStatus: invoke('academics:set-record-status'),
    setRecordDeleted: invoke('academics:set-record-deleted'),
    setExamRecordStatus: invoke('academics:set-exam-record-status'),
    setExamRecordDeleted: invoke('academics:set-exam-record-deleted'),
    saveMocks: invoke('academics:save-mocks'),
    setMockStatus: invoke('academics:set-mock-status'),
    setMockDeleted: invoke('academics:set-mock-deleted'),
    export: invoke('academics:export')
  }),
  finance: Object.freeze({
    get: invoke('finance:get'),
    createInvoice: invoke('finance:create-invoice'),
    recordPayment: invoke('finance:record-payment')
  }),
  tutors: Object.freeze({
    get: invoke('tutors:get'),
    createBook: invoke('tutors:create-book'),
    setBookStatus: invoke('tutors:set-book-status'),
    getBook: invoke('tutors:get-book'),
    saveScore: invoke('tutors:save-score'),
    saveScores: invoke('tutors:save-scores')
  }),
  users: Object.freeze({
    list: invoke('users:list'),
    create: invoke('users:create'),
    update: invoke('users:update'),
    updateSchoolName: invoke('school:update-name')
  })
}));
