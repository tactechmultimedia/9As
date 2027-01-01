(function () {
  const ui = window.NineAsUI;
  const bookTypes = {
    assessment: {
      label: 'Assessments',
      singular: 'Assessment book',
      components: [
        { name: 'CAT 1', max: 30 },
        { name: 'CAT 2', max: 30 },
        { name: 'Group work', max: 20 },
        { name: 'Project work', max: 20 }
      ]
    },
    exam: {
      label: 'Exams',
      singular: 'Examination book',
      components: [{ name: 'Examination', max: 100 }]
    },
    mock: {
      label: 'Mocks',
      singular: 'Mock book',
      components: [{ name: 'Mock', max: 100 }]
    }
  };
  const terms = ['First Term', 'Second Term', 'Third Term'];
  const state = {
    userId: null,
    view: 'dashboard',
    bookType: 'assessment',
    bookData: null,
    subjectId: null,
    search: ''
  };

  const dashboardIcons = {
    students: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
    teachers: '<path d="M3 21h18"/><path d="M5 21V7l8-4v18"/><path d="M19 21V11l-6-4"/><path d="M9 9v.01M9 12v.01M9 15v.01M9 18v.01"/>',
    assessments: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h8"/>',
    pending: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
    exams: '<path d="m9 12 2 2 4-4"/><path d="M12 22c4.97-2.54 8-6.02 8-11V5l-8-3-8 3v6c0 4.98 3.03 8.46 8 11Z"/>',
    mocks: '<path d="M9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>',
    documents: '<path d="M20 20a2 2 0 0 0 2-2V8l-6-6H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2Z"/><path d="M14 2v6h6M8 13h8M8 17h8"/>',
    audit: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>',
    reports: '<path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-5 5"/><path d="M19 14V9h-5"/>',
    settings: '<path d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z"/><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.7a8 8 0 0 1-1.6.9l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.6-.9l-1.7.7-1.4-2.4 1.4-1.1a7 7 0 0 1 0-1.9L6.1 12l1.4-2.4 1.7.7a8 8 0 0 1 1.6-.9l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.6.9l1.7-.7 1.4 2.4-1.4 1.1a7 7 0 0 1-.1 1.9Z"/>',
    help: '<circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01"/>'
  };

  function dashboardIcon(name) {
    return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"
      stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${dashboardIcons[name]}</svg>`;
  }

  function bookTitle(book) {
    const type = bookTypes[book.book_type];
    return `${type?.singular || 'Tutor book'}${book.book_type === 'mock' ? ` · ${book.mock_number}` : ''}`;
  }

  function assignedSubjects(user, className) {
    if (user?.role === 'super_admin') return null;
    if (user?.teachingAssignments) return user.teachingAssignments[className] || [];
    return user?.assignedClasses?.includes(className) ? user.assignedSubjects || [] : [];
  }

  function canUseSubject(user, className, subjectCode) {
    const assigned = assignedSubjects(user, className);
    return assigned === null || assigned.some((code) => code.toLocaleLowerCase() === subjectCode.toLocaleLowerCase());
  }

  function typeNav() {
    return `<nav class="tutor-type-nav" aria-label="Tutor books">
      <button class="${state.view === 'dashboard' ? 'active' : ''}" data-action="tutor-dashboard">Dashboard</button>
      ${Object.entries(bookTypes).map(([key, type]) => `<button class="${state.view === 'books' && state.bookType === key ? 'active' : ''}"
        data-action="tutor-books" data-type="${key}">${type.label}</button>`).join('')}
      <button class="${state.view === 'reports' ? 'active' : ''}" data-action="tutor-reports">Book progress</button>
    </nav>`;
  }

  function dashboard(data, env) {
    const now = new Date();
    const date = new Intl.DateTimeFormat('en-GH', {
      weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
    }).format(now);
    const time = new Intl.DateTimeFormat('en-GH', {
      hour: 'numeric', minute: '2-digit'
    }).format(now);
    const role = env.user?.role === 'super_admin' ? 'Super Admin' : env.user?.role === 'administrator' ? 'Administrator' : 'Teacher';
    const assignmentSummary = env.user?.role === 'super_admin' ? 'All classes and subjects'
      : Object.entries(env.user?.teachingAssignments || {}).map(([className, subjects]) =>
        `${className} (${subjects.join(', ') || 'no subjects'})`).join(' · ') || 'No classes assigned';
    const hasTutorAssignments = env.user?.role === 'super_admin'
      || Object.values(env.user?.teachingAssignments || {}).some((subjects) => subjects.length);
    const assessmentCount = data.books.filter((book) => book.book_type === 'assessment').length;
    const pendingCount = data.books.filter((book) => {
      if (book.status !== 'Open') return false;
      const subjectCount = data.subjects.filter((subject) =>
        (!subject.class_level || subject.class_level.toLocaleLowerCase() === book.class_name.toLocaleLowerCase())
        && canUseSubject(env.user, book.class_name, subject.code)).length;
      const expected = Number(book.student_count || 0) * subjectCount * bookTypes[book.book_type].components.length;
      return expected > Number(book.score_count || 0);
    }).length;
    const stats = [
      { key: 'students', label: 'Active Students', value: data.students.length, color: 'blue' },
      { key: 'teachers', label: 'Teachers',
        value: env.user?.role === 'super_admin' ? data.teacherCount ?? 0 : '—', color: 'green' },
      { key: 'assessments', label: 'Assessments', value: assessmentCount, color: 'orange' },
      { key: 'pending', label: 'Pending Tasks', value: pendingCount, color: 'purple' }
    ];
    const actions = [
      ...Object.entries(bookTypes).map(([key, type]) => ({
        action: 'tutor-books', type: key, icon: key === 'assessment' ? 'assessments' : key === 'exam' ? 'exams' : 'mocks',
        color: key === 'assessment' ? 'blue' : key === 'exam' ? 'green' : 'orange',
        title: type.label,
        description: env.user?.role === 'super_admin'
          ? `Create and manage ${type.label.toLowerCase()} by term and class.`
          : `Open ${type.label.toLowerCase()} books for your assigned classes and subjects.`,
        badge: role
      })),
      { action: 'tutor-documents', icon: 'documents', color: 'purple', title: 'Documents',
        description: 'Upload and manage school documents.', badge: role },
      ...(env.user?.role === 'super_admin' ? [{
        action: 'tutor-audit', icon: 'audit', color: 'red', title: 'Audit Logs',
        description: 'View security and activity logs.', badge: 'Admin Only'
      }] : []),
      { action: 'tutor-reports', icon: 'reports', color: 'teal', title: 'Reports',
        description: 'Review mark-entry progress across your books.', badge: role },
      { action: 'tutor-settings', icon: 'settings', color: 'pink', title: 'Settings',
        description: 'Manage your tutor preferences.', badge: role },
      { action: 'tutor-help', icon: 'help', color: 'indigo', title: 'Help & Support',
        description: 'Get assistance and guidance.', badge: 'Support' }
    ];
    const cards = actions.map((card) => `<button class="tutor-dashboard-action" type="button"
      data-action="${card.action}"${card.type ? ` data-type="${card.type}"` : ''}>
      <span class="tutor-dashboard-action-icon ${card.color}">${dashboardIcon(card.icon)}</span>
      <strong>${ui.escape(card.title)}</strong><small>${ui.escape(card.description)}</small>
      <span class="tutor-dashboard-badge ${card.badge === 'Admin Only' ? 'admin' : ''}">${ui.escape(card.badge)}</span>
      </button>`).join('');
    const statCards = stats.map((stat) => `<article class="tutor-dashboard-stat">
      <span class="tutor-dashboard-stat-icon ${stat.color}">${dashboardIcon(stat.key)}</span>
      <span><strong data-stat="${stat.key}">${stat.value}</strong><small>${ui.escape(stat.label)}</small></span>
      </article>`).join('');
    return `<section class="tutor-dashboard-welcome">
        <div class="tutor-dashboard-greeting"><span class="tutor-eyebrow">Teaching workspace</span>
          <h2>Welcome back, ${ui.escape(env.user?.name || role)}</h2>
          <p>Here's what's happening with your classes today.</p>
          <span class="tutor-role-badge">${ui.escape(role)}</span>
          <span class="tutor-assignment-summary">${ui.escape(assignmentSummary)}</span>
        </div><div class="tutor-dashboard-date"><span>${dashboardIcon('pending')}</span>
          <strong>${ui.escape(date)}</strong><small>${ui.escape(time)}</small></div>
      </section>
      ${hasTutorAssignments ? '' : `<div class="tutor-lock-note" role="status">Tutors access is enabled, but no class and subject assignments are available. Contact the Super Admin.</div>`}
      <section class="tutor-dashboard-stat-grid" aria-label="Tutor statistics">${statCards}</section>
      <div class="tutor-dashboard-section-heading"><h2><span>${dashboardIcon('reports')}</span>Quick Actions</h2>
        <p>Click any card to get started</p></div>
      <section class="tutor-dashboard-actions" aria-label="Tutor quick actions">${cards}
      </section>
      `;
  }

  function bookTable(books, canManage = false) {
    const rows = books.length ? books.map((book) => {
      const type = bookTypes[book.book_type];
      const search = [type?.label, book.mock_number, book.term, book.school_year, book.class_name].join(' ').toLowerCase();
      return `<tr data-search="${ui.escape(search)}">
        <td><strong>${ui.escape(bookTitle(book))}</strong></td>
        <td>${ui.escape(book.term)}<span class="subtext">${ui.escape(book.school_year)}</span></td>
        <td>${ui.escape(book.class_name)}</td><td>${book.student_count}</td><td>${book.score_count}</td>
        <td>${ui.badge(book.status)}</td><td><div class="row-actions">
          <button class="button small" data-action="tutor-book-open" data-id="${book.id}">Open class</button>
          ${canManage && book.status !== 'Archived' ? `<button class="button ${book.status === 'Open' ? 'secondary' : 'accent'} small"
            data-action="tutor-book-status" data-id="${book.id}" data-status="${book.status === 'Open' ? 'Closed' : 'Open'}">
            ${book.status === 'Open' ? 'Close book' : 'Reopen'}</button>
            <button class="button danger small" data-action="tutor-book-status" data-id="${book.id}" data-status="Archived">Archive</button>`
            : canManage ? `<button class="button accent small" data-action="tutor-book-status" data-id="${book.id}" data-status="Open">Restore</button>` : ''}
        </div></td></tr>`;
    }).join('') : ui.emptyRow(7, 'No books found', canManage
      ? 'Create a book to start recording marks.' : 'No books are available for your assigned classes.');
    return `<div class="table-wrap"><table><thead><tr><th>Book</th><th>Term / year</th><th>Class</th>
      <th>Students</th><th>Marks</th><th>Status</th><th>Actions</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  }

  function assessmentBookCards(books, canManage = false) {
    if (!books.length) {
      return `<div class="tutor-assessment-empty"><strong>No books found</strong><span>${canManage
        ? 'Create a book to start recording marks.' : 'No books are available for your assigned classes.'}</span></div>`;
    }
    return `<div class="tutor-assessment-book-grid">${books.map((book) => {
      const search = [book.term, book.school_year, book.class_name, book.status].join(' ').toLowerCase();
      const status = book.status.toLowerCase();
      const controls = `<button class="button tutor-assessment-open" data-action="tutor-book-open" data-id="${book.id}">Select Class</button>
        ${canManage && book.status !== 'Archived' ? `<button class="button secondary small"
          data-action="tutor-book-status" data-id="${book.id}" data-status="${book.status === 'Open' ? 'Closed' : 'Open'}">
          ${book.status === 'Open' ? 'Close book' : 'Reopen'}</button>
          <button class="button danger small" data-action="tutor-book-status" data-id="${book.id}" data-status="Archived">Archive</button>`
          : canManage ? `<button class="button accent small" data-action="tutor-book-status" data-id="${book.id}" data-status="Open">Restore</button>` : ''}`;
      return `<article class="tutor-assessment-book-card" data-search="${ui.escape(search)}">
        <div class="tutor-assessment-book-top"><span class="tutor-assessment-book-icon ${ui.escape(book.book_type)}" aria-hidden="true">
          ${book.book_type === 'assessment' ? 'AS' : book.book_type === 'exam' ? 'EX' : 'MK'}</span>
          <span class="tutor-assessment-book-status ${ui.escape(status)}">${ui.escape(book.status)}</span></div>
        <h4>${ui.escape(bookTitle(book))}</h4><p class="tutor-assessment-book-term">${ui.escape(book.term)} · ${ui.escape(book.school_year)}</p>
        <div class="tutor-assessment-book-meta">
          <span><small>Class</small><strong>${ui.escape(book.class_name)}</strong></span>
          <span><small>Students</small><strong>${book.student_count}</strong></span>
          <span><small>Marks entered</small><strong>${book.score_count}</strong></span>
        </div><div class="tutor-assessment-book-actions">${controls}</div></article>`;
    }).join('')}</div>`;
  }

  function createBookForm(data, env) {
    const type = bookTypes[state.bookType];
    if (env.user?.role !== 'super_admin') {
      return '<p class="muted">Only the Super Admin can create tutor books. Open an assigned class book to enter marks.</p>';
    }
    const classes = data.classes.length ? data.classes : [];
    if (!classes.length) return '<p class="muted">Add school classes in Administrator before creating tutor books.</p>';
    const mockOptions = [
      ...Array.from({ length: 20 }, (_, index) => ({ value: String(index + 1), label: `Mock ${index + 1}` })),
      { value: 'custom', label: 'Custom mock name' }
    ];
    return `<form data-form="tutor-book" data-portal="tutors">
      <input type="hidden" name="bookType" value="${ui.escape(state.bookType)}">
      <div class="form-grid">
        ${ui.selectField('Class', 'className', classes)}
        ${ui.textField('Academic year', 'schoolYear', new Date().getFullYear() + '/' + (new Date().getFullYear() + 1), { required: true })}
        ${ui.selectField('Term', 'term', terms)}
        ${state.bookType === 'mock' ? `<div class="field"><label for="mockNumber">Mock</label>
          <select id="mockNumber" name="mockNumber">${mockOptions.map(({ value, label }) =>
            `<option value="${ui.escape(value)}">${ui.escape(label)}</option>`).join('')}</select></div>
          <div class="field custom-mock-field" hidden><label for="customMockNumber">Custom mock name</label>
            <input id="customMockNumber" name="customMockNumber" type="text" maxlength="40"></div>` : ''}
      </div><div class="form-actions"><button class="button" type="submit">Create ${ui.escape(type.singular.toLowerCase())}</button></div>
    </form>`;
  }

  function booksPage(data, env) {
    const type = bookTypes[state.bookType];
    const books = data.books.filter((book) => book.book_type === state.bookType);
    const assessmentView = state.bookType === 'assessment';
    return `<div class="tutor-page-heading"><div><h3>${type.label}</h3>
        <p>${env.user?.role === 'super_admin'
          ? `Create and manage ${type.label.toLowerCase()} books by class and term.`
          : `Select a book for one of your assigned classes.`}</p></div>
        <span class="tutor-count-pill">${books.length} book${books.length === 1 ? '' : 's'}</span></div>
      ${env.user?.role === 'super_admin' ? `<section class="panel${assessmentView ? ' tutor-assessment-create' : ''}"><div class="panel-head"><div><h3>${assessmentView ? 'Create New Assessment Book' : `Create ${ui.escape(type.singular)}`}</h3>
          <p>Choose the year, term, and class for this book.</p></div>${assessmentView && env.user?.role === 'super_admin' ? '<span class="tutor-assessment-admin-badge">Super Admin</span>' : ''}</div>
        <div class="panel-body">${createBookForm(data, env)}</div></section>` : ''}
      <section class="panel${assessmentView ? ' tutor-assessment-books' : ''}"><div class="panel-head"><div><h3>${assessmentView ? 'All Assessment Books' : `${type.label} books`}</h3>
          <p>${books.length} book${books.length === 1 ? '' : 's'} recorded</p></div>
          <input class="search-input" data-filter="${assessmentView ? 'tutor-assessment-books' : 'tutor-books'}" placeholder="Search ${assessmentView ? 'books by term, year, or class' : 'books'}" aria-label="Search books"></div>
        ${assessmentBookCards(books, env.user?.role === 'super_admin')}
      </section>`;
  }

  function subjectPage(data, env) {
    const book = state.bookData?.book;
    if (!book) return '<section class="panel"><p class="muted">Choose a book to view its class subjects.</p></section>';
    const type = bookTypes[book.book_type];
    const studentIds = new Set(state.bookData.students.map((student) => student.id));
    const subjects = state.bookData.subjects.filter((subject) =>
      (!subject.class_level || subject.class_level.toLocaleLowerCase() === book.class_name.toLocaleLowerCase())
      && canUseSubject(env.user, book.class_name, subject.code));
    const cards = subjects.length ? subjects.map((subject) => {
      const count = state.bookData.scores.filter((score) =>
        score.subject_id === subject.id && studentIds.has(score.student_id)).length;
      const expected = state.bookData.students.length * type.components.length;
      const percent = expected ? Math.min(100, Math.round(count / expected * 100)) : 0;
      const search = `${subject.code} ${subject.name}`.toLowerCase();
      return `<button class="tutor-subject-card" data-action="tutor-subject-open" data-id="${subject.id}" data-search="${ui.escape(search)}">
        <span class="tutor-subject-code" aria-hidden="true">${ui.escape(subject.code.slice(0, 3))}</span>
        <span class="tutor-card-arrow" aria-hidden="true">›</span>
        <span class="tutor-subject-copy"><strong>${ui.escape(subject.name)}</strong>
          <small>${count} of ${expected} marks entered</small></span>
        <span class="tutor-progress"><span style="width:${percent}%"></span></span></button>`;
    }).join('') : '<div class="empty-state"><strong>No assigned subjects</strong>Ask the Administrator to assign subjects to your account.</div>';
    return `<div class="tutor-assessment-page-header"><div><h3>Select Subject</h3>
        <div class="tutor-assessment-context">
          <span class="book">${ui.escape(bookTitle(book))} · ${ui.escape(book.term)} · ${ui.escape(book.school_year)}</span>
          <span class="class">${ui.escape(book.class_name)}</span>
          <span>${state.bookData.students.length} active students</span>
        </div></div>
        <button class="button secondary" data-action="tutor-back-books">Back to ${type.label}</button></div>
      ${book.status === 'Open' || (book.status === 'Closed' && env.user?.role === 'super_admin') ? ''
      : `<div class="tutor-lock-note">${ui.escape(book.status)} book · Marks are read-only until this book is reopened.</div>`}
      <div class="tutor-assessment-search"><input class="search-input" data-filter="tutor-subjects" placeholder="Search subjects..." aria-label="Search subjects"></div>
      <section class="tutor-subject-grid">${cards}</section>`;
  }

  function scoreSheet(env) {
    const { book, students, scores } = state.bookData;
    const subject = state.bookData.subjects.find((item) => item.id === state.subjectId);
    if (!subject) return '<section class="panel"><p class="muted">Choose a subject to enter marks.</p></section>';
    const components = bookTypes[book.book_type].components;
    const canEdit = book.status === 'Open'
      || (book.status === 'Closed' && env.user?.role === 'super_admin');
    const scoreMap = new Map(scores.filter((score) => score.subject_id === subject.id)
      .map((score) => [`${score.student_id}:${score.component}`, score]));
    const progressCounts = { complete: 0, partial: 0, empty: 0 };
    const rows = students.length ? students.map((student, index) => {
      const marks = components.map(({ name }) => scoreMap.get(`${student.id}:${name}`));
      const filled = marks.filter(Boolean).length;
      const total = marks.reduce((sum, mark) => sum + (mark?.score || 0), 0);
      const classScore = book.book_type === 'assessment' ? Math.round(total / 2) : total;
      const progressState = filled === components.length ? 'complete' : filled ? 'partial' : 'empty';
      progressCounts[progressState]++;
      const cells = components.map(({ name, max }) => {
        const score = scoreMap.get(`${student.id}:${name}`);
        return `<td><input class="tutor-score-input" type="number" min="0" max="${max}" step="0.5"
          name="score_${student.id}_${name}" value="${score ? ui.escape(score.score) : ''}" data-score-input
          data-student-id="${student.id}" data-component="${ui.escape(name)}" data-max-score="${max}"
          ${!canEdit ? 'disabled' : ''}
          aria-label="${ui.escape(`${student.first_name} ${student.last_name} ${name}`)}"></td>`;
      }).join('');
      const search = [student.student_no, student.first_name, student.other_names, student.last_name].join(' ').toLowerCase();
      return `<tr data-search="${ui.escape(search)}" data-score-row>
        <td>${index + 1}</td><td><strong>${ui.escape([student.first_name, student.other_names, student.last_name].filter(Boolean).join(' '))}</strong>
          <span class="subtext">${ui.escape(student.student_no)}</span></td>${cells}
        ${book.book_type === 'assessment' ? `<td data-score-total>${total}</td><td data-class-score>${classScore}</td>` : ''}
        <td><span class="tutor-entry-status ${progressState}" data-score-progress data-state="${progressState}" role="status" aria-live="polite">
          ${progressState === 'complete' ? 'Completed' : progressState === 'partial' ? 'Partial' : 'Not Started'}</span></td></tr>`;
    }).join('') : ui.emptyRow(book.book_type === 'assessment' ? 9 : 4, 'No active students in this class',
      'Enroll students from the Admissions portal before entering marks.');
    const headers = components.map(({ name, max }) => `<th>${ui.escape(name)} <span class="subtext">/${max}</span></th>`).join('');
    const saveButton = canEdit && students.length
      ? '<div class="form-actions"><button class="button" type="submit">Save marks</button></div>'
      : canEdit ? '' : '<p class="tutor-lock-note">This book cannot be changed with your current access.</p>';
    const heading = book.book_type === 'assessment'
      ? `<div class="tutor-assessment-page-header"><div><h3>${ui.escape(book.class_name)} · ${ui.escape(subject.name)}</h3>
          <div class="tutor-assessment-context">
            <span class="book">${ui.escape(bookTitle(book))} · ${ui.escape(book.term)}</span>
            <span class="class">${ui.escape(book.class_name)}</span>
            <span class="subject">${ui.escape(subject.name)}</span>
            <span>${students.length} students</span>
          </div></div><button class="button secondary" data-action="tutor-back-subjects">Back to Subjects</button></div>`
      : `<div class="tutor-page-heading"><div><h3>${ui.escape(subject.name)} · ${ui.escape(book.class_name)}</h3>
          <p>${ui.escape(bookTitle(book))} · ${ui.escape(book.term)} ${ui.escape(book.school_year)}</p></div>
        <button class="button secondary" data-action="tutor-back-subjects">Back to subjects</button></div>
      `;
    return `${heading}
      <section class="panel${book.book_type === 'assessment' ? ' tutor-assessment-sheet' : ''}">
        <div class="panel-head tutor-assessment-table-title"><div><h3>${book.book_type === 'assessment' ? 'Assessment Scores' : `Enter marks`}</h3>
          <p>${students.length} active students · Maximum marks are shown in each column.</p></div>
          <span class="tutor-book-state ${ui.escape(canEdit ? 'open' : book.status.toLowerCase())}">
            ${ui.escape(book.status === 'Open' ? 'Open · Editable'
            : canEdit ? 'Closed · Super Admin editable' : `${book.status} · Read-only`)}</span>
          <input class="search-input" data-filter="tutor-students" placeholder="Search student name or index" aria-label="Search student name or index"></div>
        <form data-form="tutor-score-sheet" data-portal="tutors" data-book-id="${book.id}" data-subject-id="${subject.id}">
          <div class="table-wrap tutor-score-table${book.book_type === 'assessment' ? ' tutor-assessment-table-wrap' : ''}"><table><thead><tr><th>#</th><th>Student</th>${headers}
            ${book.book_type === 'assessment' ? '<th>Total / 100</th><th>Class score / 50</th>' : ''}
            <th>Entry status</th></tr></thead><tbody>${rows}</tbody></table></div>${saveButton}
        </form>
        ${book.book_type === 'assessment' ? `<div class="tutor-assessment-summary" aria-live="polite">
          <span class="complete"><strong data-score-count="complete">${progressCounts.complete}</strong> Completed</span>
          <span class="partial"><strong data-score-count="partial">${progressCounts.partial}</strong> Partial</span>
          <span class="empty"><strong data-score-count="empty">${progressCounts.empty}</strong> Not Started</span>
        </div>` : ''}
      </section>`;
  }

  function reportsPage(data, env) {
    const rows = data.books.map((book) => {
      const components = bookTypes[book.book_type].components.length;
      const subjectCount = data.subjects.filter((subject) =>
        (!subject.class_level || subject.class_level.toLocaleLowerCase() === book.class_name.toLocaleLowerCase())
        && canUseSubject(env.user, book.class_name, subject.code)).length;
      const expected = book.student_count * subjectCount * components;
      const progress = expected ? Math.min(100, Math.round(book.score_count / expected * 100)) : 0;
      return `<tr><td>${ui.escape(bookTitle(book))}</td><td>${ui.escape(book.class_name)}</td>
        <td>${ui.escape(book.term)} · ${ui.escape(book.school_year)}</td><td>${book.student_count}</td>
        <td>${book.score_count} / ${expected}</td><td><div class="tutor-report-progress"><span style="width:${progress}%"></span></div>${progress}%</td>
        <td><button class="button secondary small" data-action="tutor-book-open" data-id="${book.id}">Open book</button></td></tr>`;
    }).join('') || ui.emptyRow(7, 'No books to report', 'Create a book to track mark-entry progress.');
    return `<section class="panel"><div class="panel-head"><div><h3>Book progress</h3>
        <p>Progress is based on saved marks for assigned subjects and active students.</p></div></div>
      <div class="table-wrap"><table><thead><tr><th>Book</th><th>Class</th><th>Term / year</th><th>Students</th>
        <th>Marks entered</th><th>Progress</th><th>Actions</th></tr></thead><tbody>${rows}</tbody></table></div></section>`;
  }

  function render(data, env) {
    if (state.userId !== env.user?.id) {
      state.userId = env.user?.id ?? null;
      state.view = 'dashboard';
      state.bookType = 'assessment';
      state.bookData = null;
      state.subjectId = null;
      state.search = '';
    }
    let content;
    if (state.view === 'books') content = booksPage(data, env);
    else     if (state.view === 'subjects') content = subjectPage(data, env);
    else if (state.view === 'records') content = scoreSheet(env);
    else if (state.view === 'reports') content = reportsPage(data, env);
    else content = dashboard(data, env);
    return `${state.view === 'dashboard' ? '' : ui.heading('Tutors', 'Manage assessment books, exams, and mocks with a class-by-class subject workflow.')}
      ${state.view === 'dashboard' ? '' : typeNav()}${content}
      ${state.view === 'dashboard' ? '' : `<p class="portal-note">Assessment marks use CAT 1 / 30, CAT 2 / 30, Group work / 20, and Project work / 20.
        Exam and mock marks are out of 100. Closed books are read-only for teachers; the Super Admin can edit them.
        Archived books remain read-only.</p>`}`;
  }

  async function submit(form, values, env) {
    if (form.dataset.form === 'tutor-book') {
      if (values.bookType === 'mock' && values.mockNumber === 'custom') {
        values.mockNumber = values.customMockNumber;
      }
      delete values.customMockNumber;
      await env.call(window.nineAs.tutors.createBook, values);
      env.notify('Tutor book created.');
      await env.reload('tutors');
      return true;
    }
    if (form.dataset.form === 'tutor-score-sheet') {
      const scoreInputs = [...form.querySelectorAll('[data-score-input]')];
      const scores = scoreInputs.map((input) => ({
          studentId: Number(input.dataset.studentId),
          subjectId: Number(form.dataset.subjectId),
          component: input.dataset.component,
          score: input.value === '' ? null : Number(input.value),
          maxScore: Number(input.dataset.maxScore)
        }));
      if (!scoreInputs.length) throw new Error('There are no marks to save for this class.');
      const result = await env.call(window.nineAs.tutors.saveScores, { bookId: form.dataset.bookId, scores });
      env.notify(`Marks saved: ${result.saved} updated, ${result.cleared} cleared.`);
      state.bookData = await env.call(window.nineAs.tutors.getBook, { id: form.dataset.bookId });
      env.render();
      return true;
    }
    return false;
  }

  async function click(action, target, env) {
    if (action === 'tutor-dashboard') {
      state.view = 'dashboard';
      state.bookData = null;
      env.render();
      return true;
    }
    if (action === 'tutor-books') {
      state.bookType = target.dataset.type;
      if (!bookTypes[state.bookType]) throw new Error('Tutor book type is invalid.');
      state.view = 'books';
      state.bookData = null;
      env.render();
      return true;
    }
    if (action === 'tutor-reports') {
      state.view = 'reports';
      env.render();
      return true;
    }
    if (action === 'tutor-documents') {
      ui.openModal('Documents', '<p class="muted">Document storage is not available in the offline Tutors portal yet.</p>');
      return true;
    }
    if (action === 'tutor-settings') {
      ui.openModal('Tutor Settings', `<p class="muted">Tutor access and class-subject assignments are managed by the Super Admin.</p>
        <p class="muted">This offline edition does not have additional tutor preferences yet.</p>`);
      return true;
    }
    if (action === 'tutor-help') {
      ui.openModal('Help & Support', `<p>For help with 9As, contact Tac Tech Multimedia.</p>
        <p><strong>Contact Support: 0240 443 532</strong></p>`);
      return true;
    }
    if (action === 'tutor-audit') {
      if (env.user?.role !== 'super_admin') throw new Error('Only the Super Admin can view system audit logs.');
      const administrator = window.NineAsPortals.administrator;
      if (!administrator?.click) throw new Error('The system audit log view is unavailable.');
      return administrator.click('admin-open-audit', target, env);
    }
    if (action === 'tutor-back-books') {
      state.bookData = null;
      state.view = 'books';
      env.render();
      return true;
    }
    if (action === 'tutor-book-open') {
      state.bookData = await env.call(window.nineAs.tutors.getBook, { id: target.dataset.id });
      state.bookType = state.bookData.book.book_type;
      state.view = 'subjects';
      state.subjectId = null;
      env.render();
      return true;
    }
    if (action === 'tutor-subject-open') {
      const subjectId = Number(target.dataset.id);
      const subject = state.bookData?.subjects.find((item) => item.id === subjectId);
      if (!subject || !canUseSubject(env.user, state.bookData.book.class_name, subject.code)) {
        throw new Error('You are not assigned to this subject in this class.');
      }
      state.subjectId = subjectId;
      state.view = 'records';
      env.render();
      return true;
    }
    if (action === 'tutor-back-subjects') {
      state.view = 'subjects';
      env.render();
      return true;
    }
    if (action === 'tutor-book-status') {
      const status = target.dataset.status;
      if (status === 'Archived' && !window.confirm('Archive this book? Its recorded marks will be retained.')) return true;
      const book = await env.call(window.nineAs.tutors.setBookStatus, { id: target.dataset.id, status });
      env.notify(`Book ${status.toLowerCase()}.`);
      if (state.bookData?.book.id === book.id) {
        state.bookData = await env.call(window.nineAs.tutors.getBook, { id: book.id });
      }
      await env.reload('tutors');
      return true;
    }
    return false;
  }

  function change(event) {
    if (event.target.name !== 'mockNumber') return;
    const field = event.target.form?.elements.customMockNumber?.closest('.field');
    if (field) field.hidden = event.target.value !== 'custom';
  }

  function input(event) {
    const filter = event.target.closest('[data-filter="tutor-assessment-books"], [data-filter="tutor-subjects"]');
    if (filter) {
      const scope = filter.closest('.panel') || filter.parentElement?.parentElement;
      const items = scope?.querySelectorAll(filter.dataset.filter === 'tutor-assessment-books'
        ? '.tutor-assessment-book-card' : '.tutor-subject-card') || [];
      const query = filter.value.trim().toLowerCase();
      items.forEach((item) => { item.hidden = !item.dataset.search.includes(query); });
      return;
    }
    const input = event.target.closest('[data-score-input]');
    if (!input) return;
    const row = input.closest('[data-score-row]');
    if (!row) return;
    const marks = [...row.querySelectorAll('[data-score-input]')].filter((field) => field.value !== '');
    const total = marks.reduce((sum, field) => sum + Number(field.value), 0);
    const expected = row.querySelectorAll('[data-score-input]').length;
    const progress = row.querySelector('[data-score-progress]');
    const progressState = marks.length === expected ? 'complete' : marks.length ? 'partial' : 'empty';
    if (progress) {
      progress.dataset.state = progressState;
      progress.className = `tutor-entry-status ${progressState}`;
      progress.textContent = progressState === 'complete' ? 'Completed' : progressState === 'partial' ? 'Partial' : 'Not Started';
    }
    const totalCell = row.querySelector('[data-score-total]');
    const classCell = row.querySelector('[data-class-score]');
    if (totalCell) totalCell.textContent = String(total);
    if (classCell) classCell.textContent = String(Math.round(total / 2));
    const sheet = row.closest('.tutor-assessment-sheet');
    if (sheet) {
      const counts = { complete: 0, partial: 0, empty: 0 };
      sheet.querySelectorAll('[data-score-progress]').forEach((status) => { counts[status.dataset.state]++; });
      Object.entries(counts).forEach(([key, count]) => {
        const output = sheet.querySelector(`[data-score-count="${key}"]`);
        if (output) output.textContent = String(count);
      });
    }
  }

  window.NineAsPortals.tutors = Object.freeze({ render, submit, click, change, input });
})();
