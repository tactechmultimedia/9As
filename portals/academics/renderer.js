(function () {
  const ui = window.NineAsUI;
  const grades = window.NineAsGrades;
  let activeView = 'dashboard';
  let recordView = 'all';
  let examView = 'all';
  let mockView = 'results';
  let recordFilters = { className: '', schoolYear: '', term: '', status: '', searchTerm: '' };
  let examFilters = { className: '', schoolYear: '', term: '', status: '', searchTerm: '' };
  let mockFilters = { className: '', academicYear: '', term: '', mock: '', published: '', searchTerm: '' };

  const defaultSubjects = {
    preschool: ['Language and Literacy', 'Numeracy', 'Environmental Studies', 'Creative Arts', 'Religious and Moral Education', 'Physical Education'],
    basic: ['English Language', 'Mathematics', 'Science', 'Our World Our People', 'Computing', 'Religious and Moral Education', 'Ghanaian Language', 'Creative Arts', 'Physical Education'],
    jhs: ['English Language', 'Mathematics', 'Science', 'Social Studies', 'Computing', 'Religious and Moral Education', 'Ghanaian Language', 'Career Technology', 'French']
  };
  const defaultTerms = ['Term 1', 'Term 2', 'Term 3'];

  function fullName(record) {
    return [record.first_name, record.other_names, record.last_name].filter(Boolean).join(' ');
  }

  function currentAcademicYear() {
    const now = new Date();
    const year = now.getMonth() < 8 ? now.getFullYear() - 1 : now.getFullYear();
    return `${year}/${year + 1}`;
  }

  function academicYears(data) {
    return [...new Set([
      currentAcademicYear(),
      ...data.terms.map((term) => term.school_year),
      ...data.recordSheets.map((record) => record.school_year),
      ...(data.examRecordSheets || []).map((record) => record.school_year),
      ...data.mockRecords.map((record) => record.academic_year)
    ].filter(Boolean))].sort((a, b) => b.localeCompare(a));
  }

  function termNames(data) {
    return [...new Set([...defaultTerms, ...data.terms.map((term) => term.name)].filter(Boolean))];
  }

  function schoolClasses(data) {
    return [...new Set([...(data.classes || []), ...data.students.map((student) => student.class_name)].filter(Boolean))]
      .sort((a, b) => a.localeCompare(b));
  }

  function isJhs(className) {
    return /^(jhs\s*[1-3]|b[7-9]|basic\s*[7-9])$/i.test(String(className || '').trim());
  }

  function subjectsForClass(data, className) {
    const configured = data.subjects.filter((subject) => !subject.class_level
      || subject.class_level.toLowerCase() === className.toLowerCase());
    const names = configured.map((subject) => subject.name);
    const system = grades.getAcademicGradeSystem(className);
    const source = names.length ? names : defaultSubjects[system];
    return [...new Set(source)].sort((a, b) => a.localeCompare(b));
  }

  function choices(values, emptyLabel = '') {
    return [
      ...(emptyLabel ? [{ value: '', label: emptyLabel }] : []),
      ...values.map((value) => typeof value === 'string' ? { value, label: value } : value)
    ];
  }

  function filterForm(type, data) {
    const isRecords = type === 'record';
    const filters = isRecords ? recordFilters : mockFilters;
    const classes = schoolClasses(data);
    const years = academicYears(data);
    const terms = termNames(data);
    const classValues = isRecords ? classes : classes.filter(isJhs);
    const yearKey = isRecords ? 'schoolYear' : 'academicYear';
    return `<form class="academic-filter-grid" data-form="${isRecords ? 'record-filter' : 'mock-filter'}">
      ${ui.selectField('Class', 'className', choices(classValues, 'All classes'), filters.className, false)}
      ${ui.selectField('School year', yearKey, choices(years, 'All years'), filters[yearKey], false)}
      ${ui.selectField('Term', 'term', choices(terms, 'All terms'), filters.term, false)}
      ${isRecords
        ? ui.selectField('Status', 'status', choices(['draft', 'published'], 'All statuses'), filters.status, false)
        : ui.selectField('Mock', 'mock', choices([...new Set(data.mockRecords.map((record) => record.custom_name || `Mock ${record.mock_number}`))], 'All mocks'), filters.mock, false)}
      ${isRecords ? '' : ui.selectField('Publishing', 'published', choices([{ value: '1', label: 'Published' }, { value: '0', label: 'Draft' }], 'All statuses'), filters.published, false)}
      ${ui.textField('Search', 'searchTerm', filters.searchTerm, { placeholder: 'Student name or ID' })}
      <div class="academic-filter-actions"><button class="button small" type="submit">Apply filters</button>
        <button class="button secondary small" type="button" data-action="${isRecords ? 'reset-record-filters' : 'reset-mock-filters'}">Clear</button></div>
    </form>`;
  }

  function recordMatches(record, includeDeleted = false) {
    if (Boolean(record.deleted_at) !== includeDeleted) return false;
    if (recordFilters.className && record.class_name !== recordFilters.className) return false;
    if (recordFilters.schoolYear && record.school_year !== recordFilters.schoolYear) return false;
    if (recordFilters.term && record.term_name !== recordFilters.term) return false;
    if (recordFilters.status && record.status !== recordFilters.status) return false;
    const query = recordFilters.searchTerm.trim().toLowerCase();
    return !query || `${record.student_no} ${fullName(record)} ${record.class_name} ${record.term_name} ${record.school_year}`
      .toLowerCase().includes(query);
  }

  function examMatches(record, includeDeleted = false) {
    if (Boolean(record.deleted_at) !== includeDeleted) return false;
    if (examFilters.className && record.class_name !== examFilters.className) return false;
    if (examFilters.schoolYear && record.school_year !== examFilters.schoolYear) return false;
    if (examFilters.term && record.term_name !== examFilters.term) return false;
    if (examFilters.status && record.status !== examFilters.status) return false;
    const query = examFilters.searchTerm.trim().toLowerCase();
    return !query || `${record.student_no} ${fullName(record)} ${record.class_name} ${record.term_name} ${record.school_year}`
      .toLowerCase().includes(query);
  }

  function examFilterForm(data) {
    const classes = schoolClasses(data);
    const years = academicYears(data);
    const terms = termNames(data);
    return `<form class="academic-filter-grid" data-form="exam-filter">
      ${ui.selectField('Class', 'className', choices(classes, 'All classes'), examFilters.className, false)}
      ${ui.selectField('School year', 'schoolYear', choices(years, 'All years'), examFilters.schoolYear, false)}
      ${ui.selectField('Term', 'term', choices(terms, 'All terms'), examFilters.term, false)}
      ${ui.selectField('Status', 'status', choices(['draft', 'published'], 'All statuses'), examFilters.status, false)}
      ${ui.textField('Search', 'searchTerm', examFilters.searchTerm, { placeholder: 'Student name or ID' })}
      <div class="academic-filter-actions"><button class="button small" type="submit">Apply filters</button>
        <button class="button secondary small" type="button" data-action="reset-exam-filters">Clear</button></div>
    </form>`;
  }

  function mockMatches(record, includeDeleted = false) {
    if (Boolean(record.deleted_at) !== includeDeleted) return false;
    if (mockFilters.className && record.class_name !== mockFilters.className) return false;
    if (mockFilters.academicYear && record.academic_year !== mockFilters.academicYear) return false;
    if (mockFilters.term && record.term !== mockFilters.term) return false;
    const label = record.custom_name || `Mock ${record.mock_number}`;
    if (mockFilters.mock && label !== mockFilters.mock) return false;
    if (mockFilters.published && String(Number(record.published)) !== mockFilters.published) return false;
    const query = mockFilters.searchTerm.trim().toLowerCase();
    return !query || `${record.student_no} ${fullName(record)} ${record.class_name} ${label} ${record.term} ${record.academic_year}`
      .toLowerCase().includes(query);
  }

  function academicRows(records, { deleted = false, reportCards = false } = {}) {
    if (!records.length) return ui.emptyRow(8, deleted ? 'No deleted academic records' : 'No academic records found',
      'Adjust the filters or add a new class results batch.');
    return records.map((record) => `<tr>
      <td><strong>${ui.escape(record.student_no)}</strong><span class="subtext">${ui.escape(fullName(record))}</span></td>
      <td>${ui.escape(record.class_name)}</td><td>${ui.escape(record.term_name)} ${ui.escape(record.school_year)}</td>
      <td>${record.subjects.length}</td><td><strong>${record.totalScore}</strong> / ${record.maximumScore}
        <span class="subtext">${record.averageScore}%</span></td>
      <td>${record.position ? `${ordinal(record.position)} / ${record.totalStudents}` : '—'}</td>
      <td>${ui.badge(record.status)}</td>
      <td class="row-actions">
        <button class="button secondary small" data-action="${reportCards ? 'show-record' : 'show-record'}" data-id="${record.id}">View</button>
        ${deleted
          ? `<button class="button secondary small" data-action="restore-record" data-id="${record.id}">Restore</button>`
          : `<button class="button secondary small" data-action="edit-record" data-id="${record.id}">Edit</button>
            <button class="button secondary small" data-action="toggle-record-status" data-id="${record.id}"
              data-status="${record.status === 'published' ? 'draft' : 'published'}">${record.status === 'published' ? 'Unpublish' : 'Publish'}</button>
            <button class="button danger small" data-action="delete-record" data-id="${record.id}">Delete</button>`}
      </td></tr>`).join('');
  }

  function academicTable(records, options) {
    return `<div class="table-wrap"><table><thead><tr>
      <th>Student</th><th>Class</th><th>Term</th><th>Subjects</th><th>Total / %</th><th>Rank</th><th>Status</th><th>Actions</th>
    </tr></thead><tbody>${academicRows(records, options)}</tbody></table></div>`;
  }

  function recordList(data, subView) {
    const deleted = subView === 'deleted';
    const records = data.recordSheets.filter((record) => recordMatches(record, deleted));
    const title = deleted ? 'Deleted records' : subView === 'cards' ? 'Student report cards' : 'Academic records';
    const buttons = deleted ? '' : `<button class="button" data-action="create-record">Create class records</button>`;
    const exportButton = deleted ? '' : `<button class="button secondary" data-action="export-records">Export CSV</button>`;
    return `<section class="panel"><div class="panel-head"><div><h3>${title}</h3>
      <p>${records.length} ${records.length === 1 ? 'student record' : 'student records'} · ${subView === 'cards' ? 'select a record to print a report card' : 'bulk class entry and term results'}</p></div>
      <div class="academic-toolbar">${exportButton}${buttons}</div></div>
      <div class="panel-body">${filterForm('record', data)}</div>
      ${academicTable(records, { deleted, reportCards: subView === 'cards' })}</section>`;
  }

  function recordAnalytics(data, merit = false) {
    const records = data.recordSheets.filter((record) => recordMatches(record));
    if (merit) {
      const sorted = [...records].sort((a, b) => a.position - b.position
        || b.totalScore - a.totalScore || fullName(a).localeCompare(fullName(b)));
      return `<section class="panel"><div class="panel-head"><div><h3>Order of merit</h3>
        <p>Student positions are calculated within each class, school year, and term.</p></div></div>
        <div class="panel-body">${filterForm('record', data)}</div>${academicTable(sorted, { reportCards: true })}</section>`;
    }
    const groups = new Map();
    for (const record of records) {
      const key = `${record.class_name} · ${record.term_name} ${record.school_year}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(record);
    }
    const rows = [...groups.entries()].map(([label, group]) => {
      const average = group.reduce((sum, record) => sum + record.averageScore, 0) / group.length;
      const published = group.filter((record) => record.status === 'published').length;
      return `<tr><td>${ui.escape(label)}</td><td>${group.length}</td><td>${average.toFixed(1)}%</td>
        <td>${published} / ${group.length}</td><td><div class="academic-bar"><span style="width:${Math.min(100, Math.max(0, average))}%"></span></div></td></tr>`;
    }).join('') || ui.emptyRow(5, 'No analytics available', 'Create academic records to see class performance.');
    return `<section class="panel"><div class="panel-head"><div><h3>Academic analytics</h3>
      <p>Class averages and publishing progress from the filtered records.</p></div></div>
      <div class="panel-body">${filterForm('record', data)}</div>
      <div class="table-wrap"><table><thead><tr><th>Class / term</th><th>Students</th><th>Average</th><th>Published</th><th>Performance</th></tr></thead>
      <tbody>${rows}</tbody></table></div></section>`;
  }

  function examRows(records, { deleted = false } = {}) {
    if (!records.length) return ui.emptyRow(8, deleted ? 'No deleted exam records' : 'No exam records found',
      'Adjust the filters or add raw examination marks.');
    return records.map((record) => `<tr>
      <td><strong>${ui.escape(record.student_no)}</strong><span class="subtext">${ui.escape(fullName(record))}</span></td>
      <td>${ui.escape(record.class_name)}</td><td>${ui.escape(record.term_name)} ${ui.escape(record.school_year)}</td>
      <td>${record.subjects.length}</td><td><strong>${record.totalScore}</strong> / ${record.maximumScore}
        <span class="subtext">${record.averageScore}%</span></td>
      <td>${record.position ? `${ordinal(record.position)} / ${record.totalStudents}` : '—'}</td>
      <td>${ui.badge(record.status)}</td><td class="row-actions">
        <button class="button secondary small" data-action="show-exam-record" data-id="${record.id}">View</button>
        ${deleted
          ? `<button class="button secondary small" data-action="restore-exam-record" data-id="${record.id}">Restore</button>`
          : `<button class="button secondary small" data-action="edit-exam-record" data-id="${record.id}">Edit</button>
            <button class="button secondary small" data-action="toggle-exam-record-status" data-id="${record.id}"
              data-status="${record.status === 'published' ? 'draft' : 'published'}">${record.status === 'published' ? 'Unpublish' : 'Publish'}</button>
            <button class="button danger small" data-action="delete-exam-record" data-id="${record.id}">Delete</button>`}
      </td></tr>`).join('');
  }

  function examTable(records, options) {
    return `<div class="table-wrap"><table><thead><tr>
      <th>Student</th><th>Class</th><th>Term</th><th>Subjects</th><th>Total raw marks / %</th>
      <th>Rank</th><th>Status</th><th>Actions</th>
    </tr></thead><tbody>${examRows(records, options)}</tbody></table></div>`;
  }

  function examList(data, subView) {
    const deleted = subView === 'deleted';
    const records = data.examRecordSheets.filter((record) => examMatches(record, deleted));
    const title = deleted ? 'Deleted exam records'
      : subView === 'cards' ? 'Exam report cards' : 'Examination records';
    return `<section class="panel"><div class="panel-head"><div><h3>${title}</h3>
      <p>${records.length} ${records.length === 1 ? 'student record' : 'student records'} · raw exam marks out of 100</p></div>
      <div class="academic-toolbar">${deleted ? '' : `<button class="button secondary" data-action="export-exams">Export CSV</button>
        <button class="button" data-action="create-exam-record">Create exam records</button>`}</div></div>
      <div class="panel-body">${examFilterForm(data)}</div>${examTable(records, { deleted })}</section>`;
  }

  function examAnalytics(data, merit = false) {
    const records = data.examRecordSheets.filter((record) => examMatches(record));
    if (merit) {
      const sorted = [...records].sort((a, b) => a.position - b.position
        || b.totalScore - a.totalScore || fullName(a).localeCompare(fullName(b)));
      return `<section class="panel"><div class="panel-head"><div><h3>Exam order of merit</h3>
        <p>Positions are calculated within each class, school year, and term.</p></div></div>
        <div class="panel-body">${examFilterForm(data)}</div>${examTable(sorted, {})}</section>`;
    }
    const groups = new Map();
    for (const record of records) {
      const key = `${record.class_name} · ${record.term_name} ${record.school_year}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(record);
    }
    const rows = [...groups.entries()].map(([label, group]) => {
      const average = group.reduce((sum, record) => sum + record.averageScore, 0) / group.length;
      const published = group.filter((record) => record.status === 'published').length;
      return `<tr><td>${ui.escape(label)}</td><td>${group.length}</td><td>${average.toFixed(1)}%</td>
        <td>${published} / ${group.length}</td><td><div class="academic-bar"><span style="width:${Math.min(100, Math.max(0, average))}%"></span></div></td></tr>`;
    }).join('') || ui.emptyRow(5, 'No exam analytics available', 'Create exam records to see class performance.');
    return `<section class="panel"><div class="panel-head"><div><h3>Exam analytics</h3>
      <p>Class averages and publishing progress from raw examination marks.</p></div></div>
      <div class="panel-body">${examFilterForm(data)}</div>
      <div class="table-wrap"><table><thead><tr><th>Class / term</th><th>Students</th><th>Average raw score</th><th>Published</th><th>Performance</th></tr></thead>
      <tbody>${rows}</tbody></table></div></section>`;
  }

  function examSection(data) {
    const items = [['all', 'Records'], ['query', 'Query & export'], ['cards', 'Report cards'],
      ['analytics', 'Analytics'], ['merit', 'Order of merit'], ['deleted', 'Deleted / restore']];
    const content = examView === 'analytics' ? examAnalytics(data)
      : examView === 'merit' ? examAnalytics(data, true)
        : examList(data, examView);
    return `${sectionNav(items, examView, 'academic-exam-view')}${content}`;
  }

  function mockRows(records, deleted = false) {
    if (!records.length) return ui.emptyRow(9, deleted ? 'No deleted mock results' : 'No mock results found',
      'Adjust the filters or create mock results for a JHS class.');
    return records.map((record) => `<tr><td><strong>${ui.escape(record.student_no)}</strong>
      <span class="subtext">${ui.escape(fullName(record))}</span></td><td>${ui.escape(record.class_name)}</td>
      <td>${ui.escape(record.custom_name || `Mock ${record.mock_number}`)} · ${ui.escape(record.term)} ${ui.escape(record.academic_year)}</td>
      <td>${record.subjects.length}</td><td><strong>${record.total_score}</strong></td><td>${record.average_score}%</td>
      <td>${record.position ? `${ordinal(record.position)} / ${record.total_students}` : '—'}</td>
      <td>${ui.badge(record.published ? 'Published' : 'Draft')}</td><td class="row-actions">
        <button class="button secondary small" data-action="show-mock" data-id="${record.id}">View</button>
        ${deleted ? `<button class="button secondary small" data-action="restore-mock" data-id="${record.id}">Restore</button>`
          : `<button class="button secondary small" data-action="edit-mock" data-id="${record.id}">Edit</button>
            <button class="button secondary small" data-action="toggle-mock-status" data-id="${record.id}"
              data-published="${record.published ? 'false' : 'true'}">${record.published ? 'Unpublish' : 'Publish'}</button>
            <button class="button danger small" data-action="delete-mock" data-id="${record.id}">Delete</button>`}
      </td></tr>`).join('');
  }

  function mockTable(records, deleted = false) {
    return `<div class="table-wrap"><table><thead><tr><th>Student</th><th>Class</th><th>Mock</th><th>Subjects</th>
      <th>Total</th><th>Average</th><th>Rank</th><th>Status</th><th>Actions</th></tr></thead>
      <tbody>${mockRows(records, deleted)}</tbody></table></div>`;
  }

  function mockList(data, subView) {
    const deleted = subView === 'deleted';
    const records = data.mockRecords.filter((record) => mockMatches(record, deleted));
    const title = deleted ? 'Deleted mock results' : subView === 'reports' ? 'Mock report cards' : 'Mock results';
    return `<section class="panel"><div class="panel-head"><div><h3>${title}</h3>
      <p>${records.length} student result${records.length === 1 ? '' : 's'} · JHS mock subject scores out of 100</p></div>
      <div class="academic-toolbar">${deleted ? '' : `<button class="button secondary" data-action="export-mocks">Export CSV</button>
        <button class="button" data-action="create-mock">Bulk create mock results</button>`}</div></div>
      <div class="panel-body">${filterForm('mock', data)}</div>${mockTable(records, deleted)}</section>`;
  }

  function mockResultsSheet(data) {
    const records = data.mockRecords.filter((record) => mockMatches(record));
    const subjectNames = [...new Set(records.flatMap((record) => record.subjects.map((subject) => subject.subjectName)))]
      .sort((a, b) => a.localeCompare(b));
    const rows = records.sort((a, b) => a.position - b.position || b.total_score - a.total_score)
      .map((record) => {
        const values = new Map(record.subjects.map((subject) => [subject.subjectName, subject.score]));
        return `<tr><td>${record.position ? ordinal(record.position) : '—'}</td><td>${ui.escape(record.student_no)}</td>
          <td>${ui.escape(fullName(record))}</td>${subjectNames.map((subject) => `<td>${values.get(subject) ?? '—'}</td>`).join('')}
          <td>${record.total_score}</td><td>${record.average_score}%</td></tr>`;
      }).join('') || ui.emptyRow(subjectNames.length + 5, 'No results to display', 'Choose filters containing mock results.');
    return `<section class="panel"><div class="panel-head"><div><h3>Mock order of merit results sheet</h3>
      <p>Filtered mock results, ranked within each class and mock.</p></div>
      <div class="academic-toolbar"><button class="button secondary" data-action="print-mock-results">Print</button>
        <button class="button secondary" data-action="export-mocks">Export CSV</button></div></div>
      <div class="panel-body">${filterForm('mock', data)}</div>
      <div id="mock-results-print" class="academic-print-block"><h2>${ui.escape(data.schoolProfile.schoolName || 'School')}</h2>
        <p>Mock Results · Order of Merit</p><div class="table-wrap"><table><thead><tr><th>Rank</th><th>Student ID</th><th>Student</th>
        ${subjectNames.map((name) => `<th>${ui.escape(name)}</th>`).join('')}<th>Total</th><th>Average</th></tr></thead>
        <tbody>${rows}</tbody></table></div></div></section>`;
  }

  function subjectInput(subject, studentId, index, mode, existing = {}) {
    const escapedName = ui.escape(subject);
    const prefix = `${studentId}-${index}`;
    if (mode === 'legacy') {
      return `<tr data-academic-subject data-subject-name="${escapedName}" data-legacy="true">
        <td>${escapedName}</td><td colspan="2"><label class="sr-only" for="legacy-${prefix}">Existing score</label>
          <input id="legacy-${prefix}" class="academic-mark" type="number" min="0" max="${ui.escape(existing.maxScore)}"
            step="0.01" value="${ui.escape(existing.score)}" data-mark-field="legacyScore">
          <span class="muted"> / ${ui.escape(existing.maxScore)} (existing score)</span>
          <input type="hidden" value="${ui.escape(existing.maxScore)}" data-mark-field="legacyMaxScore"></td></tr>`;
    }
    return `<tr data-academic-subject data-subject-name="${escapedName}">
      <td>${escapedName}</td><td><label class="sr-only" for="class-${prefix}">${escapedName} class mark out of 50</label>
        <input id="class-${prefix}" class="academic-mark" type="number" min="0" max="50" step="0.01"
          value="${ui.escape(existing.classScore ?? '')}" data-mark-field="classScore" placeholder="/50"></td>
      <td><label class="sr-only" for="exam-${prefix}">${escapedName} exam mark out of 50</label>
        <input id="exam-${prefix}" class="academic-mark" type="number" min="0" max="50" step="0.01"
          value="${ui.escape(existing.examScore ?? '')}" data-mark-field="examScore" placeholder="/50"></td></tr>`;
  }

  function openRecordForm(data, env, record = null, selectedClass = '') {
    const className = record?.class_name || selectedClass || schoolClasses(data)[0] || '';
    const students = record
      ? data.students.filter((student) => student.id === record.student_id)
      : data.students.filter((student) => student.status === 'Active' && student.class_name === className);
    const subjects = record
      ? record.subjects.map((subject) => subject.subjectName)
      : subjectsForClass(data, className);
    const term = record?.term_name || data.terms.find((item) => item.is_current)?.name || termNames(data)[0];
    const year = record?.school_year || data.terms.find((item) => item.is_current)?.school_year || currentAcademicYear();
    const existingByName = new Map((record?.subjects || []).map((subject) => [subject.subjectName, subject]));
    const classOptions = schoolClasses(data);
    const promotionOptions = [{ value: '', label: 'Not recorded' }, ...classOptions.map((item) => ({ value: item, label: item }))];
    const studentForms = students.map((student, studentIndex) => {
      const fields = subjects.map((name, subjectIndex) => {
        const existing = existingByName.get(name);
        const mode = existing?.legacy ? 'legacy' : 'components';
        return subjectInput(name, student.id, subjectIndex, mode, existing || {});
      }).join('');
      const promotion = record?.promoted_to || '';
      return `<fieldset class="record-student-group" data-entry-student="${student.id}">
        <legend>${ui.escape(student.student_no)} · ${ui.escape(fullName(student))}</legend>
        <div class="form-grid three academic-student-meta">
          ${ui.textField('Days attended', `student-${student.id}-attendance`, record?.days_attended ?? '', { type: 'number', min: '0', step: '1', maxLength: 3 })}
          ${ui.selectField('Promoted to', `student-${student.id}-promoted`, promotionOptions, promotion, false)}
          ${ui.textField('Teacher remarks', `student-${student.id}-remarks`, record?.remarks || '', { maxLength: 1000 })}
        </div><div class="table-wrap academic-mark-table"><table><thead><tr><th>Subject</th>
          <th>${record?.subjects.some((item) => item.legacy) ? 'Class / existing score' : 'Class / 50'}</th>
          <th>${record?.subjects.some((item) => item.legacy) ? 'Exam / 50' : 'Exam / 50'}</th></tr></thead>
          <tbody>${fields || ui.emptyRow(3, 'No subjects configured', 'Add subjects in Academics setup.')}</tbody></table></div>
      </fieldset>`;
    }).join('');
    const html = `    <form data-form="academic-record-sheet" data-portal="academics" data-class-selected="${ui.escape(className)}"
      ${record ? `data-id="${record.id}"` : ''}>
      <div class="academic-form-note"><strong>Class score: 50 marks · Exam score: 50 marks.</strong>
        <span>Each student receives an individual report record. Existing legacy scores remain in their original scale until edited.</span></div>
      <div class="form-grid three">
        ${ui.selectField('Class', 'className', classOptions, className)}
        ${ui.selectField('School year', 'schoolYear', academicYears(data), year)}
        ${ui.selectField('Term', 'term', termNames(data), term)}
        ${ui.textField('Days in session', 'daysInSession', record?.days_in_session || '', { type: 'number', min: '0', step: '1' })}
        ${ui.textField('Vacation date', 'vacationDate', record?.vacation_date || '', { type: 'date' })}
        ${ui.textField('Next term begins', 'nextTermBegins', record?.next_term_begins || '', { type: 'date' })}
        ${ui.selectField('Record status', 'status', ['draft', 'published'], record?.status || 'draft')}
      </div>
      ${record ? '' : `<div class="academic-import-bar"><div><strong>Import existing Tutors marks</strong>
        <span>Find Assessment and Exam books for the selected class, year, and term. Review imported marks before saving.</span></div>
        <button type="button" class="button secondary" data-action="import-tutor-scores"
          ${students.length ? '' : 'disabled'}>Import Tutors scores</button></div>`}
      ${studentForms || '<p class="muted">No active students are enrolled in this class.</p>'}
      <div class="form-actions"><button type="button" class="button secondary" data-action="close-modal">Cancel</button>
        <button class="button" type="submit" ${students.length ? '' : 'disabled'}>${record ? 'Save changes' : 'Save class records'}</button></div>
    </form>`;
    ui.openModal(record ? 'Edit academic record' : 'Bulk create academic records', html, true);
  }

  function openExamRecordForm(data, record = null, selectedClass = '') {
    const className = record?.class_name || selectedClass || schoolClasses(data)[0] || '';
    const students = record
      ? data.students.filter((student) => student.id === record.student_id)
      : data.students.filter((student) => student.status === 'Active' && student.class_name === className);
    const subjects = record
      ? record.subjects.map((subject) => subject.subjectName)
      : subjectsForClass(data, className);
    const term = record?.term_name || data.terms.find((item) => item.is_current)?.name || termNames(data)[0];
    const year = record?.school_year || data.terms.find((item) => item.is_current)?.school_year || currentAcademicYear();
    const existingByName = new Map((record?.subjects || []).map((subject) => [subject.subjectName, subject.score]));
    const classOptions = schoolClasses(data);
    const promotionOptions = [{ value: '', label: 'Not recorded' }, ...classOptions.map((item) => ({ value: item, label: item }))];
    const studentForms = students.map((student) => {
      const subjectRows = subjects.map((name, index) => `<tr data-exam-subject data-subject-name="${ui.escape(name)}">
        <td>${ui.escape(name)}</td><td><label class="sr-only" for="exam-${student.id}-${index}">
          ${ui.escape(name)} raw exam mark out of 100</label>
          <input id="exam-${student.id}-${index}" class="academic-mark" type="number" min="0" max="100" step="0.01"
            value="${ui.escape(existingByName.get(name) ?? '')}" data-exam-mark placeholder="/100"></td></tr>`).join('');
      return `<fieldset class="record-student-group" data-exam-student="${student.id}">
        <legend>${ui.escape(student.student_no)} · ${ui.escape(fullName(student))}</legend>
        <div class="form-grid three academic-student-meta">
          ${ui.textField('Days attended', `exam-${student.id}-attendance`, record?.days_attended ?? '', { type: 'number', min: '0', step: '1', maxLength: 3 })}
          ${ui.selectField('Promoted to', `exam-${student.id}-promoted`, promotionOptions, record?.promoted_to || '', false)}
          ${ui.textField('Teacher remarks', `exam-${student.id}-remarks`, record?.remarks || '', { maxLength: 1000 })}
        </div><div class="table-wrap academic-mark-table"><table><thead><tr>
          <th>Subject</th><th>Raw exam mark / 100</th></tr></thead><tbody>
          ${subjectRows || ui.emptyRow(2, 'No subjects configured', 'Add subjects in Academics setup.')}</tbody></table></div>
      </fieldset>`;
    }).join('');
    const html = `<form data-form="exam-record-sheet" data-portal="academics" data-class-selected="${ui.escape(className)}"
      ${record ? `data-id="${record.id}"` : ''}>
      <div class="academic-form-note"><strong>Enter raw examination marks out of 100 only.</strong>
        <span>No class-score component is added. Imported values come directly from the matching Tutors Exam book.</span></div>
      <div class="form-grid three">
        ${ui.selectField('Class', 'className', classOptions, className)}
        ${ui.selectField('School year', 'schoolYear', academicYears(data), year)}
        ${ui.selectField('Term', 'term', termNames(data), term)}
        ${ui.textField('Days in session', 'daysInSession', record?.days_in_session || '', { type: 'number', min: '0', step: '1' })}
        ${ui.textField('Vacation date', 'vacationDate', record?.vacation_date || '', { type: 'date' })}
        ${ui.textField('Next term begins', 'nextTermBegins', record?.next_term_begins || '', { type: 'date' })}
        ${ui.selectField('Record status', 'status', ['draft', 'published'], record?.status || 'draft')}
      </div>
      ${record ? '' : `<div class="academic-import-bar"><div><strong>Import Tutors Exam marks</strong>
        <span>Find the matching class, year, and term. Raw marks are imported without scaling.</span></div>
        <button type="button" class="button secondary" data-action="import-tutor-exam-scores"
          ${students.length ? '' : 'disabled'}>Import raw exam marks</button></div>`}
      ${studentForms || '<p class="muted">No active students are enrolled in this class.</p>'}
      <div class="form-actions"><button type="button" class="button secondary" data-action="close-modal">Cancel</button>
        <button class="button" type="submit" ${students.length ? '' : 'disabled'}>${record ? 'Save exam changes' : 'Save exam records'}</button></div>
    </form>`;
    ui.openModal(record ? 'Edit exam record' : 'Bulk create exam records', html, true);
  }

  function openMockForm(data, record = null, selectedClass = '') {
    const jhsClasses = schoolClasses(data).filter(isJhs);
    const className = record?.class_name || selectedClass || jhsClasses[0] || '';
    const students = record
      ? data.students.filter((student) => student.id === record.student_id)
      : data.students.filter((student) => student.status === 'Active' && student.class_name === className);
    const subjectNames = record
      ? record.subjects.map((subject) => subject.subjectName)
      : subjectsForClass(data, className);
    const names = new Map((record?.subjects || []).map((subject) => [subject.subjectName, subject.score]));
    const studentGroups = students.map((student) => `<fieldset class="record-student-group" data-mock-student="${student.id}">
      <legend>${ui.escape(student.student_no)} · ${ui.escape(fullName(student))}</legend>
      <div class="table-wrap academic-mark-table"><table><thead><tr><th>Subject</th><th>Mock mark / 100</th></tr></thead>
        <tbody>${subjectNames.map((name, index) => `<tr data-mock-subject data-subject-name="${ui.escape(name)}">
          <td>${ui.escape(name)}</td><td><label class="sr-only" for="mock-${student.id}-${index}">${ui.escape(name)} mark</label>
            <input id="mock-${student.id}-${index}" class="academic-mark" type="number" min="0" max="100" step="0.01"
              value="${ui.escape(names.get(name) ?? '')}" data-mark-field="mockScore"></td></tr>`).join('')}</tbody></table></div>
      <div class="form-grid"><div class="field"><label for="mock-remarks-${student.id}">Remarks</label>
        <input id="mock-remarks-${student.id}" data-student-remarks value="${ui.escape(record?.remarks || '')}" maxlength="1000"></div></div>
    </fieldset>`).join('');
    const customName = record?.custom_name || '';
    const mockNumber = record?.mock_number ? String(record.mock_number) : record ? 'custom' : '1';
    const html = `<form data-form="mock-records" data-portal="academics" data-class-selected="${ui.escape(className)}"
      ${record ? `data-id="${record.id}"` : ''}>
      <div class="academic-form-note"><strong>Mock marks are entered out of 100.</strong>
        <span>Ranks are calculated within the selected class, year, term, and mock.</span></div>
      <div class="form-grid three">
        ${ui.selectField('Class', 'className', jhsClasses, className)}
        ${ui.selectField('School year', 'academicYear', academicYears(data), record?.academic_year || currentAcademicYear())}
        ${ui.selectField('Term', 'term', termNames(data), record?.term || termNames(data)[0])}
        ${ui.selectField('Mock number', 'mockNumber', [
          ...Array.from({ length: 20 }, (_, index) => ({ value: String(index + 1), label: `Mock ${index + 1}` })),
          { value: 'custom', label: 'Custom mock name' }
        ], mockNumber)}
        ${ui.textField('Custom mock name (when selected)', 'customName', customName, { maxLength: 80 })}
        <label class="check-option academic-publish-check"><input type="checkbox" name="published" ${record?.published ? 'checked' : ''}>
          Publish results</label>
      </div>${studentGroups || '<p class="muted">There are no JHS classes or active students to enter mock results for.</p>'}
      <div class="form-actions"><button type="button" class="button secondary" data-action="close-modal">Cancel</button>
        <button class="button" type="submit" ${students.length ? '' : 'disabled'}>${record ? 'Save mock changes' : 'Save mock results'}</button></div>
    </form>`;
    ui.openModal(record ? 'Edit mock result' : 'Bulk create mock results', html, true);
    const form = document.querySelector('#modal-root form[data-form="mock-records"]');
    if (form) {
      form.elements.customName.disabled = mockNumber !== 'custom';
      form.elements.customName.required = mockNumber === 'custom';
    }
  }

  function ordinal(value) {
    const number = Number(value);
    if (!Number.isInteger(number) || number < 1) return '—';
    const suffix = number % 100 >= 11 && number % 100 <= 13 ? 'th'
      : ({ 1: 'st', 2: 'nd', 3: 'rd' })[number % 10] || 'th';
    return `${number}${suffix}`;
  }

  function schoolHeader(data, subtitle) {
    const logo = data.logos.primary || data.logos.secondary;
    return `<div class="academic-report-heading">${logo ? `<img src="${ui.escape(logo)}" alt="School crest">` : ''}
      <div><h2>${ui.escape(data.schoolProfile.schoolName || 'School')}</h2>
      <p>${ui.escape(data.schoolProfile.motto || '')}</p><strong>${ui.escape(subtitle)}</strong></div>
      ${data.logos.secondary ? `<img src="${ui.escape(data.logos.secondary)}" alt="Second school logo">` : ''}</div>`;
  }

  function openAcademicReport(record, data) {
    const displaySubjects = record.subjects.map((subject) => ({
      ...subject,
      percent: Number(subject.maxScore) ? Number(subject.score) / Number(subject.maxScore) * 100 : 0,
      total: Number(subject.score)
    }));
    const aggregate = isJhs(record.class_name)
      ? grades.calculateJhsAggregate(displaySubjects.map((subject) => ({ subjectName: subject.subjectName, total: subject.percent })))
      : null;
    const subjectRows = displaySubjects.map((subject) => {
      const grade = grades.getAcademicGrade(subject.percent, record.class_name);
      return `<tr><td>${ui.escape(subject.subjectName)}</td>
        <td>${subject.legacy ? '—' : `${ui.escape(subject.classScore)} / 50`}</td>
        <td>${subject.legacy ? '—' : `${ui.escape(subject.examScore)} / 50`}</td>
        <td>${ui.escape(subject.score)} / ${ui.escape(subject.maxScore)}</td>
        <td>${grade ? `${ui.escape(grade.grade)} · ${ui.escape(grade.label)}` : '—'}</td></tr>`;
    }).join('');
    const photo = record.photo ? `<img class="academic-student-photo" src="${ui.escape(record.photo)}" alt="Student photograph">` : '';
    const signature = data.schoolProfile.useHeadmasterSignature && data.schoolProfile.headmasterSignature
      ? `<img class="academic-signature" src="${ui.escape(data.schoolProfile.headmasterSignature)}" alt="Headmaster signature">` : '';
    const stamp = data.schoolProfile.officialStamp
      ? `<img class="academic-stamp" src="${ui.escape(data.schoolProfile.officialStamp)}" alt="School stamp">` : '';
    const report = `<section id="academic-record-print" class="academic-print-block">
      ${schoolHeader(data, `Academic Report · ${record.term_name} ${record.school_year}`)}
      <div class="academic-report-student">${photo}<div><h3>${ui.escape(fullName(record))}</h3>
        <p>Student ID: ${ui.escape(record.student_no)} · Class: ${ui.escape(record.class_name)}</p>
        <p>Position: ${record.position ? `${ordinal(record.position)} of ${record.totalStudents}` : '—'} · Status: ${ui.escape(record.status)}</p></div></div>
      <div class="table-wrap"><table><thead><tr><th>Subject</th><th>Class</th><th>Exam</th><th>Total</th><th>Grade</th></tr></thead>
        <tbody>${subjectRows || ui.emptyRow(5, 'No subject marks recorded', 'This report has no subject scores.')}</tbody></table></div>
      <div class="academic-report-summary"><span>Total: <strong>${record.totalScore} / ${record.maximumScore}</strong></span>
        <span>Percentage: <strong>${record.averageScore}%</strong></span>
        ${aggregate ? `<span>BECE-style aggregate: <strong>${aggregate}</strong></span>` : ''}</div>
      <div class="academic-report-meta"><span>Attendance: ${record.days_attended} / ${record.days_in_session} days</span>
        <span>Promoted to: ${ui.escape(record.promoted_to || '—')}</span>
        <span>Vacation: ${ui.escape(record.vacation_date || '—')}</span>
        <span>Next term begins: ${ui.escape(record.next_term_begins || '—')}</span></div>
      <p class="academic-report-remarks"><strong>Teacher's remarks:</strong> ${ui.escape(record.remarks || '—')}</p>
      <div class="academic-report-signatures"><div>${signature}<span>Headteacher / Headmistress</span></div>
        <div>${stamp}<span>Official school stamp</span></div></div></section>`;
    ui.openModal('Academic report card', `<div class="academic-report-actions">
      <button class="button secondary" data-action="print-academic-report">Print / Save as PDF</button></div>${report}`, true);
  }

  function openExamReport(record, data) {
    const subjectRows = record.subjects.map((subject) => {
      const grade = grades.getAcademicGrade(subject.score, record.class_name);
      return `<tr><td>${ui.escape(subject.subjectName)}</td><td>${ui.escape(subject.score)} / 100</td>
        <td>${grade ? `${ui.escape(grade.grade)} · ${ui.escape(grade.label)}` : '—'}</td></tr>`;
    }).join('');
    const photo = record.photo ? `<img class="academic-student-photo" src="${ui.escape(record.photo)}" alt="Student photograph">` : '';
    const signature = data.schoolProfile.useHeadmasterSignature && data.schoolProfile.headmasterSignature
      ? `<img class="academic-signature" src="${ui.escape(data.schoolProfile.headmasterSignature)}" alt="Headmaster signature">` : '';
    const stamp = data.schoolProfile.officialStamp
      ? `<img class="academic-stamp" src="${ui.escape(data.schoolProfile.officialStamp)}" alt="School stamp">` : '';
    const report = `<section id="exam-record-print" class="academic-print-block">
      ${schoolHeader(data, `Examination Report · ${record.term_name} ${record.school_year}`)}
      <div class="academic-report-student">${photo}<div><h3>${ui.escape(fullName(record))}</h3>
        <p>Student ID: ${ui.escape(record.student_no)} · Class: ${ui.escape(record.class_name)}</p>
        <p>Position: ${record.position ? `${ordinal(record.position)} of ${record.totalStudents}` : '—'} · Status: ${ui.escape(record.status)}</p></div></div>
      <div class="table-wrap"><table><thead><tr><th>Subject</th><th>Raw exam mark</th><th>Grade</th></tr></thead>
        <tbody>${subjectRows || ui.emptyRow(3, 'No examination marks recorded', 'This report has no subject scores.')}</tbody></table></div>
      <div class="academic-report-summary"><span>Total raw score: <strong>${record.totalScore} / ${record.maximumScore}</strong></span>
        <span>Average raw score: <strong>${record.averageScore}%</strong></span></div>
      <div class="academic-report-meta"><span>Attendance: ${record.days_attended} / ${record.days_in_session} days</span>
        <span>Promoted to: ${ui.escape(record.promoted_to || '—')}</span>
        <span>Vacation: ${ui.escape(record.vacation_date || '—')}</span>
        <span>Next term begins: ${ui.escape(record.next_term_begins || '—')}</span></div>
      <p class="academic-report-remarks"><strong>Teacher's remarks:</strong> ${ui.escape(record.remarks || '—')}</p>
      <div class="academic-report-signatures"><div>${signature}<span>Headteacher / Headmistress</span></div>
        <div>${stamp}<span>Official school stamp</span></div></div></section>`;
    ui.openModal('Examination report card', `<div class="academic-report-actions">
      <button class="button secondary" data-action="print-exam-report">Print / Save as PDF</button></div>${report}`, true);
  }

  function openMockReport(record, data) {
    const subjectRows = record.subjects.map((subject) => {
      const grade = grades.getAcademicGrade(subject.score, record.class_name);
      return `<tr><td>${ui.escape(subject.subjectName)}</td><td>${subject.score ?? '—'}</td>
        <td>${grade ? `${ui.escape(grade.grade)} · ${ui.escape(grade.label)}` : '—'}</td></tr>`;
    }).join('');
    const aggregate = isJhs(record.class_name) ? grades.calculateJhsAggregate(record.subjects) : null;
    const report = `<section id="mock-record-print" class="academic-print-block">
      ${schoolHeader(data, `${ui.escape(record.custom_name || `Mock ${record.mock_number}`)} · ${record.term} ${record.academic_year}`)}
      <div class="academic-report-student">${record.photo ? `<img class="academic-student-photo" src="${ui.escape(record.photo)}" alt="Student photograph">` : ''}
        <div><h3>${ui.escape(fullName(record))}</h3><p>Student ID: ${ui.escape(record.student_no)} · Class: ${ui.escape(record.class_name)}</p>
          <p>Position: ${record.position ? `${ordinal(record.position)} of ${record.total_students}` : '—'}</p></div></div>
      <div class="table-wrap"><table><thead><tr><th>Subject</th><th>Mark / 100</th><th>Grade</th></tr></thead>
        <tbody>${subjectRows || ui.emptyRow(3, 'No subject marks', 'No mock marks recorded.')}</tbody></table></div>
      <div class="academic-report-summary"><span>Total: <strong>${record.total_score}</strong></span>
        <span>Average: <strong>${record.average_score}%</strong></span>
        ${aggregate ? `<span>BECE-style aggregate: <strong>${aggregate}</strong></span>` : ''}</div>
      <p class="academic-report-remarks"><strong>Remarks:</strong> ${ui.escape(record.remarks || '—')}</p></section>`;
    ui.openModal('Mock report card', `<div class="academic-report-actions">
      <button class="button secondary" data-action="print-mock-report">Print / Save as PDF</button></div>${report}`, true);
  }

  function reportList(data) {
    const records = data.recordSheets.filter((record) => recordMatches(record));
    return `<section class="panel"><div class="panel-head"><div><h3>Report cards</h3>
      <p>Open a student academic record to review or print the report card.</p></div></div>
      <div class="panel-body">${filterForm('record', data)}</div>${academicTable(records, { reportCards: true })}</section>`;
  }

  function mockGesReport(data) {
    const records = data.mockRecords.filter((record) => mockMatches(record));
    const rows = records.map((record) => {
      const aggregate = grades.calculateJhsAggregate(record.subjects);
      return `<tr><td>${ui.escape(record.student_no)}</td><td>${ui.escape(fullName(record))}</td>
        <td>${ui.escape(record.class_name)}</td><td>${ui.escape(record.custom_name || `Mock ${record.mock_number}`)}</td>
        <td>${record.total_score}</td><td>${record.average_score}%</td><td>${aggregate ?? '—'}</td>
        <td>${record.position ? ordinal(record.position) : '—'}</td>
        <td><button class="button secondary small" data-action="show-mock" data-id="${record.id}">View report</button></td></tr>`;
    }).join('') || ui.emptyRow(9, 'No GES mock reports', 'Choose filters containing JHS mock results.');
    return `<section class="panel"><div class="panel-head"><div><h3>GES mock reports</h3>
      <p>Subject grades follow the GES 1–9 scale; aggregate requires the four core subjects and at least two other subjects.</p></div></div>
      <div class="panel-body">${filterForm('mock', data)}</div><div class="table-wrap"><table><thead><tr>
        <th>Student ID</th><th>Student</th><th>Class</th><th>Mock</th><th>Total</th><th>Average</th><th>Aggregate</th><th>Rank</th><th></th>
      </tr></thead><tbody>${rows}</tbody></table></div></section>`;
  }

  function navButton(label, action, selected) {
    return `<button class="academic-tab ${selected ? 'active' : ''}" data-action="${action.action}"
      data-view="${action.view}" type="button">${ui.escape(label)}</button>`;
  }

  function sectionNav(items, selected, action) {
    return `<nav class="academic-subnav" aria-label="Academics section">${items.map(([key, label]) =>
      `<button type="button" class="${selected === key ? 'active' : ''}" data-action="${action}" data-view="${key}">${ui.escape(label)}</button>`
    ).join('')}</nav>`;
  }

  function dashboard(data) {
    const activeRecords = data.recordSheets.filter((record) => !record.deleted_at);
    const activeExamRecords = data.examRecordSheets.filter((record) => !record.deleted_at);
    const activeMocks = data.mockRecords.filter((record) => !record.deleted_at);
    const recordGroups = new Set(activeRecords.map((record) => `${record.class_name}:${record.school_year}:${record.term_name}`));
    return `<div class="academic-stat-grid">
      <article class="academic-stat"><span>Academic reports</span><strong>${activeRecords.length}</strong><small>${recordGroups.size} class / term groups</small></article>
      <article class="academic-stat"><span>Published reports</span><strong>${activeRecords.filter((record) => record.status === 'published').length}</strong><small>Student records available</small></article>
      <article class="academic-stat"><span>Exam reports</span><strong>${activeExamRecords.length}</strong><small>${activeExamRecords.filter((record) => record.status === 'published').length} published</small></article>
      <article class="academic-stat"><span>Mock results</span><strong>${activeMocks.length}</strong><small>${activeMocks.filter((record) => record.published).length} published</small></article>
      <article class="academic-stat"><span>Subjects configured</span><strong>${data.subjects.length}</strong><small>${schoolClasses(data).length} school classes</small></article>
    </div><div class="academic-dashboard-grid">
      <section class="panel"><div class="panel-head"><div><h3>Academic records</h3><p>Bulk entry, report cards, rankings, analytics, and recovery.</p></div>
        <button class="button" data-action="create-record">Create records</button></div>
        <div class="panel-body">${academicTable(activeRecords.slice(0, 8), { reportCards: true })}</div></section>
      <section class="panel"><div class="panel-head"><div><h3>Mocks</h3><p>JHS mock results and order-of-merit sheets.</p></div>
        <button class="button secondary" data-action="create-mock">Create mock</button></div>
        <div class="panel-body">${mockTable(activeMocks.slice(0, 8))}</div></section>
      <section class="panel"><div class="panel-head"><div><h3>Examination records</h3><p>Raw examination marks out of 100, without class-score components.</p></div>
        <button class="button secondary" data-action="create-exam-record">Create exam records</button></div>
        <div class="panel-body">${examTable(activeExamRecords.slice(0, 8), {})}</div></section>
    </div>`;
  }

  function recordSection(data) {
    const items = [['all', 'Records'], ['query', 'Query & export'], ['cards', 'Report cards'],
      ['analytics', 'Analytics'], ['merit', 'Order of merit'], ['deleted', 'Deleted / restore']];
    const content = recordView === 'analytics' ? recordAnalytics(data)
      : recordView === 'merit' ? recordAnalytics(data, true)
        : recordView === 'deleted' ? recordList(data, 'deleted')
          : recordView === 'cards' ? reportList(data)
            : recordList(data, recordView);
    return `${sectionNav(items, recordView, 'academic-record-view')}${content}`;
  }

  function mockSection(data) {
    const items = [['results', 'Results'], ['query', 'Query & export'], ['reports', 'Report cards'],
      ['sheet', 'Results sheet'], ['ges', 'GES report'], ['deleted', 'Deleted / restore']];
    const content = mockView === 'sheet' ? mockResultsSheet(data)
      : mockView === 'ges' ? mockGesReport(data)
        : mockView === 'deleted' ? mockList(data, 'deleted')
          : mockList(data, mockView);
    return `${sectionNav(items, mockView, 'academic-mock-view')}${content}`;
  }

  function setupSection(data) {
    const currentTerm = data.terms.find((term) => term.is_current);
    const terms = data.terms.length ? data.terms.map((term) => `<div class="mini-row">
      <div><strong>${ui.escape(term.name)} · ${ui.escape(term.school_year)}</strong>
        <small>${term.is_current ? 'Current term' : `${ui.date(term.start_date)} – ${ui.date(term.end_date)}`}</small></div>
      <div class="row-actions">${term.is_current ? ui.badge('Current') : ''}
        <button class="button secondary small" data-action="edit-term" data-id="${term.id}">Edit</button></div></div>`).join('')
      : '<p class="muted">No terms configured yet. Bulk record entry can create a term when saved.</p>';
    const subjects = data.subjects.length ? data.subjects.map((subject) => `<div class="mini-row">
      <div><strong>${ui.escape(subject.name)} <span class="muted">(${ui.escape(subject.code)})</span></strong>
        <small>${ui.escape(subject.class_level || 'All classes')}</small></div>
      <button class="button secondary small" data-action="edit-subject" data-id="${subject.id}">Edit</button></div>`).join('')
      : '<p class="muted">No subjects configured. Standard subject suggestions are available for bulk entry.</p>';
    return `<div class="split-grid"><section class="panel"><div class="panel-head"><div><h3>Academic terms</h3>
      <p>${currentTerm ? `Current: ${ui.escape(currentTerm.name)} ${ui.escape(currentTerm.school_year)}` : 'Terms may also be created during result entry.'}</p></div></div>
      <div class="panel-body"><form data-form="term-create" data-portal="academics"><div class="form-grid">
        ${ui.textField('Term name', 'name', '', { required: true })}
        ${ui.textField('School year', 'schoolYear', currentAcademicYear(), { required: true })}
        ${ui.textField('Start date', 'startDate', '', { type: 'date' })}
        ${ui.textField('End date', 'endDate', '', { type: 'date' })}
        <label class="check-option"><input type="checkbox" name="isCurrent"> Set as current term</label>
      </div><div class="form-actions"><button class="button small" type="submit">Add term</button></div></form>
      <div class="mini-list">${terms}</div></div></section>
      <section class="panel"><div class="panel-head"><div><h3>Subjects</h3><p>${data.subjects.length} configured</p></div></div>
        <div class="panel-body"><form data-form="subject-create" data-portal="academics"><div class="form-grid">
          ${ui.textField('Subject name', 'name', '', { required: true })}
          ${ui.textField('Subject code', 'code', '', { required: true })}
          ${ui.textField('Class level', 'classLevel')}
        </div><div class="form-actions"><button class="button small" type="submit">Add subject</button></div></form>
        <div class="mini-list">${subjects}</div></div></section></div>`;
  }

  function render(data) {
    data = {
      ...data,
      recordSheets: data.recordSheets || [],
      examRecordSheets: data.examRecordSheets || [],
      mockRecords: data.mockRecords || [],
      schoolProfile: data.schoolProfile || {},
      logos: data.logos || {}
    };
    const title = activeView === 'records' ? 'Academic records'
      : activeView === 'mocks' ? 'Mocks'
        : activeView === 'exams' ? 'Exams'
          : activeView === 'setup' ? 'Academic setup' : 'Academics';
    const description = activeView === 'records'
      ? 'Bulk class records, student report cards, rankings, analytics, and recovery.'
      : activeView === 'mocks' ? 'Manage JHS mock results, reports, and order of merit.'
        : activeView === 'exams' ? 'Manage raw examination marks, report cards, rankings, and recovery.'
          : activeView === 'setup' ? 'Configure terms and subjects used across academic records.'
            : 'Manage school academic records, examinations, and mock results offline.';
    const nav = [['dashboard', 'Overview'], ['records', 'Academic records'], ['mocks', 'Mocks'],
      ['exams', 'Exams'], ['setup', 'Setup']];
    let content = dashboard(data);
    if (activeView === 'records') content = recordSection(data);
    if (activeView === 'mocks') content = mockSection(data);
    if (activeView === 'exams') content = examSection(data);
    if (activeView === 'setup') content = setupSection(data);
    return `${ui.heading(title, description, activeView === 'records'
      ? '<button class="button" data-action="create-record">New academic records</button>'
      : activeView === 'mocks' ? '<button class="button" data-action="create-mock">New mock results</button>' : '')}
      <nav class="academic-topnav" aria-label="Academics portal">${nav.map(([key, label]) =>
        navButton(label, { action: 'academics-view', view: key }, activeView === key)).join('')}</nav>
      ${content}`;
  }

  function openTerm(term) {
    const editing = Boolean(term);
    ui.openModal(editing ? 'Edit academic term' : 'Add academic term', `<form data-form="term-create"
      data-portal="academics" ${editing ? `data-id="${term.id}"` : ''}>
      <div class="form-grid">
        ${ui.textField('Term name', 'name', term?.name || '', { required: true })}
        ${ui.textField('School year', 'schoolYear', term?.school_year || currentAcademicYear(), { required: true })}
        ${ui.textField('Start date', 'startDate', term?.start_date || '', { type: 'date' })}
        ${ui.textField('End date', 'endDate', term?.end_date || '', { type: 'date' })}
        <label class="check-option"><input type="checkbox" name="isCurrent" ${term?.is_current ? 'checked' : ''}> Set as current term</label>
      </div><div class="form-actions"><button type="button" class="button secondary" data-action="close-modal">Cancel</button>
        <button class="button" type="submit">Save term</button></div></form>`);
  }

  function openSubject(subject) {
    const editing = Boolean(subject);
    ui.openModal(editing ? 'Edit subject' : 'Add subject', `<form data-form="subject-create" data-portal="academics"
      ${editing ? `data-id="${subject.id}"` : ''}>
      <div class="form-grid">
        ${ui.textField('Subject name', 'name', subject?.name || '', { required: true })}
        ${ui.textField('Subject code', 'code', subject?.code || '', { required: true })}
        ${ui.textField('Class level', 'classLevel', subject?.class_level || '')}
      </div><div class="form-actions"><button type="button" class="button secondary" data-action="close-modal">Cancel</button>
        <button class="button" type="submit">Save subject</button></div></form>`);
  }

  function collectAcademicStudents(form) {
    return [...form.querySelectorAll('[data-entry-student]')].map((group) => {
      const subjects = [...group.querySelectorAll('[data-academic-subject]')].map((row) => {
        const values = Object.fromEntries([...row.querySelectorAll('[data-mark-field]')]
          .map((input) => [input.dataset.markField, input.value]));
        if (row.dataset.legacy === 'true') {
          return {
            subjectName: row.dataset.subjectName, legacy: true, score: values.legacyScore,
            maxScore: values.legacyMaxScore
          };
        }
        return { subjectName: row.dataset.subjectName, classScore: values.classScore, examScore: values.examScore };
      });
      return {
        studentId: group.dataset.entryStudent,
        daysAttended: group.querySelector('[name$="-attendance"]')?.value || '0',
        promotedTo: group.querySelector('[name$="-promoted"]')?.value || '',
        remarks: group.querySelector('[name$="-remarks"]')?.value || '',
        subjects
      };
    });
  }

  function collectMockStudents(form) {
    return [...form.querySelectorAll('[data-mock-student]')].map((group) => ({
      studentId: group.dataset.mockStudent,
      remarks: group.querySelector('[data-student-remarks]')?.value || '',
      subjects: [...group.querySelectorAll('[data-mock-subject]')].map((row) => ({
        subjectName: row.dataset.subjectName,
        score: row.querySelector('[data-mark-field="mockScore"]')?.value ?? ''
      }))
    }));
  }

  function collectExamStudents(form) {
    return [...form.querySelectorAll('[data-exam-student]')].map((group) => ({
      studentId: group.dataset.examStudent,
      daysAttended: group.querySelector('[name$="-attendance"]')?.value || '0',
      promotedTo: group.querySelector('[name$="-promoted"]')?.value || '',
      remarks: group.querySelector('[name$="-remarks"]')?.value || '',
      subjects: [...group.querySelectorAll('[data-exam-subject]')].map((row) => ({
        subjectName: row.dataset.subjectName,
        score: row.querySelector('[data-exam-mark]')?.value ?? ''
      }))
    }));
  }

  function subjectImportKey(name) {
    const normalized = String(name || '').toLocaleLowerCase()
      .replace(/[(),.]/g, ' ').replace(/\s+/g, ' ').trim();
    const aliases = {
      english: 'english language',
      math: 'mathematics',
      maths: 'mathematics',
      'our world our people owop': 'our world our people',
      'religious and moral education rme': 'religious and moral education',
      rme: 'religious and moral education',
      'creative arts and design cad': 'creative arts',
      'creative arts and design': 'creative arts',
      'physical and health education phe': 'physical education',
      'physical education and health': 'physical education'
    };
    return aliases[normalized] || normalized;
  }

  async function importTutorExamScores(target, env) {
    const form = target.closest('form');
    if (!form) return false;
    const hasEnteredMarks = [...form.querySelectorAll('[data-exam-mark]')].some((field) => field.value !== '');
    if (hasEnteredMarks && !window.confirm('Importing Tutor exam marks will replace matching raw exam values. Continue?')) {
      return true;
    }
    const result = await env.call(window.nineAs.academics.importTutorExamScores, {
      className: form.elements.className.value,
      schoolYear: form.elements.schoolYear.value,
      term: form.elements.term.value
    });
    if (!result.bookFound) {
      env.notify('No matching Tutors Exam book was found for this class, year, and term.', 'error');
      return true;
    }
    const groups = [...form.querySelectorAll('[data-exam-student]')];
    const allowedSubjects = subjectsForClass(env.data, form.elements.className.value);
    const allowedKeys = new Map(allowedSubjects.map((name) => [subjectImportKey(name), name]));
    let importedCount = 0;
    const unmatchedSubjects = new Set();
    for (const score of result.scores) {
      const group = groups.find((item) => item.dataset.examStudent === String(score.studentId));
      if (!group) continue;
      const sourceSubject = env.data.subjects.find((subject) => Number(subject.id) === Number(score.subjectId));
      const subjectName = sourceSubject?.name || score.subjectName;
      const targetName = allowedKeys.get(subjectImportKey(subjectName));
      const row = targetName && [...group.querySelectorAll('[data-exam-subject]')]
        .find((item) => subjectImportKey(item.dataset.subjectName) === subjectImportKey(targetName));
      if (!row) {
        unmatchedSubjects.add(subjectName);
        continue;
      }
      const mark = row.querySelector('[data-exam-mark]');
      if (!mark) continue;
      mark.value = String(score.score);
      importedCount += 1;
    }
    if (!importedCount) {
      env.notify('A matching Tutors Exam book was found, but no marks matched the active students and configured subjects.', 'error');
      return true;
    }
    const details = [
      result.unmatchedStudentCount ? `${result.unmatchedStudentCount} student(s) were no longer active in this class.` : '',
      unmatchedSubjects.size ? `${unmatchedSubjects.size} subject(s) did not match this class setup.` : ''
    ].filter(Boolean);
    env.notify(`Imported ${importedCount} raw exam mark(s) out of 100. Review the marks before saving.${details.length ? ` ${details.join(' ')}` : ''}`);
    return true;
  }

  async function importTutorScores(target, env) {
    const form = target.closest('form');
    if (!form) return false;
    const hasEnteredMarks = [...form.querySelectorAll('[data-mark-field="classScore"], [data-mark-field="examScore"]')]
      .some((field) => field.value !== '');
    if (hasEnteredMarks && !window.confirm('Importing Tutor marks will replace existing class or exam values where matching marks are found. Continue?')) {
      return true;
    }
    const result = await env.call(window.nineAs.academics.importTutorScores, {
      className: form.elements.className.value,
      schoolYear: form.elements.schoolYear.value,
      term: form.elements.term.value
    });
    if (!result.assessmentBookFound && !result.examBookFound) {
      env.notify('No matching Assessment or Exam books were found for this class, year, and term.', 'error');
      return true;
    }

    const groups = [...form.querySelectorAll('[data-entry-student]')];
    const allowedSubjects = subjectsForClass(env.data, form.elements.className.value);
    const allowedKeys = new Map(allowedSubjects.map((name) => [subjectImportKey(name), name]));
    let importedClassScores = 0;
    let importedExamScores = 0;
    const unmatchedSubjects = new Set();
    for (const score of result.scores) {
      const group = groups.find((item) => item.dataset.entryStudent === String(score.studentId));
      if (!group) continue;
      const sourceSubject = env.data.subjects.find((subject) => Number(subject.id) === Number(score.subjectId));
      const subjectName = sourceSubject?.name || score.subjectName;
      const targetName = allowedKeys.get(subjectImportKey(subjectName));
      const row = targetName && [...group.querySelectorAll('[data-academic-subject]')]
        .find((item) => subjectImportKey(item.dataset.subjectName) === subjectImportKey(targetName));
      if (!row) {
        unmatchedSubjects.add(subjectName);
        continue;
      }
      const classInput = row.querySelector('[data-mark-field="classScore"]');
      const examInput = row.querySelector('[data-mark-field="examScore"]');
      if (score.classScore !== null && classInput) {
        classInput.value = String(score.classScore);
        importedClassScores += 1;
      }
      if (score.examScore !== null && examInput) {
        examInput.value = String(score.examScore);
        importedExamScores += 1;
      }
    }
    if (!importedClassScores && !importedExamScores) {
      env.notify('Matching books were found, but no marks matched the active students and configured subjects.', 'error');
      return true;
    }
    const details = [
      result.partialAssessmentCount ? `${result.partialAssessmentCount} assessment result(s) had fewer than four components.` : '',
      result.unmatchedStudentCount ? `${result.unmatchedStudentCount} student(s) were no longer active in this class.` : '',
      unmatchedSubjects.size ? `${unmatchedSubjects.size} subject(s) did not match this class setup.` : ''
    ].filter(Boolean);
    env.notify(`Imported ${importedClassScores} class score(s) and ${importedExamScores} exam score(s). Review the marks before saving.${details.length ? ` ${details.join(' ')}` : ''}`);
    return true;
  }

  async function submit(form, values, env) {
    const formType = form.dataset.form;
    if (formType === 'term-create') {
      await env.call(window.nineAs.academics.saveTerm, {
        ...values, id: form.dataset.id, isCurrent: form.elements.isCurrent?.checked
      });
      ui.closeModal();
      env.notify('Academic term saved.');
    } else if (formType === 'subject-create') {
      await env.call(window.nineAs.academics.saveSubject, { ...values, id: form.dataset.id });
      ui.closeModal();
      env.notify('Subject saved.');
    } else if (formType === 'record-filter') {
      recordFilters = { ...recordFilters, ...values };
      env.render();
      return true;
    } else if (formType === 'exam-filter') {
      examFilters = { ...examFilters, ...values };
      env.render();
      return true;
    } else if (formType === 'mock-filter') {
      mockFilters = { ...mockFilters, ...values };
      env.render();
      return true;
    } else if (formType === 'academic-record-sheet') {
      const students = collectAcademicStudents(form);
      const studentIds = new Set(students.map((student) => Number(student.studentId)));
      const existing = env.data.recordSheets.filter((record) => studentIds.has(record.student_id)
        && record.school_year === values.schoolYear
        && record.term_name.toLowerCase() === String(values.term).trim().toLowerCase()
        && Number(record.id) !== Number(form.dataset.id));
      if (existing.length && !window.confirm('Some students already have reports for this term. Saving will replace their existing results. Continue?')) {
        return true;
      }
      const result = await env.call(window.nineAs.academics.saveRecordSheets, {
        id: form.dataset.id,
        overwriteExisting: existing.length > 0,
        className: values.className,
        schoolYear: values.schoolYear,
        term: values.term,
        daysInSession: values.daysInSession,
        vacationDate: values.vacationDate,
        nextTermBegins: values.nextTermBegins,
        status: values.status,
        students
      });
      ui.closeModal();
      env.notify(`${result.saved} academic student record${result.saved === 1 ? '' : 's'} saved.`);
    } else if (formType === 'exam-record-sheet') {
      const students = collectExamStudents(form);
      const studentIds = new Set(students.map((student) => Number(student.studentId)));
      const existing = env.data.examRecordSheets.filter((record) => studentIds.has(record.student_id)
        && record.school_year === values.schoolYear
        && record.term_name.toLowerCase() === String(values.term).trim().toLowerCase()
        && Number(record.id) !== Number(form.dataset.id));
      if (existing.length && !window.confirm('Some students already have exam reports for this term. Saving will replace their existing results. Continue?')) {
        return true;
      }
      const result = await env.call(window.nineAs.academics.saveExamRecordSheets, {
        id: form.dataset.id,
        overwriteExisting: existing.length > 0,
        className: values.className,
        schoolYear: values.schoolYear,
        term: values.term,
        daysInSession: values.daysInSession,
        vacationDate: values.vacationDate,
        nextTermBegins: values.nextTermBegins,
        status: values.status,
        students
      });
      ui.closeModal();
      env.notify(`${result.saved} exam student record${result.saved === 1 ? '' : 's'} saved.`);
    } else if (formType === 'mock-records') {
      const mockNumber = values.mockNumber === 'custom' ? '' : values.mockNumber;
      const existing = env.data.mockRecords.filter((record) => record.class_name === values.className
        && record.academic_year === values.academicYear
        && record.term === values.term
        && (mockNumber ? Number(record.mock_number) === Number(mockNumber)
          : record.custom_name.toLowerCase() === String(values.customName || '').trim().toLowerCase())
        && Number(record.id) !== Number(form.dataset.id));
      if (existing.length && !window.confirm('Some students already have results for this mock. Saving will replace their existing results. Continue?')) {
        return true;
      }
      const result = await env.call(window.nineAs.academics.saveMocks, {
        ...values, id: form.dataset.id, overwriteExisting: existing.length > 0,
        mockNumber, published: form.elements.published?.checked,
        students: collectMockStudents(form)
      });
      ui.closeModal();
      env.notify(`${result.saved} mock result${result.saved === 1 ? '' : 's'} saved.`);
    } else {
      return false;
    }
    await env.reload('academics');
    return true;
  }

  async function exportRecords(type, data, env) {
    const records = type === 'records'
      ? data.recordSheets.filter((record) => recordMatches(record))
      : type === 'exams'
        ? data.examRecordSheets.filter((record) => examMatches(record))
        : data.mockRecords.filter((record) => mockMatches(record));
    if (!records.length) {
      env.notify('There are no matching records to export.', 'error');
      return;
    }
    const result = await env.call(window.nineAs.academics.export, { type, ids: records.map((record) => record.id) });
    if (result?.filePath) env.notify(`CSV exported to ${result.filePath}`);
  }

  async function click(action, target, env) {
    const data = env.data;
    if (action === 'academics-view') {
      activeView = target.dataset.view;
      env.render();
      return true;
    }
    if (action === 'academic-record-view') {
      recordView = target.dataset.view;
      env.render();
      return true;
    }
    if (action === 'academic-exam-view') {
      examView = target.dataset.view;
      env.render();
      return true;
    }
    if (action === 'academic-mock-view') {
      mockView = target.dataset.view;
      env.render();
      return true;
    }
    if (action === 'reset-record-filters') {
      recordFilters = { className: '', schoolYear: '', term: '', status: '', searchTerm: '' };
      env.render();
      return true;
    }
    if (action === 'reset-exam-filters') {
      examFilters = { className: '', schoolYear: '', term: '', status: '', searchTerm: '' };
      env.render();
      return true;
    }
    if (action === 'reset-mock-filters') {
      mockFilters = { className: '', academicYear: '', term: '', mock: '', published: '', searchTerm: '' };
      env.render();
      return true;
    }
    if (action === 'create-record') {
      openRecordForm(data, env);
      return true;
    }
    if (action === 'create-exam-record') {
      openExamRecordForm(data);
      return true;
    }
    if (action === 'import-tutor-scores') {
      return importTutorScores(target, env);
    }
    if (action === 'edit-record') {
      openRecordForm(data, env, data.recordSheets.find((record) => record.id === Number(target.dataset.id)));
      return true;
    }
    if (action === 'show-record') {
      openAcademicReport(data.recordSheets.find((record) => record.id === Number(target.dataset.id)), data);
      return true;
    }
    if (action === 'edit-exam-record') {
      openExamRecordForm(data, data.examRecordSheets.find((record) => record.id === Number(target.dataset.id)));
      return true;
    }
    if (action === 'show-exam-record') {
      openExamReport(data.examRecordSheets.find((record) => record.id === Number(target.dataset.id)), data);
      return true;
    }
    if (action === 'toggle-record-status') {
      await env.call(window.nineAs.academics.setRecordStatus, { id: target.dataset.id, status: target.dataset.status });
      env.notify(`Academic record ${target.dataset.status}.`);
      await env.reload('academics');
      return true;
    }
    if (action === 'toggle-exam-record-status') {
      await env.call(window.nineAs.academics.setExamRecordStatus, { id: target.dataset.id, status: target.dataset.status });
      env.notify(`Exam record ${target.dataset.status}.`);
      await env.reload('academics');
      return true;
    }
    if (action === 'delete-record' || action === 'restore-record') {
      const deleted = action === 'delete-record';
      if (deleted && !window.confirm('Move this academic record to Deleted? It can be restored later.')) return true;
      await env.call(window.nineAs.academics.setRecordDeleted, { id: target.dataset.id, deleted });
      env.notify(deleted ? 'Academic record moved to Deleted.' : 'Academic record restored.');
      await env.reload('academics');
      return true;
    }
    if (action === 'delete-exam-record' || action === 'restore-exam-record') {
      const deleted = action === 'delete-exam-record';
      if (deleted && !window.confirm('Move this exam record to Deleted? It can be restored later.')) return true;
      await env.call(window.nineAs.academics.setExamRecordDeleted, { id: target.dataset.id, deleted });
      env.notify(deleted ? 'Exam record moved to Deleted.' : 'Exam record restored.');
      await env.reload('academics');
      return true;
    }
    if (action === 'create-mock') {
      openMockForm(data);
      return true;
    }
    if (action === 'edit-mock') {
      openMockForm(data, data.mockRecords.find((record) => record.id === Number(target.dataset.id)));
      return true;
    }
    if (action === 'show-mock') {
      openMockReport(data.mockRecords.find((record) => record.id === Number(target.dataset.id)), data);
      return true;
    }
    if (action === 'toggle-mock-status') {
      await env.call(window.nineAs.academics.setMockStatus, {
        id: target.dataset.id, published: target.dataset.published === 'true'
      });
      env.notify(`Mock result ${target.dataset.published === 'true' ? 'published' : 'unpublished'}.`);
      await env.reload('academics');
      return true;
    }
    if (action === 'delete-mock' || action === 'restore-mock') {
      const deleted = action === 'delete-mock';
      if (deleted && !window.confirm('Move this mock result to Deleted? It can be restored later.')) return true;
      await env.call(window.nineAs.academics.setMockDeleted, { id: target.dataset.id, deleted });
      env.notify(deleted ? 'Mock result moved to Deleted.' : 'Mock result restored.');
      await env.reload('academics');
      return true;
    }
    if (action === 'export-records') {
      await exportRecords('records', data, env);
      return true;
    }
    if (action === 'export-exams') {
      await exportRecords('exams', data, env);
      return true;
    }
    if (action === 'export-mocks') {
      await exportRecords('mocks', data, env);
      return true;
    }
    if (action === 'print-academic-report' || action === 'print-exam-report'
      || action === 'print-mock-report' || action === 'print-mock-results') {
      window.print();
      return true;
    }
    if (action === 'import-tutor-exam-scores') {
      return importTutorExamScores(target, env);
    }
    if (action === 'edit-term') {
      openTerm(data.terms.find((term) => term.id === Number(target.dataset.id)));
      return true;
    }
    if (action === 'edit-subject') {
      openSubject(data.subjects.find((subject) => subject.id === Number(target.dataset.id)));
      return true;
    }
    return false;
  }

  function change(event, env) {
    const input = event.target.closest('[name="className"]');
    if (!input || !input.form) return;
    const form = input.form;
    if (form.dataset.form === 'academic-record-sheet' && !form.dataset.id) {
      const subjects = subjectsForClass(env.data, input.value);
      const students = env.data.students.filter((student) => student.status === 'Active' && student.class_name === input.value);
      if (!subjects.length || !students.length) {
        input.value = form.dataset.classSelected;
        return;
      }
      const oldGroups = [...form.querySelectorAll('[data-entry-student]')];
      const hasData = oldGroups.some((group) => [...group.querySelectorAll('[data-mark-field], [name$="-attendance"], [name$="-promoted"], [name$="-remarks"]')]
        .some((field) => field.value !== ''));
      if (hasData && !window.confirm('Changing the class replaces the displayed student entry rows. Continue?')) {
        input.value = form.dataset.classSelected;
        return;
      }
      const year = form.elements.schoolYear.value;
      const term = form.elements.term.value;
      const daysInSession = form.elements.daysInSession.value;
      const vacationDate = form.elements.vacationDate.value;
      const nextTermBegins = form.elements.nextTermBegins.value;
      const status = form.elements.status.value;
      openRecordForm(env.data, env, null, input.value);
      const modalForm = document.querySelector('#modal-root form[data-form="academic-record-sheet"]');
      if (modalForm) {
        modalForm.elements.schoolYear.value = year;
        modalForm.elements.term.value = term;
        modalForm.elements.daysInSession.value = daysInSession;
        modalForm.elements.vacationDate.value = vacationDate;
        modalForm.elements.nextTermBegins.value = nextTermBegins;
        modalForm.elements.status.value = status;
      }
      return;
    }
    if (form.dataset.form === 'exam-record-sheet' && !form.dataset.id) {
      const students = env.data.students.filter((student) => student.status === 'Active' && student.class_name === input.value);
      if (!students.length) {
        input.value = form.dataset.classSelected;
        return;
      }
      const year = form.elements.schoolYear.value;
      const term = form.elements.term.value;
      const daysInSession = form.elements.daysInSession.value;
      const vacationDate = form.elements.vacationDate.value;
      const nextTermBegins = form.elements.nextTermBegins.value;
      const status = form.elements.status.value;
      const hasData = [...form.querySelectorAll('[data-exam-mark], [name$="-attendance"], [name$="-promoted"], [name$="-remarks"]')]
        .some((field) => field.value !== '');
      if (hasData && !window.confirm('Changing the class replaces the displayed student entry rows. Continue?')) {
        input.value = form.dataset.classSelected;
        return;
      }
      openExamRecordForm(env.data, null, input.value);
      const examForm = document.querySelector('#modal-root form[data-form="exam-record-sheet"]');
      if (examForm) {
        examForm.elements.schoolYear.value = year;
        examForm.elements.term.value = term;
        examForm.elements.daysInSession.value = daysInSession;
        examForm.elements.vacationDate.value = vacationDate;
        examForm.elements.nextTermBegins.value = nextTermBegins;
        examForm.elements.status.value = status;
      }
      return;
    }
    if (form.dataset.form === 'mock-records' && !form.dataset.id) {
      const students = env.data.students.filter((student) => student.status === 'Active' && student.class_name === input.value);
      if (!students.length) {
        input.value = form.dataset.classSelected;
        return;
      }
      const year = form.elements.academicYear.value;
      const term = form.elements.term.value;
      const mockNumber = form.elements.mockNumber.value;
      const customName = form.elements.customName.value;
      const hasData = [...form.querySelectorAll('[data-mark-field], [data-student-remarks]')]
        .some((field) => field.value !== '');
      if (hasData && !window.confirm('Changing the class replaces the displayed student entry rows. Continue?')) {
        input.value = form.dataset.classSelected;
        return;
      }
      const published = form.elements.published.checked;
      openMockForm(env.data, null, input.value);
      const mockForm = document.querySelector('#modal-root form[data-form="mock-records"]');
      if (mockForm) {
        mockForm.elements.academicYear.value = year;
        mockForm.elements.term.value = term;
        mockForm.elements.mockNumber.value = mockNumber;
        mockForm.elements.customName.value = customName;
        mockForm.elements.customName.disabled = mockNumber !== 'custom';
        mockForm.elements.customName.required = mockNumber === 'custom';
        mockForm.elements.published.checked = published;
      }
    }
  }

  function changeMockNumber(event) {
    const selector = event.target.closest('select[name="mockNumber"]');
    if (!selector) return;
    const custom = selector.form.elements.customName;
    custom.required = selector.value === 'custom';
    custom.disabled = selector.value !== 'custom';
  }

  window.NineAsPortals.academics = Object.freeze({ render, submit, click, change, changeMockNumber });
})();
