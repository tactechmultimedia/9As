(function () {
  const ui = window.NineAsUI;
  const columns = [
    { id: 'studentId', label: 'Student ID', default: true },
    { id: 'studentName', label: 'Full Name', default: true },
    { id: 'gender', label: 'Gender', default: true },
    { id: 'dob', label: 'Date of Birth', default: false },
    { id: 'class', label: 'Class', default: true },
    { id: 'year', label: 'Year', default: true },
    { id: 'status', label: 'Status', default: true },
    { id: 'admissionDate', label: 'Admission Date', default: false },
    { id: 'motherName', label: "Mother's Name", default: false },
    { id: 'motherContact', label: "Mother's Contact", default: false },
    { id: 'fatherName', label: "Father's Name", default: false },
    { id: 'fatherContact', label: "Father's Contact", default: false },
    { id: 'guardian', label: 'Guardian', default: false },
    { id: 'parentEmail', label: 'Parent Email', default: false }
  ];
  const defaultColumns = columns.filter((column) => column.default).map((column) => column.id);
  const validPageSizes = [10, 20, 50, 100];
  let view = 'query';
  let lastEnvironment;

  function defaultQuery() {
    return {
      columns: [...defaultColumns],
      classFilter: '',
      statusFilter: '',
      yearFilter: '',
      genderFilter: '',
      searchTerm: '',
      reportTitle: '',
      sortColumn: 'studentName',
      sortDirection: 'asc',
      pageSize: 20,
      page: 1
    };
  }

  let query = defaultQuery();

  function queryFromConfig(config = {}) {
    const selected = Array.isArray(config.columns)
      ? config.columns.filter((id) => columns.some((column) => column.id === id))
      : [...defaultColumns];
    return {
      ...defaultQuery(),
      ...config,
      columns: selected.length ? [...new Set(selected)] : [...defaultColumns],
      classFilter: String(config.classFilter || ''),
      statusFilter: String(config.statusFilter || ''),
      yearFilter: String(config.yearFilter || ''),
      genderFilter: String(config.genderFilter || ''),
      searchTerm: String(config.searchTerm || ''),
      reportTitle: String(config.reportTitle || ''),
      sortColumn: columns.some((column) => column.id === config.sortColumn) ? config.sortColumn : 'studentName',
      sortDirection: config.sortDirection === 'desc' ? 'desc' : 'asc',
      pageSize: validPageSizes.includes(Number(config.pageSize)) ? Number(config.pageSize) : 20,
      page: 1
    };
  }

  function queryConfig() {
    const { page, ...config } = query;
    return { ...config, columns: [...config.columns] };
  }

  function studentStatus(student) {
    return student.deleted_at ? 'Archived' : student.status || 'Active';
  }

  function fullName(student) {
    return [student.first_name, student.other_names, student.last_name].filter(Boolean).join(' ');
  }

  function columnValue(student, columnId) {
    const values = {
      studentId: student.student_no,
      studentName: fullName(student),
      gender: student.gender || 'Not specified',
      dob: student.date_of_birth,
      class: student.class_name,
      year: student.school_year,
      status: studentStatus(student),
      admissionDate: student.admission_date,
      motherName: student.mother_name,
      motherContact: student.mother_phone,
      fatherName: student.father_name,
      fatherContact: student.father_phone,
      guardian: student.guardian_name,
      parentEmail: student.parent_email
    };
    return values[columnId] ?? '';
  }

  function searchableText(student) {
    return [
      ...columns.map((column) => columnValue(student, column.id)),
      student.mother_residence,
      student.father_residence,
      student.address,
      student.guardian_phone,
      student.deleted_at
    ].filter(Boolean).join(' ').toLocaleLowerCase();
  }

  function filteredStudents(data) {
    const searchTerm = query.searchTerm.trim().toLocaleLowerCase();
    return data.students.filter((student) => {
      const status = studentStatus(student);
      if (query.statusFilter === 'Archived') {
        if (status !== 'Archived') return false;
      } else {
        if (status === 'Archived') return false;
        if (query.statusFilter && query.statusFilter !== 'All' && status !== query.statusFilter) return false;
      }
      if (query.classFilter && student.class_name !== query.classFilter) return false;
      if (query.yearFilter && student.school_year !== query.yearFilter) return false;
      if (query.genderFilter) {
        const gender = String(student.gender || '').trim().toLocaleLowerCase();
        if (query.genderFilter === 'Not specified') {
          if (gender) return false;
        } else if (query.genderFilter === 'Other') {
          if (!gender || gender === 'male' || gender === 'female') return false;
        } else if (gender !== query.genderFilter.toLocaleLowerCase()) {
          return false;
        }
      }
      return !searchTerm || searchableText(student).includes(searchTerm);
    }).sort((left, right) => {
      const leftValue = String(columnValue(left, query.sortColumn) || '').toLocaleLowerCase();
      const rightValue = String(columnValue(right, query.sortColumn) || '').toLocaleLowerCase();
      return leftValue.localeCompare(rightValue, undefined, { numeric: true })
        * (query.sortDirection === 'asc' ? 1 : -1);
    });
  }

  function selectOptions(items, selected, allLabel) {
    return `<option value="">${ui.escape(allLabel)}</option>${items.map((item) => {
      const value = typeof item === 'string' ? item : item.value;
      const label = typeof item === 'string' ? item : item.label;
      return `<option value="${ui.escape(value)}" ${value === selected ? 'selected' : ''}>${ui.escape(label)}</option>`;
    }).join('')}`;
  }

  function filterField(label, name, items, selected, allLabel) {
    return `<label class="student-query-filter"><span>${ui.escape(label)}</span>
      <select data-query-filter="${ui.escape(name)}">${selectOptions(items, selected, allLabel)}</select></label>`;
  }

  function renderColumns() {
    return columns.map((column) => `<label class="query-column-option">
      <input type="checkbox" data-query-column="${column.id}" ${query.columns.includes(column.id) ? 'checked' : ''}>
      <span>${ui.escape(column.label)}</span></label>`).join('');
  }

  function renderSavedQueries(data, env) {
    const savedQueries = data.savedQueries || [];
    if (!savedQueries.length) return '<p class="muted">No saved queries yet. Create one above.</p>';
    return savedQueries.map((saved) => {
      const canDelete = saved.visibility === 'private'
        ? saved.userId === env.user.id
        : ['super_admin', 'administrator'].includes(env.user.role);
      return `<div class="saved-query-item">
        <button class="button secondary small" data-action="load-saved-query" data-id="${saved.id}">
          ${ui.escape(saved.name)} <span class="saved-query-scope">${saved.visibility === 'shared' ? 'Shared' : 'Mine'}</span>
        </button>
        ${canDelete ? `<button class="button danger small" data-action="delete-saved-query" data-id="${saved.id}"
          aria-label="Delete saved query ${ui.escape(saved.name)}">×</button>` : ''}
      </div>`;
    }).join('');
  }

  function renderResultTable(students) {
    const totalPages = Math.max(1, Math.ceil(students.length / query.pageSize));
    query.page = Math.min(query.page, totalPages);
    if (!students.length) {
      return `<div class="empty-state"><strong>No records found</strong>Try changing a filter or search term.</div>`;
    }

    const start = (query.page - 1) * query.pageSize;
    const pageRows = students.slice(start, start + query.pageSize);
    const headers = query.columns.map((columnId) => {
      const column = columns.find((item) => item.id === columnId);
      const direction = query.sortColumn === columnId
        ? (query.sortDirection === 'asc' ? ' ↑' : ' ↓')
        : ' ↕';
      return `<th><button class="query-sort-button" data-action="sort-query" data-column="${columnId}">
        ${ui.escape(column.label)}${direction}</button></th>`;
    }).join('');
    const rows = pageRows.map((student) => `<tr>
      ${query.columns.map((columnId) => {
        const value = columnValue(student, columnId);
        if (columnId === 'status') {
          const status = studentStatus(student);
          return `<td>${ui.badge(status)}</td>`;
        }
        return `<td>${ui.escape(columnId === 'dob' || columnId === 'admissionDate' ? (value ? ui.date(value) : '—') : (value || '—'))}</td>`;
      }).join('')}
      <td class="student-query-actions">
        <button class="button secondary small" data-action="edit-student" data-id="${student.id}">Edit</button>
        ${student.deleted_at
          ? `<button class="button secondary small" data-action="student-delete" data-id="${student.id}" data-deleted="false">Restore</button>`
          : `<button class="button danger small" data-action="student-delete" data-id="${student.id}" data-deleted="true">Archive</button>`}
      </td>
    </tr>`).join('');

    return `<div class="student-query-table-wrap"><table class="student-query-table">
      <thead><tr>${headers}<th>Actions</th></tr></thead><tbody>${rows}</tbody></table></div>
      <div class="query-pagination">
        <span>Showing ${start + 1} to ${Math.min(start + query.pageSize, students.length)} of ${students.length}</span>
        <div class="query-pagination-controls">
          <button class="button secondary small" data-action="query-page" data-direction="prev" ${query.page <= 1 ? 'disabled' : ''}>‹ Prev</button>
          <span>Page ${query.page} of ${totalPages}</span>
          <button class="button secondary small" data-action="query-page" data-direction="next" ${query.page >= totalPages ? 'disabled' : ''}>Next ›</button>
        </div>
        <label class="query-page-size">Rows
          <select data-query-page-size>${validPageSizes.map((size) =>
    `<option value="${size}" ${query.pageSize === size ? 'selected' : ''}>${size} per page</option>`
  ).join('')}</select>
        </label>
      </div>`;
  }

  function renderQuery(data, env) {
    const classOptions = [...new Set([
      ...(data.classes || []),
      ...data.students.map((student) => student.class_name).filter(Boolean)
    ])].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    const yearOptions = [...new Set(data.students.map((student) => student.school_year).filter(Boolean))]
      .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
    const results = filteredStudents(data);
    const hasAllColumns = query.columns.length === columns.length;
    const statsButton = env.user.role === 'super_admin'
      ? '<button class="button secondary" data-action="student-statistics">Student Stats</button>'
      : '';
    const actions = `${statsButton}<button class="button accent" data-action="new-student">+ Add student</button>`;

    return `${ui.heading('Students · Query Builder', 'Build, filter, save, and export custom student reports.', actions)}
      <section class="panel student-query-builder">
        <div class="panel-body">
          <h3 class="student-query-title">Build Your Custom Query</h3>
          <div class="query-column-heading"><strong>Select columns to display</strong>
            <button class="link-button" data-action="toggle-all-columns">${hasAllColumns ? 'Restore default columns' : 'Select all'}</button>
          </div>
          <div class="query-column-selector">${renderColumns()}</div>
          <h3 class="student-query-title">Basic filters</h3>
          <div class="student-query-filters">
            ${filterField('Class', 'classFilter', classOptions, query.classFilter, 'All Classes')}
            ${filterField('Status', 'statusFilter', [
              { value: 'Active', label: 'Active' },
              { value: 'Complete', label: 'Complete' },
              { value: 'Inactive', label: 'Inactive' },
              { value: 'Archived', label: 'Archived' }
            ], query.statusFilter, 'All Statuses')}
            ${filterField('Year', 'yearFilter', yearOptions, query.yearFilter, 'All Years')}
            ${filterField('Gender', 'genderFilter', [
              { value: 'Male', label: 'Male' },
              { value: 'Female', label: 'Female' },
              { value: 'Other', label: 'Other' },
              { value: 'Not specified', label: 'Not specified' }
            ], query.genderFilter, 'All Genders')}
          </div>
          <input class="student-query-search" type="search" data-query-search value="${ui.escape(query.searchTerm)}"
            placeholder="Search across all fields (name, ID, parents, contacts...)"
            aria-label="Search all student fields">
          <div class="student-query-actions-row">
            <button class="button" data-action="run-query">▶ Run Query</button>
            <button class="button secondary" data-action="reset-query">↶ Reset</button>
            <button class="button success" data-action="export-query">Export CSV</button>
            <button class="button warning" data-action="save-query">Save Current Query</button>
          </div>
        </div>
      </section>
      <section class="panel"><div class="panel-body">
        <h3 class="student-query-title">Saved Queries</h3>
        <div class="saved-query-list">${renderSavedQueries(data, env)}</div>
      </div></section>
      <section class="panel"><div class="panel-body">
        <h3 class="student-query-title">Report Options</h3>
        <div class="student-report-options">
          <label>Report title (optional)
            <input type="text" data-query-report-title value="${ui.escape(query.reportTitle)}"
              maxlength="160" placeholder="e.g., Active Basic 1 Students"></label>
          <button class="button danger" data-action="export-query-pdf">Print / Save as PDF</button>
        </div>
        <p class="muted">Use the print dialog to print or save the filtered results as a PDF.</p>
      </div></section>
      <section class="panel query-results-panel">
        <div class="panel-head"><div><h3>Query Results</h3></div>
          <span class="query-result-count">${results.length} record${results.length === 1 ? '' : 's'} found</span></div>
        <div class="panel-body">${renderResultTable(results)}</div>
      </section>`;
  }

  function statTable(status, statistics) {
    const summary = statistics.summaries[status];
    const rows = summary.rows.map((row) => `<tr><td>${ui.escape(row.className)}</td>
      <td>${row.male}</td><td>${row.female}</td><td>${row.other + row.unspecified}</td><td>${row.total}</td></tr>`).join('');
    return `<section class="student-stat-section"><h3>${ui.escape(status)} Students Statistics</h3>
      <div class="student-query-table-wrap"><table class="student-query-table student-stat-table">
        <thead><tr><th>Class</th><th>Male</th><th>Female</th><th>Other / unrecorded</th><th>Total</th></tr></thead>
        <tbody>${rows || '<tr><td colspan="5" class="muted">No student records in this category.</td></tr>'}
          <tr class="student-stat-total"><th>Total</th><td>${summary.totals.male}</td><td>${summary.totals.female}</td>
            <td>${summary.totals.other + summary.totals.unspecified}</td><td>${summary.totals.total}</td></tr>
        </tbody></table></div></section>`;
  }

  function renderStatistics(data, env) {
    const stats = data.statistics;
    if (!stats) throw new Error('Student statistics are unavailable.');
    const categories = ['Active', 'Inactive', 'Complete'];
    const grand = stats.grandGenderTotals;
    return `${ui.heading('Student Statistics', 'Student totals grouped by status, class, and gender.',
      '<button class="button secondary" data-action="student-query-view">← Back to Query</button>')}
      <div id="student-statistics-print">
        <div class="student-stat-cards">
          ${categories.map((status) => `<article class="student-stat-card"><span>Total ${ui.escape(status)} Students</span>
            <strong>${stats.counts[status]}</strong></article>`).join('')}
          <article class="student-stat-card"><span>Grand Total</span><strong>${stats.counts.GrandTotal}</strong></article>
        </div>
        ${categories.map((status) => statTable(status, stats)).join('')}
        <section class="student-stat-section"><h3>Grand Total Summary</h3>
          <div class="student-query-table-wrap"><table class="student-query-table student-stat-table">
            <thead><tr><th>Category</th><th>Male</th><th>Female</th><th>Other / unrecorded</th><th>Total</th></tr></thead>
            <tbody>${categories.map((status) => {
              const totals = stats.summaries[status].totals;
              return `<tr><td>${ui.escape(status)} Students</td><td>${totals.male}</td><td>${totals.female}</td>
                <td>${totals.other + totals.unspecified}</td><td>${totals.total}</td></tr>`;
            }).join('')}
              <tr class="student-stat-total"><th>Grand Total</th><td>${grand.male}</td><td>${grand.female}</td>
                <td>${grand.other + grand.unspecified}</td><td>${grand.total}</td></tr>
            </tbody></table></div>
        </section>
        <p class="student-archive-note">${stats.counts.Archived} archived record${stats.counts.Archived === 1 ? '' : 's'} excluded from current student totals.</p>
        <footer class="student-report-footer">A Product of Tac Tech Multimedia · Contact Support: <strong>0240 443 532</strong></footer>
      </div>
      <div class="student-stat-actions">
        <button class="button secondary" data-action="print-student-statistics">Print</button>
        <button class="button success" data-action="export-student-statistics">Export CSV</button>
      </div>`;
  }

  function render(data, env) {
    lastEnvironment = env;
    if (env.user.role !== 'super_admin' && view === 'statistics') view = 'query';
    return view === 'statistics' ? renderStatistics(data, env) : renderQuery(data, env);
  }

  function fields(student, classes) {
    const classField = classes.length
      ? ui.selectField('Current class', 'className', classes, student.class_name || '')
      : ui.selectField('Current class', 'className', [
        'Nursery 1', 'Nursery 2', 'KG 1', 'KG 2', 'Basic 1', 'Basic 2', 'Basic 3',
        'Basic 4', 'Basic 5', 'Basic 6', 'JHS 1', 'JHS 2', 'JHS 3'
      ], student.class_name || '');
    return `<div class="form-grid">
      ${ui.textField('Student ID (auto-generated if blank)', 'studentNo', student.student_no || '', { full: true })}
      ${ui.imageField('Student photo', 'photo', student.photo || '', { full: true })}
      ${ui.textField('First name', 'firstName', student.first_name || '', { required: true, sanitize: 'person-name' })}
      ${ui.textField('Last name', 'lastName', student.last_name || '', { required: true, sanitize: 'person-name' })}
      ${ui.textField('Other names', 'otherNames', student.other_names || '', { sanitize: 'person-name' })}
      ${ui.selectField('Gender', 'gender', [{ value: '', label: 'Not specified' }, 'Female', 'Male', 'Other'], student.gender || '', false)}
      ${ui.textField('Date of birth', 'dateOfBirth', student.date_of_birth || '', { type: 'date' })}
      ${classField}
      ${ui.textField('Academic year', 'schoolYear', student.school_year || '')}
      ${ui.textField('Admission date', 'admissionDate', student.admission_date || '', { type: 'date' })}
      ${ui.textField('Guardian name', 'guardianName', student.guardian_name || '', { sanitize: 'person-name' })}
      ${ui.textField('Guardian phone', 'guardianPhone', student.guardian_phone || '', { type: 'tel', sanitize: 'phone' })}
      ${ui.textField("Mother's name", 'motherName', student.mother_name || '', { sanitize: 'person-name' })}
      ${ui.textField("Mother's phone", 'motherPhone', student.mother_phone || '', { type: 'tel', sanitize: 'phone' })}
      ${ui.textField("Mother's residence", 'motherResidence', student.mother_residence || '')}
      ${ui.textField("Father's name", 'fatherName', student.father_name || '', { sanitize: 'person-name' })}
      ${ui.textField("Father's phone", 'fatherPhone', student.father_phone || '', { type: 'tel', sanitize: 'phone' })}
      ${ui.textField("Father's residence", 'fatherResidence', student.father_residence || '')}
      ${ui.textField('Parent email', 'parentEmail', student.parent_email || '', { type: 'email', full: true })}
      <div class="field full"><label for="student-address">Address</label>
        <textarea id="student-address" name="address">${ui.escape(student.address || '')}</textarea></div>
      ${student.id && !student.deleted_at
        ? ui.selectField('Student status', 'status', ['Active', 'Inactive', 'Complete'], student.status, false)
        : ''}
    </div>`;
  }

  function openStudent(student, env) {
    const editing = Boolean(student);
    ui.openModal(editing ? 'Edit student record' : 'New student admission', `<form data-form="student-save"
      data-portal="students" ${editing ? `data-id="${student.id}"` : ''}>
      ${fields(student || {}, env.data.classes)}
      <div class="form-actions"><button type="button" class="button secondary" data-action="close-modal">Cancel</button>
        <button class="button" type="submit">Save student</button></div></form>`, true);
  }

  function reportMarkup(students, env) {
    const title = query.reportTitle.trim() || 'Student Report';
    const selectedColumns = query.columns.map((id) => columns.find((column) => column.id === id)).filter(Boolean);
    const headers = selectedColumns.map((column) => `<th>${ui.escape(column.label)}</th>`).join('');
    const rows = students.map((student) => `<tr>${selectedColumns.map((column) => {
      const value = columnValue(student, column.id);
      return `<td>${ui.escape(column.id === 'dob' || column.id === 'admissionDate'
        ? (value ? ui.date(value) : '—') : (value || '—'))}</td>`;
    }).join('')}</tr>`).join('');
    return `<article id="student-query-print">
      <header class="student-print-header"><h1>${ui.escape(env.schoolName || 'School')}</h1>
        <h2>${ui.escape(title)}</h2><p>Generated ${ui.escape(new Date().toLocaleString())}</p></header>
      <p class="student-print-count">${students.length} record${students.length === 1 ? '' : 's'}</p>
      <div class="student-query-table-wrap"><table class="student-query-table">
        <thead><tr>${headers}</tr></thead><tbody>${rows}</tbody></table></div>
      <footer class="student-report-footer">A Product of Tac Tech Multimedia · Contact Support: <strong>0240 443 532</strong></footer>
    </article>`;
  }

  function openStudentReport(env) {
    const students = filteredStudents(env.data);
    if (!students.length) {
      env.notify('There are no student records to include in this report.', 'error');
      return;
    }
    ui.openModal('Student report', `${reportMarkup(students, env)}
      <div class="form-actions"><button class="button" data-action="print-student-report">Print / Save as PDF</button></div>`, true);
  }

  function openSaveQuery() {
    ui.openModal('Save Query', `<form data-form="student-query-save" data-portal="students">
      <div class="form-grid">${ui.textField('Query name', 'name', '', { required: true, maxLength: 80 })}</div>
      <div class="form-actions"><button type="button" class="button secondary" data-action="close-modal">Cancel</button>
        <button class="button" type="submit">Save query</button></div></form>`);
  }

  async function submit(form, values, env) {
    if (form.dataset.form === 'student-query-save') {
      await env.call(window.nineAs.students.saveQuery, { name: values.name, config: queryConfig() });
      ui.closeModal();
      env.notify('Student query saved.');
      await env.reload('students');
      return true;
    }
    if (form.dataset.form !== 'student-save') return false;
    const photo = await env.readImage(form.elements.photo.files[0]);
    if (photo) values.photo = photo;
    await env.call(window.nineAs.students.save, { ...values, id: form.dataset.id });
    ui.closeModal();
    env.notify('Student record saved.');
    await env.reload('students');
    return true;
  }

  function change(event) {
    const target = event.target;
    if (target.matches('[data-query-column]')) {
      const id = target.dataset.queryColumn;
      if (target.checked) {
        if (!query.columns.includes(id)) query.columns.push(id);
      } else {
        query.columns = query.columns.filter((column) => column !== id);
      }
      if (!query.columns.length) {
        target.checked = true;
        query.columns = [id];
        lastEnvironment?.notify('Select at least one result column.', 'error');
      }
      query.page = 1;
      lastEnvironment?.render();
    } else if (target.matches('[data-query-filter]')) {
      query[target.dataset.queryFilter] = target.value;
      query.page = 1;
    } else if (target.matches('[data-query-page-size]')) {
      query.pageSize = Number(target.value);
      query.page = 1;
      lastEnvironment?.render();
    }
  }

  function input(event) {
    if (event.target.matches('[data-query-search]')) query.searchTerm = event.target.value;
    if (event.target.matches('[data-query-report-title]')) query.reportTitle = event.target.value;
  }

  async function click(action, target, env) {
    if (action === 'new-student') {
      openStudent(null, env);
      return true;
    }
    if (action === 'edit-student') {
      const student = env.data.students.find((row) => row.id === Number(target.dataset.id));
      if (student) openStudent(student, env);
      return true;
    }
    if (action === 'student-statistics') {
      if (env.user.role !== 'super_admin') throw new Error('Student statistics are restricted to the Super Admin.');
      view = 'statistics';
      env.render();
      return true;
    }
    if (action === 'student-query-view') {
      view = 'query';
      env.render();
      return true;
    }
    if (action === 'run-query') {
      query.page = 1;
      env.render();
      return true;
    }
    if (action === 'reset-query') {
      query = defaultQuery();
      env.render();
      return true;
    }
    if (action === 'toggle-all-columns') {
      query.columns = query.columns.length === columns.length
        ? [...defaultColumns]
        : columns.map((column) => column.id);
      query.page = 1;
      env.render();
      return true;
    }
    if (action === 'sort-query') {
      const column = target.dataset.column;
      if (query.sortColumn === column) query.sortDirection = query.sortDirection === 'asc' ? 'desc' : 'asc';
      else {
        query.sortColumn = column;
        query.sortDirection = 'asc';
      }
      query.page = 1;
      env.render();
      return true;
    }
    if (action === 'query-page') {
      query.page += target.dataset.direction === 'next' ? 1 : -1;
      env.render();
      return true;
    }
    if (action === 'save-query') {
      openSaveQuery();
      return true;
    }
    if (action === 'load-saved-query') {
      const saved = (env.data.savedQueries || []).find((item) => item.id === Number(target.dataset.id));
      if (saved) {
        query = queryFromConfig(saved.config);
        view = 'query';
        env.render();
      }
      return true;
    }
    if (action === 'delete-saved-query') {
      if (!window.confirm('Delete this saved student query?')) return true;
      await env.call(window.nineAs.students.deleteQuery, { id: target.dataset.id });
      env.notify('Saved query deleted.');
      await env.reload('students');
      return true;
    }
    if (action === 'export-query') {
      const result = await env.call(window.nineAs.students.exportQuery, queryConfig());
      if (result) env.notify(`Exported ${result.count} student record${result.count === 1 ? '' : 's'} to ${result.filePath}.`);
      return true;
    }
    if (action === 'export-query-pdf') {
      openStudentReport(env);
      return true;
    }
    if (action === 'print-student-report' || action === 'print-student-statistics') {
      window.print();
      return true;
    }
    if (action === 'export-student-statistics') {
      const result = await env.call(window.nineAs.students.exportStats);
      if (result) env.notify(`Student statistics exported to ${result.filePath}.`);
      return true;
    }
    if (action === 'student-delete') {
      const deleted = target.dataset.deleted === 'true';
      if (deleted && !window.confirm('Archive this student record? The record remains available for restoration.')) return true;
      await env.call(window.nineAs.students.setDeleted, { id: target.dataset.id, deleted });
      env.notify(deleted ? 'Student archived.' : 'Student restored.');
      await env.reload('students');
      return true;
    }
    return false;
  }

  window.NineAsPortals.students = Object.freeze({ render, submit, click, change, input });
})();
