(function () {
  const ui = window.NineAsUI;
  let statusFilter = 'All';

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
    </div>`;
  }

  function render(data) {
    const students = data.students.filter((student) => {
      if (statusFilter === 'Archived') return Boolean(student.deleted_at);
      if (student.deleted_at) return false;
      return statusFilter === 'All' || student.status === statusFilter;
    });
    const rows = students.length ? students.map((row) => `<tr data-search="${ui.escape([
      row.student_no, row.first_name, row.other_names, row.last_name, row.class_name,
      row.guardian_phone, row.parent_email
    ].join(' ').toLowerCase())}">
      <td><strong>${ui.escape(row.student_no)}</strong></td>
      <td><strong>${ui.escape(`${row.first_name} ${row.other_names} ${row.last_name}`.replace(/\s+/g, ' ').trim())}</strong>
        <span class="subtext">${ui.escape(row.gender || 'Gender not recorded')}</span></td>
      <td>${ui.escape(row.class_name)}<span class="subtext">${ui.escape(row.school_year || '')}</span></td>
      <td>${ui.escape(row.guardian_name || '—')}<span class="subtext">${ui.escape(row.guardian_phone || row.parent_email || '')}</span></td>
      <td>${row.deleted_at ? ui.badge('Archived') : ui.badge(row.status)}</td>
      <td><div class="row-actions">
        <button class="button secondary small" data-action="edit-student" data-id="${row.id}">Edit</button>
        ${!row.deleted_at ? `<button class="button secondary small" data-action="student-status" data-id="${row.id}"
          data-status="${row.status === 'Active' ? 'Inactive' : 'Active'}">Set ${row.status === 'Active' ? 'inactive' : 'active'}</button>` : ''}
        ${row.deleted_at
          ? `<button class="button secondary small" data-action="student-delete" data-id="${row.id}" data-deleted="false">Restore</button>`
          : `<button class="button danger small" data-action="student-delete" data-id="${row.id}" data-deleted="true">Archive</button>`}
      </div></td></tr>`).join('')
      : ui.emptyRow(6, 'No students in this view', 'Add a student or change the register filter.');
    const counts = {
      All: data.students.filter((student) => !student.deleted_at).length,
      Active: data.students.filter((student) => !student.deleted_at && student.status === 'Active').length,
      Inactive: data.students.filter((student) => !student.deleted_at && student.status === 'Inactive').length,
      Archived: data.students.filter((student) => Boolean(student.deleted_at)).length
    };
    const tabs = Object.entries(counts).map(([name, count]) => `
      <button class="button ${statusFilter === name ? '' : 'secondary'} small" data-action="student-filter" data-filter-value="${name}">
        ${name} (${count})</button>`).join('');
    return `${ui.heading('Students', 'Maintain learner profiles, family contacts, class placement, and archived records.',
      '<button class="button accent" data-action="new-student">+ Add student</button>')}
      <section class="panel"><div class="panel-head"><div><h3>Student register</h3><p>${data.students.length} student records</p></div>
        <input class="search-input" data-filter="students" placeholder="Search students" aria-label="Search students"></div>
        <div class="panel-body"><div class="toolbar student-tabs">${tabs}</div></div>
        <div class="table-wrap"><table><thead><tr><th>Student ID</th><th>Student</th><th>Class / year</th>
          <th>Guardian</th><th>Status</th><th>Actions</th></tr></thead><tbody>${rows}</tbody></table></div></section>`;
  }

  function openStudent(student, env) {
    const editing = Boolean(student);
    ui.openModal(editing ? 'Edit student record' : 'New student admission', `<form data-form="student-save"
      data-portal="students" ${editing ? `data-id="${student.id}"` : ''}>
      ${fields(student || {}, env.data.classes)}
      <div class="form-actions"><button type="button" class="button secondary" data-action="close-modal">Cancel</button>
        <button class="button" type="submit">Save student</button></div></form>`, true);
  }

  async function submit(form, values, env) {
    if (form.dataset.form !== 'student-save') return false;
    const photo = form.elements.photo.files[0];
    if (photo) values.photo = await env.readImage(photo);
    await env.call(window.nineAs.students.save, { ...values, id: form.dataset.id });
    ui.closeModal();
    env.notify('Student record saved.');
    await env.reload('students');
    return true;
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
    if (action === 'student-filter') {
      statusFilter = target.dataset.filterValue;
      env.render();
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
    if (action === 'student-status') {
      await env.call(window.nineAs.students.setStatus, { id: target.dataset.id, status: target.dataset.status });
      env.notify(`Student marked ${target.dataset.status.toLowerCase()}.`);
      await env.reload('students');
      return true;
    }
    return false;
  }

  window.NineAsPortals.students = Object.freeze({ render, submit, click });
})();
