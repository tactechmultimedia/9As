(function () {
  const ui = window.NineAsUI;

  function render(data) {
    const currentTerm = data.terms.find((term) => term.is_current);
    const terms = data.terms.length ? data.terms.map((term) => `<div class="mini-row">
      <div><strong>${ui.escape(term.name)} · ${ui.escape(term.school_year)}</strong>
        <small>${term.is_current ? 'Current term' : `${ui.date(term.start_date)} – ${ui.date(term.end_date)}`}</small></div>
      <div class="row-actions">${term.is_current ? ui.badge('Current') : ''}
        <button class="button secondary small" data-action="edit-term" data-id="${term.id}">Edit</button></div></div>`).join('')
      : '<p class="muted">No terms configured yet.</p>';
    const subjects = data.subjects.length ? data.subjects.map((subject) => `<div class="mini-row">
      <div><strong>${ui.escape(subject.name)} <span class="muted">(${ui.escape(subject.code)})</span></strong>
        <small>${ui.escape(subject.class_level || 'All classes')}</small></div>
      <button class="button secondary small" data-action="edit-subject" data-id="${subject.id}">Edit</button></div>`).join('')
      : '<p class="muted">No subjects configured yet.</p>';
    const rows = data.records.length ? data.records.map((record) => `<tr data-search="${ui.escape([
      record.student_no, record.first_name, record.last_name, record.term_name, record.school_year, record.subject_name
    ].join(' ').toLowerCase())}">
      <td><strong>${ui.escape(record.student_no)}</strong><span class="subtext">${ui.escape(`${record.first_name} ${record.last_name}`)}</span></td>
      <td>${ui.escape(record.term_name)} ${ui.escape(record.school_year)}</td><td>${ui.escape(record.subject_name)}</td>
      <td><strong>${ui.escape(record.score)} / ${ui.escape(record.max_score)}</strong></td>
      <td>${record.max_score ? `${Math.round(record.score / record.max_score * 100)}%` : '—'}</td>
      <td>${ui.escape(record.remarks || '—')}</td></tr>`).join('')
      : ui.emptyRow(6, 'No academic scores recorded', 'Add a term, subject, and student score to get started.');

    const students = data.students.filter((student) => student.status === 'Active' && !student.deleted_at)
      .map((student) => ({ value: student.id, label: `${student.student_no} · ${student.first_name} ${student.last_name}` }));
    const termOptions = data.terms.map((term) => ({ value: term.id, label: `${term.name} ${term.school_year}${term.is_current ? ' · Current' : ''}` }));
    const subjectOptions = data.subjects.map((subject) => ({ value: subject.id, label: `${subject.name} (${subject.code})` }));
    const scoreForm = students.length && termOptions.length && subjectOptions.length ? `<form data-form="academic-record" data-portal="academics">
      <div class="form-grid three">
        ${ui.selectField('Student', 'studentId', students)}
        ${ui.selectField('Term', 'termId', termOptions, currentTerm?.id || termOptions[0].value)}
        ${ui.selectField('Subject', 'subjectId', subjectOptions)}
        ${ui.textField('Score', 'score', '', { type: 'number', required: true, min: '0', step: '0.01' })}
        ${ui.textField('Maximum score', 'maxScore', '100', { type: 'number', required: true, min: '0.01', step: '0.01' })}
        ${ui.textField('Remarks', 'remarks')}
      </div><div class="form-actions"><button class="button" type="submit">Save score</button></div></form>`
      : '<p class="muted">Add an active student, a term, and a subject before recording scores.</p>';

    return `${ui.heading('Academics', 'Configure academic years, terms, and subjects, then review student assessment records.')}
      <div class="split-grid"><div>
        <section class="panel"><div class="panel-head"><div><h3>Academic terms</h3>
          <p>${currentTerm ? `Current: ${ui.escape(currentTerm.name)} ${ui.escape(currentTerm.school_year)}` : 'Set the term used for reporting'}</p></div></div>
          <div class="panel-body"><form data-form="term-create" data-portal="academics"><div class="form-grid">
            ${ui.textField('Term name', 'name', '', { required: true })}
            ${ui.textField('School year', 'schoolYear', new Date().getFullYear() + '/' + (new Date().getFullYear() + 1), { required: true })}
            ${ui.textField('Start date', 'startDate', '', { type: 'date' })}
            ${ui.textField('End date', 'endDate', '', { type: 'date' })}
            <label class="check-option"><input type="checkbox" name="isCurrent"> Set as current term</label>
          </div><div class="form-actions"><button class="button small" type="submit">Add term</button></div></form>
          <div class="mini-list">${terms}</div></div>
        </section>
        <section class="panel"><div class="panel-head"><div><h3>Subjects</h3><p>${data.subjects.length} subject${data.subjects.length === 1 ? '' : 's'}</p></div></div>
          <div class="panel-body"><form data-form="subject-create" data-portal="academics"><div class="form-grid">
            ${ui.textField('Subject name', 'name', '', { required: true })}
            ${ui.textField('Subject code', 'code', '', { required: true })}
            ${ui.textField('Class level', 'classLevel')}
          </div><div class="form-actions"><button class="button small" type="submit">Add subject</button></div></form>
          <div class="mini-list">${subjects}</div></div></section>
      </div>
      <section class="panel"><div class="panel-head"><div><h3>Record an academic score</h3>
        <p>For detailed class assessment books, use the Tutors portal.</p></div></div>
        <div class="panel-body">${scoreForm}</div></section>
      </div>
      <section class="panel"><div class="panel-head"><div><h3>Academic records</h3><p>Scores by student, term, and subject</p></div>
        <input class="search-input" data-filter="academic-records" placeholder="Search records" aria-label="Search academic records"></div>
        <div class="table-wrap"><table><thead><tr><th>Student</th><th>Term</th><th>Subject</th><th>Score</th><th>Percentage</th><th>Remarks</th></tr></thead>
          <tbody>${rows}</tbody></table></div></section>`;
  }

  function openTerm(term, env) {
    const editing = Boolean(term);
    ui.openModal(editing ? 'Edit academic term' : 'Add academic term', `<form data-form="term-create"
      data-portal="academics" ${editing ? `data-id="${term.id}"` : ''}>
      <div class="form-grid">
        ${ui.textField('Term name', 'name', term?.name || '', { required: true })}
        ${ui.textField('School year', 'schoolYear', term?.school_year || '', { required: true })}
        ${ui.textField('Start date', 'startDate', term?.start_date || '', { type: 'date' })}
        ${ui.textField('End date', 'endDate', term?.end_date || '', { type: 'date' })}
        <label class="check-option"><input type="checkbox" name="isCurrent" ${term?.is_current ? 'checked' : ''}> Set as current term</label>
      </div><div class="form-actions"><button type="button" class="button secondary" data-action="close-modal">Cancel</button>
        <button class="button" type="submit">Save term</button></div></form>`);
  }

  function openSubject(subject, env) {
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

  async function submit(form, values, env) {
    const formType = form.dataset.form;
    if (formType === 'term-create') {
      await env.call(window.nineAs.academics.saveTerm, { ...values, id: form.dataset.id, isCurrent: form.elements.isCurrent?.checked });
      ui.closeModal();
      env.notify('Academic term saved.');
    } else if (formType === 'subject-create') {
      await env.call(window.nineAs.academics.saveSubject, { ...values, id: form.dataset.id });
      ui.closeModal();
      env.notify('Subject saved.');
    } else if (formType === 'academic-record') {
      await env.call(window.nineAs.academics.saveRecord, values);
      env.notify('Academic score saved.');
    } else {
      return false;
    }
    await env.reload('academics');
    return true;
  }

  async function click(action, target, env) {
    if (action === 'edit-term') {
      openTerm(env.data.terms.find((term) => term.id === Number(target.dataset.id)), env);
      return true;
    }
    if (action === 'edit-subject') {
      openSubject(env.data.subjects.find((subject) => subject.id === Number(target.dataset.id)), env);
      return true;
    }
    return false;
  }

  window.NineAsPortals.academics = Object.freeze({ render, submit, click });
})();
