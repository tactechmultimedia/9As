(function () {
  const ui = window.NineAsUI;
  const pageSize = 12;
  const titles = {
    dashboard: 'Admissions dashboard',
    applications: 'Applications',
    students: 'Student directory',
    reports: 'Admissions reports',
    deleted: 'Deleted records',
    import: 'Bulk import',
    audit: 'Audit log',
    backup: 'Database backup',
    settings: 'Account settings'
  };
  const state = {
    userId: null,
    view: 'dashboard',
    studentSearch: '',
    studentStatus: 'all',
    studentPage: 1,
    importRows: null,
    reportFilters: { className: '', gender: '', schoolYear: '', fromDate: '', toDate: '' }
  };

  const fullName = (record) => [record.first_name, record.other_names, record.last_name]
    .filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();

  function isAdmin(env) {
    return env.user?.role === 'super_admin';
  }

  function navButton(view, label) {
    return `<button type="button" class="admission-nav-button ${state.view === view ? 'active' : ''}"
      data-action="admissions-view" data-view="${view}">${label}</button>`;
  }

  function shell(content, env) {
    const adminTools = isAdmin(env) ? `
      <section class="admission-section">
        <h3>Administration</h3>
        <div class="admission-nav-grid">
          ${navButton('deleted', 'Deleted records')}
          ${navButton('import', 'Bulk import')}
          ${navButton('audit', 'Audit log')}
          ${navButton('backup', 'Database backup')}
        </div>
      </section>` : '';
    return `${ui.heading(titles[state.view] || 'Admissions', 'Manage applications, student records, and admission activity.')}
      <section class="admission-workspace">
        <nav class="admission-navigation" aria-label="Admissions workspace">
          <section class="admission-section">
            <h3>Admissions</h3>
            <div class="admission-nav-grid">
              ${navButton('dashboard', 'Dashboard')}
              ${navButton('applications', 'Applications')}
              ${navButton('students', 'Student directory')}
              ${navButton('reports', 'Reports')}
            </div>
          </section>
          ${adminTools}
          <section class="admission-section admission-account-nav">
            <h3>Account</h3><div class="admission-nav-grid">${navButton('settings', 'Account settings')}</div>
          </section>
        </nav>
        <div class="admission-screen">${content}</div>
      </section>`;
  }

  function dashboard(data, env) {
    const active = data.students.filter((student) => !student.deleted_at && student.status === 'Active').length;
    const inactive = data.students.filter((student) => !student.deleted_at && student.status === 'Inactive').length;
    const pending = data.applications.filter((application) => application.status === 'Pending').length;
    const archived = Number(data.archivedCount) || (data.archivedStudents || []).length;
    const cards = [
      ['Active students', active, 'Currently enrolled learners', 'students'],
      ['Pending applications', pending, 'Awaiting an admission decision', 'applications'],
      ['Inactive students', inactive, 'Learners marked inactive', 'students'],
      ['Archived records', archived, 'Records available for recovery', isAdmin(env) ? 'deleted' : 'students']
    ].filter((card) => card[0] !== 'Archived records' || isAdmin(env));
    return `<section class="admission-stats">${cards.map(([label, count, note, view]) => `
        <button class="admission-stat-card" data-action="admissions-view" data-view="${view}">
          <span>${label}</span><strong>${count}</strong><small>${note}</small>
        </button>`).join('')}</section>
      <section class="admission-action-grid">
        <button class="admission-action-card primary" data-action="new-admission">
          <strong>New application</strong><span>Register an applicant and capture family details.</span>
        </button>
        <button class="admission-action-card" data-action="new-student">
          <strong>Add student</strong><span>Create a student record directly in the directory.</span>
        </button>
        <button class="admission-action-card" data-action="admissions-view" data-view="applications">
          <strong>Review applications</strong><span>Accept, reject, or update pending applications.</span>
        </button>
        <button class="admission-action-card" data-action="admissions-view" data-view="reports">
          <strong>View reports</strong><span>Filter, print, and export student records.</span>
        </button>
      </section>
      <section class="panel admission-recent">
        <div class="panel-head"><div><h3>Recent applications</h3><p>${data.applications.length} recorded</p></div>
          <button class="button secondary small" data-action="admissions-view" data-view="applications">All applications</button></div>
        ${applicationTable(data.applications.slice(0, 6), env)}
      </section>`;
  }

  function applicationTable(applications, env) {
    const rows = applications.length ? applications.map((row) => {
      const name = `${row.first_name} ${row.other_names} ${row.last_name}`.replace(/\s+/g, ' ').trim();
      return `<tr data-search="${ui.escape([
        row.application_no, name, row.class_name, row.guardian_phone, row.parent_email
      ].join(' ').toLowerCase())}">
        <td><strong>${ui.escape(row.application_no)}</strong><span class="subtext">${ui.date(row.created_at)}</span></td>
        <td>${row.photo ? `<img class="record-photo" src="${row.photo}" alt="">` : '<span class="record-photo-placeholder">—</span>'}</td>
        <td>${ui.escape(name)}<span class="subtext">${ui.escape(row.gender || 'Gender not recorded')}</span></td>
        <td>${ui.escape(row.class_name)}</td><td>${ui.escape(row.guardian_name || '—')}
          <span class="subtext">${ui.escape(row.guardian_phone || '')}</span></td><td>${ui.badge(row.status)}</td>
        <td><div class="row-actions">
          ${row.status !== 'Accepted' ? `<button class="button secondary small" data-action="edit-admission" data-id="${row.id}">View / edit</button>`
            : '<span class="muted">Manage in student directory</span>'}
          ${row.status === 'Pending' ? `<button class="button small" data-action="admission-status" data-id="${row.id}" data-status="Accepted">Accept</button>
            <button class="button danger small" data-action="admission-status" data-id="${row.id}" data-status="Rejected">Reject</button>` : ''}
          ${row.status === 'Rejected' ? `<button class="button secondary small" data-action="admission-status" data-id="${row.id}" data-status="Pending">Reopen</button>` : ''}
          ${row.status === 'Accepted' ? '<span class="muted">Enrolled</span>' : ''}
        </div></td></tr>`;
    }).join('') : ui.emptyRow(7, 'No applications yet', 'Add an applicant to begin the admissions register.');
    return `<div class="table-wrap"><table><thead><tr><th>Application</th><th>Photo</th><th>Applicant</th>
      <th>Applying for</th><th>Guardian</th><th>Status</th><th>Actions</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  }

  function applications(data) {
    return `<div class="panel">
      <div class="panel-head"><div><h3>Applications</h3><p>${data.applications.length} application${data.applications.length === 1 ? '' : 's'} recorded</p></div>
        <div class="admission-toolbar"><input class="search-input" data-filter="applications" placeholder="Search applications" aria-label="Search applications">
          <button class="button accent" data-action="new-admission">+ New application</button></div></div>
      ${applicationTable(data.applications, data.env)}
    </div>`;
  }

  function studentCard(student) {
    const name = fullName(student);
    const search = [student.student_no, name, student.class_name, student.guardian_phone, student.parent_email]
      .join(' ').toLowerCase();
    return `<article class="admission-student-card" data-search="${ui.escape(search)}">
      <div class="admission-student-top">
        ${student.photo ? `<img class="admission-student-photo" src="${student.photo}" alt="">` : '<div class="admission-student-photo-placeholder">9A</div>'}
        <div><h3>${ui.escape(name)}</h3><span>${ui.escape(student.student_no)}</span>
          <div>${ui.badge(student.status)}</div></div>
      </div>
      <dl><div><dt>Class</dt><dd>${ui.escape(student.class_name)}</dd></div>
        <div><dt>Guardian</dt><dd>${ui.escape(student.guardian_name || '—')}</dd></div>
        <div><dt>Contact</dt><dd>${ui.escape(student.guardian_phone || '—')}</dd></div></dl>
      <div class="admission-card-actions">
        <button class="button secondary small" data-action="view-student" data-id="${student.id}">View profile</button>
        <button class="button secondary small" data-action="edit-student" data-id="${student.id}">Edit</button>
        <button class="button secondary small" data-action="student-status" data-id="${student.id}"
          data-status="${student.status === 'Active' ? 'Inactive' : 'Active'}">${student.status === 'Active' ? 'Set inactive' : 'Set active'}</button>
          <button class="button danger small" data-action="student-delete" data-id="${student.id}">Archive</button>
      </div></article>`;
  }

  function studentDirectory(data) {
    const query = state.studentSearch.trim().toLowerCase();
    const students = data.students.filter((student) => !student.deleted_at
      && (state.studentStatus === 'all' || student.status === state.studentStatus)
      && (!query || [student.student_no, fullName(student), student.class_name, student.guardian_phone, student.parent_email]
        .join(' ').toLowerCase().includes(query)));
    const pages = Math.max(1, Math.ceil(students.length / pageSize));
    state.studentPage = Math.min(state.studentPage, pages);
    const visible = students.slice((state.studentPage - 1) * pageSize, state.studentPage * pageSize);
    const cards = visible.length
      ? visible.map(studentCard).join('')
      : '<div class="empty-state"><strong>No matching students</strong>Change the filter or add a new learner.</div>';
    return `<section class="panel">
      <div class="panel-head"><div><h3>Student directory</h3><p>${students.length} matching student${students.length === 1 ? '' : 's'}</p></div>
        <div class="admission-toolbar">
          <input class="search-input" data-admission-search placeholder="Search name, student number, class, or contact" value="${ui.escape(state.studentSearch)}">
          <select class="search-input admission-status-select" data-student-status>
            ${[['all', 'All students'], ['Active', 'Active'], ['Inactive', 'Inactive']].map(([value, label]) =>
              `<option value="${value}" ${state.studentStatus === value ? 'selected' : ''}>${label}</option>`).join('')}
          </select>
          <button class="button accent" data-action="new-student">+ Add student</button>
        </div></div>
      <div class="admission-student-grid">${cards}</div>
      <div class="admission-pagination"><span>Page ${state.studentPage} of ${pages}</span>
        <div><button class="button secondary small" data-action="student-page" data-page-number="${Math.max(1, state.studentPage - 1)}" ${state.studentPage <= 1 ? 'disabled' : ''}>Previous</button>
          <button class="button secondary small" data-action="student-page" data-page-number="${Math.min(pages, state.studentPage + 1)}" ${state.studentPage >= pages ? 'disabled' : ''}>Next</button></div>
      </div>
    </section>`;
  }

  function reports(data) {
    const students = filterReport(data.students.filter((student) => !student.deleted_at));
    const classes = [...new Set(data.students.map((student) => student.class_name).filter(Boolean))].sort();
    const years = [...new Set(data.students.map((student) => student.school_year).filter(Boolean))].sort();
    const filters = state.reportFilters;
    const rows = students.length ? students.map((student) => `<tr><td>${ui.escape(student.student_no)}</td>
      <td>${ui.escape(fullName(student))}</td><td>${ui.escape(student.gender || '—')}</td><td>${ui.escape(student.class_name)}</td>
      <td>${ui.escape(student.school_year || '—')}</td><td>${ui.date(student.admission_date)}</td>
      <td>${ui.escape(student.guardian_phone || '—')}</td><td>${ui.badge(student.status)}</td></tr>`).join('')
      : ui.emptyRow(8, 'No students match these filters', 'Adjust the report filters and try again.');
    return `<section class="panel">
      <div class="panel-head"><div><h3>Student report</h3><p>${students.length} student record${students.length === 1 ? '' : 's'}</p></div>
        <div class="admission-toolbar"><button class="button secondary" data-action="print-report">Print</button>
          <button class="button" data-action="export-report">Export CSV</button></div></div>
      <div class="admission-report-filters">
        <label>Class<select data-report-filter="className"><option value="">All classes</option>
          ${classes.map((name) => `<option value="${ui.escape(name)}" ${filters.className === name ? 'selected' : ''}>${ui.escape(name)}</option>`).join('')}</select></label>
        <label>Gender<select data-report-filter="gender"><option value="">All</option>
          ${['Female', 'Male', 'Other'].map((value) => `<option ${filters.gender === value ? 'selected' : ''}>${value}</option>`).join('')}</select></label>
        <label>School year<select data-report-filter="schoolYear"><option value="">All years</option>
          ${years.map((value) => `<option value="${ui.escape(value)}" ${filters.schoolYear === value ? 'selected' : ''}>${ui.escape(value)}</option>`).join('')}</select></label>
        <label>From admission date<input type="date" data-report-filter="fromDate" value="${ui.escape(filters.fromDate)}"></label>
        <label>To admission date<input type="date" data-report-filter="toDate" value="${ui.escape(filters.toDate)}"></label>
      </div>
      <div class="table-wrap admission-report-table"><table><thead><tr><th>Student no.</th><th>Name</th><th>Gender</th><th>Class</th>
        <th>School year</th><th>Admission date</th><th>Guardian contact</th><th>Status</th></tr></thead><tbody>${rows}</tbody></table></div>
    </section>`;
  }

  function filterReport(students) {
    const filters = state.reportFilters;
    return students.filter((student) => (!filters.className || student.class_name === filters.className)
      && (!filters.gender || student.gender === filters.gender)
      && (!filters.schoolYear || student.school_year === filters.schoolYear)
      && (!filters.fromDate || student.admission_date >= filters.fromDate)
      && (!filters.toDate || student.admission_date <= filters.toDate));
  }

  function deletedRecords(data) {
    const students = data.archivedStudents;
    const cards = students.length ? students.map((student) => `<article class="admission-student-card">
      <div class="admission-student-top">${student.photo ? `<img class="admission-student-photo" src="${student.photo}" alt="">` : '<div class="admission-student-photo-placeholder">9A</div>'}
        <div><h3>${ui.escape(fullName(student))}</h3><span>${ui.escape(student.student_no)}</span></div></div>
      <p class="muted">Archived ${ui.date(student.deleted_at)} · ${ui.escape(student.class_name)}</p>
      <div class="admission-card-actions"><button class="button" data-action="restore-student" data-id="${student.id}">Restore record</button></div>
      </article>`).join('') : '<div class="empty-state"><strong>No deleted records</strong>Archived student records will appear here for recovery.</div>';
    return `<section class="panel"><div class="panel-head"><div><h3>Archived students</h3>
      <p>Records stay available to restore; permanent deletion is disabled to protect linked academic and finance history.</p></div></div>
      <div class="admission-student-grid">${cards}</div></section>`;
  }

  function auditLog(data) {
    const rows = data.audit.length ? data.audit.map((entry) => `<tr data-search="${ui.escape([
      entry.actor_name, entry.actor_email, entry.action, entry.details
    ].join(' ').toLowerCase())}">
      <td>${ui.date(entry.created_at)}<span class="subtext">${ui.escape(entry.created_at)}</span></td>
      <td><strong>${ui.escape(entry.action)}</strong><span class="subtext">${ui.escape(entry.details)}</span></td>
      <td>${ui.escape(entry.actor_name)}<span class="subtext">${ui.escape(entry.actor_email)}</span></td></tr>`).join('')
      : ui.emptyRow(3, 'No activity recorded yet', 'Admissions changes will be listed here.');
    return `<section class="panel"><div class="panel-head"><div><h3>Admissions activity</h3><p>Latest ${data.audit.length} recorded actions</p></div>
      <input class="search-input" data-filter="audit" placeholder="Filter by action or user"></div>
      <div class="table-wrap"><table><thead><tr><th>Time</th><th>Action and details</th><th>User</th></tr></thead><tbody>${rows}</tbody></table></div></section>`;
  }

  function importScreen() {
    return `<section class="panel admission-import-panel"><div class="panel-head"><div><h3>Import student records</h3>
        <p>Upload CSV or JSON data. Imports are validated together and either all save or none do.</p></div></div>
      <label class="admission-file-label">Choose a CSV or JSON file
        <input type="file" accept=".csv,.json,text/csv,application/json" data-import-file></label>
      <div class="admission-import-format"><strong>CSV columns</strong>
        <code>first_name,last_name,class,gender,date_of_birth,school_year,admission_date,guardian_name,guardian_phone,parent_email</code>
        <span>Also supports full_name, mother/father contacts, address, and other_names.</span></div>
      <div class="admission-import-preview" data-import-preview><span>No file selected.</span></div>
      <button class="button" data-action="import-confirm" disabled>Import valid rows</button>
      <button class="button secondary" data-action="import-template">Download CSV template</button>
      <p class="muted">Maximum 500 new students per import. Student numbers are generated automatically when omitted.</p>
    </section>`;
  }

  function backupScreen() {
    return `<section class="panel admission-backup-panel"><h3>Back up the school database</h3>
      <p>Save a consistent SQLite copy of this computer's school database to a location you choose.</p>
      <p class="muted">Keep backups in a secure location. They contain student, family, academic, and finance information.</p>
      <button class="button" data-action="admissions-backup">Choose backup location</button></section>`;
  }

  function accountSettings(env) {
    return `<section class="panel admission-settings-panel">
      <h3>My account</h3><dl class="admission-profile-details">
        <div><dt>Name</dt><dd>${ui.escape(env.user.name)}</dd></div>
        <div><dt>Email</dt><dd>${ui.escape(env.user.email)}</dd></div>
        <div><dt>Role</dt><dd>${ui.escape(env.user.role.replace('_', ' '))}</dd></div>
        <div><dt>Portal access</dt><dd>${ui.escape(env.user.role === 'super_admin' ? 'All portals' : env.user.permissions.join(', '))}</dd></div>
      </dl>
      <h3>Change password</h3><p>Confirm your current password before choosing a new one.</p>
      <form data-form="admission-password" data-portal="admissions"><div class="form-grid">
        ${ui.textField('Current password', 'currentPassword', '', { type: 'password', required: true })}
        ${ui.textField('New password (at least 10 characters)', 'newPassword', '', { type: 'password', required: true })}
        ${ui.textField('Confirm new password', 'confirmPassword', '', { type: 'password', required: true })}
      </div><div class="form-actions"><button class="button" type="submit">Update password</button></div></form>
    </section>`;
  }

  function formFields(data, record = {}) {
    const classes = data.classes.length ? data.classes : [
      'Nursery 1', 'Nursery 2', 'KG 1', 'KG 2', 'Basic 1', 'Basic 2', 'Basic 3',
      'Basic 4', 'Basic 5', 'Basic 6', 'JHS 1', 'JHS 2', 'JHS 3'
    ];
    return `<div class="form-grid">
      ${ui.imageField('Student photo', 'photo', record.photo || '', { full: true })}
      ${ui.textField('First name', 'firstName', record.first_name || '', { required: true, sanitize: 'person-name' })}
      ${ui.textField('Last name', 'lastName', record.last_name || '', { required: true, sanitize: 'person-name' })}
      ${ui.textField('Other names', 'otherNames', record.other_names || '', { sanitize: 'person-name' })}
      ${ui.selectField('Gender', 'gender', [{ value: '', label: 'Not specified' }, 'Female', 'Male', 'Other'], record.gender || '', false)}
      ${ui.textField('Date of birth', 'dateOfBirth', record.date_of_birth || '', { type: 'date' })}
      ${ui.selectField('Class', 'className', classes, record.class_name || '')}
      ${ui.textField('School year', 'schoolYear', record.school_year || '')}
      ${ui.textField('Admission date', 'admissionDate', record.admission_date || '', { type: 'date' })}
      ${ui.textField('Guardian name', 'guardianName', record.guardian_name || '', { sanitize: 'person-name' })}
      ${ui.textField('Guardian phone', 'guardianPhone', record.guardian_phone || '', { type: 'tel', sanitize: 'phone' })}
      ${ui.textField("Mother's name", 'motherName', record.mother_name || '', { sanitize: 'person-name' })}
      ${ui.textField("Mother's phone", 'motherPhone', record.mother_phone || '', { type: 'tel', sanitize: 'phone' })}
      ${ui.textField("Mother's residence", 'motherResidence', record.mother_residence || '')}
      ${ui.textField("Father's name", 'fatherName', record.father_name || '', { sanitize: 'person-name' })}
      ${ui.textField("Father's phone", 'fatherPhone', record.father_phone || '', { type: 'tel', sanitize: 'phone' })}
      ${ui.textField("Father's residence", 'fatherResidence', record.father_residence || '')}
      ${ui.textField('Parent email', 'parentEmail', record.parent_email || '', { type: 'email', full: true })}
      <div class="field full"><label for="admission-address">Address</label>
        <textarea id="admission-address" name="address">${ui.escape(record.address || '')}</textarea></div>
    </div>`;
  }

  function openAdmission(env, record) {
    const editing = Boolean(record);
    const formData = {
      ...record,
      first_name: record?.first_name,
      last_name: record?.last_name,
      other_names: record?.other_names
    };
    ui.openModal(editing ? `Application ${record.application_no}` : 'New admission application',
      `<form data-form="admission-save" data-portal="admissions">
        <input type="hidden" name="id" value="${editing ? record.id : ''}">
        <input type="hidden" name="applicationNo" value="${ui.escape(record?.application_no || '')}">
        ${formFields(env.data, formData)}
        <div class="form-actions"><button type="button" class="button secondary" data-action="close-modal">Cancel</button>
          <button class="button" type="submit">${editing ? 'Save changes' : 'Save application'}</button></div>
      </form>`, true);
  }

  function openStudentForm(env, student) {
    ui.openModal(student ? `Edit ${fullName(student)}` : 'Add student',
      `<form data-form="student-save" data-portal="admissions">
        <input type="hidden" name="id" value="${student?.id || ''}">
        <input type="hidden" name="studentNo" value="${ui.escape(student?.student_no || '')}">
        ${formFields(env.data, student || {})}
        ${student ? ui.selectField('Student status', 'status', ['Active', 'Inactive', 'Complete'], student.status) : ''}
        <div class="form-actions"><button type="button" class="button secondary" data-action="close-modal">Cancel</button>
          <button class="button" type="submit">${student ? 'Save changes' : 'Add student'}</button></div>
      </form>`, true);
  }

  function openStudentProfile(student, env) {
    const detail = (label, value) => `<div><dt>${label}</dt><dd>${ui.escape(value || '—')}</dd></div>`;
    ui.openModal('Student profile', `<div class="admission-profile">
      ${student.photo ? `<img class="admission-profile-photo" src="${student.photo}" alt="${ui.escape(fullName(student))}">`
        : '<div class="admission-profile-photo-placeholder">9As</div>'}
      <div><h3>${ui.escape(fullName(student))}</h3><p>${ui.escape(student.student_no)} · ${ui.escape(student.class_name)}</p>
        ${ui.badge(student.status)}</div></div>
      <dl class="admission-profile-details">
        ${detail('Gender', student.gender)}${detail('Date of birth', ui.date(student.date_of_birth))}
        ${detail('School year', student.school_year)}${detail('Admission date', ui.date(student.admission_date))}
        ${detail('Guardian', student.guardian_name)}${detail('Guardian phone', student.guardian_phone)}
        ${detail("Mother's name", student.mother_name)}${detail("Mother's phone", student.mother_phone)}
        ${detail("Mother's residence", student.mother_residence)}${detail("Father's name", student.father_name)}
        ${detail("Father's phone", student.father_phone)}${detail("Father's residence", student.father_residence)}
        ${detail('Parent email', student.parent_email)}${detail('Address', student.address)}
      </dl><div class="form-actions"><button class="button secondary" data-action="print-profile">Print</button>
        <button class="button secondary" data-action="edit-student" data-id="${student.id}">Edit profile</button>
        <button class="button" data-action="close-modal">Close</button></div>`, true);
  }

  function render(data, env) {
    if (state.userId !== env.user?.id) {
      state.userId = env.user?.id ?? null;
      state.view = 'dashboard';
      state.studentSearch = '';
      state.studentStatus = 'all';
      state.studentPage = 1;
      state.importRows = null;
      state.reportFilters = { className: '', gender: '', schoolYear: '', fromDate: '', toDate: '' };
    }
    if (['deleted', 'import', 'audit', 'backup'].includes(state.view) && !isAdmin(env)) {
      state.view = 'dashboard';
      state.importRows = null;
    }
    state.data = data;
    state.env = env;
    let content;
    switch (state.view) {
      case 'applications': content = applications({ ...data, env }); break;
      case 'students': content = studentDirectory(data); break;
      case 'reports': content = reports(data); break;
      case 'deleted': content = deletedRecords(data); break;
      case 'import': content = importScreen(); break;
      case 'audit': content = auditLog(data); break;
      case 'backup': content = backupScreen(); break;
      case 'settings': content = accountSettings(env); break;
      default: state.view = 'dashboard'; content = dashboard(data, env);
    }
    return shell(content, env);
  }

  function parseCsv(text) {
    const rows = [];
    let row = [];
    let cell = '';
    let quoted = false;
    for (let index = 0; index < text.length; index += 1) {
      const character = text[index];
      if (quoted && character === '"' && text[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else if (character === '"') {
        quoted = !quoted;
      } else if (!quoted && character === ',') {
        row.push(cell);
        cell = '';
      } else if (!quoted && (character === '\n' || character === '\r')) {
        if (character === '\r' && text[index + 1] === '\n') index += 1;
        row.push(cell);
        if (row.some((value) => value.trim())) rows.push(row);
        row = [];
        cell = '';
      } else {
        cell += character;
      }
    }
    if (quoted) throw new Error('The CSV file contains an unclosed quoted field.');
    row.push(cell);
    if (row.some((value) => value.trim())) rows.push(row);
    if (rows.length < 2) throw new Error('The file must include a header and at least one student row.');
    const headers = rows.shift().map((header) => header.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, ''));
    return rows.map((cells) => Object.fromEntries(headers.map((header, index) => [header, (cells[index] || '').trim()])));
  }

  function mapImportRow(row) {
    const value = (...keys) => {
      for (const key of keys) if (row[key] !== undefined && row[key] !== '') return row[key];
      return '';
    };
    let firstName = value('first_name', 'firstName');
    let lastName = value('last_name', 'lastName');
    let otherNames = value('other_names', 'otherNames');
    if (!firstName || !lastName) {
      const parts = value('full_name', 'name').trim().split(/\s+/).filter(Boolean);
      if (!firstName) firstName = parts.shift() || '';
      if (!lastName) lastName = parts.pop() || '';
      if (!otherNames) otherNames = parts.join(' ');
    }
    return {
      firstName,
      lastName,
      otherNames,
      className: value('class_name', 'className', 'class', 'applying_for'),
      gender: value('gender'),
      dateOfBirth: value('date_of_birth', 'dateOfBirth'),
      schoolYear: value('school_year', 'schoolYear', 'year'),
      admissionDate: value('admission_date', 'admissionDate'),
      guardianName: value('guardian_name', 'guardianName'),
      guardianPhone: value('guardian_phone', 'guardian_contact', 'guardianPhone'),
      motherName: value('mother_name', 'motherName'),
      motherPhone: value('mother_phone', 'mother_contact', 'motherPhone'),
      motherResidence: value('mother_residence', 'motherResidence'),
      fatherName: value('father_name', 'fatherName'),
      fatherPhone: value('father_phone', 'father_contact', 'fatherPhone'),
      fatherResidence: value('father_residence', 'fatherResidence'),
      parentEmail: value('parent_email', 'parentEmail', 'email'),
      address: value('address')
    };
  }

  function parseImport(text, isJson) {
    const parsed = isJson ? JSON.parse(text) : parseCsv(text);
    const rows = Array.isArray(parsed) ? parsed : parsed?.students;
    if (!Array.isArray(rows) || !rows.length) throw new Error('The file does not contain a student list.');
    if (rows.length > 500) throw new Error('Choose a file containing no more than 500 students.');
    return rows.map((row) => mapImportRow(row));
  }

  async function submit(form, values, env) {
    if (form.dataset.form === 'admission-save') {
      values.photo = await env.readImage(form.elements.photo.files[0]);
      await env.call(window.nineAs.admissions.save, values);
      env.closeModal();
      env.notify(values.id ? 'Application updated.' : 'Admission application saved.');
      await env.reload('admissions');
      return true;
    }
    if (form.dataset.form === 'student-save') {
      values.photo = await env.readImage(form.elements.photo.files[0]);
      await env.call(window.nineAs.admissions.saveStudent, values);
      env.closeModal();
      env.notify(values.id ? 'Student profile updated.' : 'Student record added.');
      await env.reload('admissions');
      return true;
    }
    if (form.dataset.form === 'admission-password') {
      await env.call(window.nineAs.admissions.changePassword, values);
      form.reset();
      env.notify('Your password has been updated.');
      return true;
    }
    return false;
  }

  function change(event, env) {
    const status = event.target.closest('[data-student-status]');
    if (status) {
      state.studentStatus = status.value;
      state.studentPage = 1;
      env.render();
      return;
    }
    const reportFilter = event.target.closest('[data-report-filter]');
    if (reportFilter) {
      state.reportFilters[reportFilter.dataset.reportFilter] = reportFilter.value;
      env.render();
      return;
    }
    const file = event.target.closest('[data-import-file]');
    if (!file) return;
    const selected = file.files?.[0];
    if (!selected) return;
    if (selected.size > 5 * 1024 * 1024) {
      state.importRows = null;
      const preview = document.querySelector('[data-import-preview]');
      if (preview) preview.innerHTML = '<span class="admission-import-error">Import files must be smaller than 5 MB.</span>';
      const button = document.querySelector('[data-action="import-confirm"]');
      if (button) button.disabled = true;
      env.notify('Import files must be smaller than 5 MB.', 'error');
      return;
    }
    selected.text().then((text) => {
      state.importRows = parseImport(text, selected.name.toLowerCase().endsWith('.json'));
      const preview = document.querySelector('[data-import-preview]');
      const sample = state.importRows.slice(0, 5).map((student) => `<tr>
        <td>${ui.escape(student.firstName)}</td><td>${ui.escape(student.lastName)}</td>
        <td>${ui.escape(student.className)}</td><td>${ui.escape(student.gender || '—')}</td></tr>`).join('');
      if (preview) preview.innerHTML = `<strong>${state.importRows.length} rows ready; showing up to 5</strong>
        <div class="table-wrap"><table><thead><tr><th>First name</th><th>Last name</th><th>Class</th><th>Gender</th></tr></thead>
          <tbody>${sample}</tbody></table></div>`;
      const button = document.querySelector('[data-action="import-confirm"]');
      if (button) button.disabled = false;
    }).catch((error) => {
      state.importRows = null;
      const preview = document.querySelector('[data-import-preview]');
      if (preview) preview.innerHTML = `<span class="admission-import-error">${ui.escape(error.message)}</span>`;
      const button = document.querySelector('[data-action="import-confirm"]');
      if (button) button.disabled = true;
    });
  }

  function input(event, env) {
    const search = event.target.closest('[data-admission-search]');
    if (!search) return;
    state.studentSearch = search.value;
    const cursor = search.selectionStart;
    env.render();
    const replacement = document.querySelector('[data-admission-search]');
    replacement?.focus();
    if (replacement && cursor !== null) replacement.setSelectionRange(cursor, cursor);
  }

  async function click(action, target, env) {
    if (action === 'admissions-view') {
      const view = target.dataset.view;
      if (['deleted', 'import', 'audit', 'backup'].includes(view) && !isAdmin(env)) {
        throw new Error('These Admissions administration tools are restricted to the Super Admin.');
      }
      if (view === 'deleted') env.data.archivedStudents = await env.call(window.nineAs.admissions.listDeleted);
      if (view === 'audit') env.data.audit = await env.call(window.nineAs.admissions.listAudit);
      state.view = view;
      state.studentPage = 1;
      env.render();
      return true;
    }
    if (action === 'new-admission') {
      openAdmission(env);
      return true;
    }
    if (action === 'edit-admission') {
      const record = env.data.applications.find((application) => application.id === Number(target.dataset.id));
      if (!record) throw new Error('Application was not found.');
      openAdmission(env, record);
      return true;
    }
    if (action === 'admission-status') {
      if (target.dataset.status === 'Accepted' && !window.confirm('Accept this application and create a student record?')) return true;
      await env.call(window.nineAs.admissions.setStatus, { id: target.dataset.id, status: target.dataset.status });
      env.notify(target.dataset.status === 'Accepted' ? 'Application accepted and student enrolled.' : `Application ${target.dataset.status.toLowerCase()}.`);
      await env.reload('admissions');
      return true;
    }
    if (action === 'new-student') {
      openStudentForm(env);
      return true;
    }
    if (action === 'view-student' || action === 'edit-student') {
      const student = env.data.students.find((record) => record.id === Number(target.dataset.id));
      if (!student) throw new Error('Student was not found.');
      if (action === 'view-student') openStudentProfile(student, env);
      else {
        env.closeModal();
        openStudentForm(env, student);
      }
      return true;
    }
    if (action === 'student-page') {
      state.studentPage = Number(target.dataset.pageNumber);
      env.render();
      return true;
    }
    if (action === 'student-status') {
      await env.call(window.nineAs.admissions.setStudentStatus, {
        id: target.dataset.id, status: target.dataset.status
      });
      env.notify('Student status updated.');
      await env.reload('admissions');
      return true;
    }
    if (action === 'student-delete' || action === 'restore-student') {
      const deleted = action === 'student-delete';
      if (deleted && !window.confirm('Archive this student record? It can be restored later.')) return true;
      await env.call(window.nineAs.admissions.setStudentDeleted, { id: target.dataset.id, deleted });
      env.notify(deleted ? 'Student record archived.' : 'Student record restored.');
      await env.reload('admissions');
      if (!deleted && state.view === 'deleted') {
        env.data.archivedStudents = await env.call(window.nineAs.admissions.listDeleted);
        env.render();
      }
      return true;
    }
    if (action === 'import-confirm') {
      if (!state.importRows?.length) throw new Error('Choose and preview a valid import file first.');
      await env.call(window.nineAs.admissions.importStudents, { students: state.importRows });
      const count = state.importRows.length;
      state.importRows = null;
      env.notify(`${count} student record${count === 1 ? '' : 's'} imported.`);
      await env.reload('admissions');
      return true;
    }
    if (action === 'import-template') {
      const result = await env.call(window.nineAs.admissions.exportTemplate);
      if (result) env.notify(`Import template saved to ${result.filePath}.`);
      return true;
    }
    if (action === 'export-report') {
      const result = await env.call(window.nineAs.admissions.exportReport, state.reportFilters);
      if (result) env.notify(`Student report exported (${result.count} records).`);
      return true;
    }
    if (action === 'print-report' || action === 'print-profile') {
      window.print();
      return true;
    }
    if (action === 'admissions-backup') {
      const result = await env.call(window.nineAs.backupSchoolDatabase);
      if (result) env.notify(`Database backup saved to ${result.filePath}.`);
      return true;
    }
    return false;
  }

  window.NineAsPortals.admissions = Object.freeze({ render, submit, click, change, input });
})();
