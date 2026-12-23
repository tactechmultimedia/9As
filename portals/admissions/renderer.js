(function () {
  const ui = window.NineAsUI;

  function render(data) {
    const rows = data.applications.length ? data.applications.map((row) => `<tr data-search="${ui.escape([
      row.application_no, row.first_name, row.other_names, row.last_name, row.class_name, row.guardian_phone
    ].join(' ').toLowerCase())}">
      <td><strong>${ui.escape(row.application_no)}</strong><span class="subtext">${ui.date(row.created_at)}</span></td>
      <td><strong>${ui.escape(`${row.first_name} ${row.other_names} ${row.last_name}`.replace(/\s+/g, ' ').trim())}</strong>
        <span class="subtext">${ui.escape(row.gender || 'Gender not recorded')}</span></td>
      <td>${ui.escape(row.class_name)}</td><td>${ui.escape(row.guardian_name || '—')}
        <span class="subtext">${ui.escape(row.guardian_phone || '')}</span></td>
      <td>${ui.badge(row.status)}</td><td><div class="row-actions">
        ${row.status !== 'Accepted' ? `<button class="button small" data-action="admission-status" data-id="${row.id}" data-status="Accepted">Accept</button>` : '<span class="muted">Enrolled</span>'}
        ${row.status === 'Pending' ? `<button class="button danger small" data-action="admission-status" data-id="${row.id}" data-status="Rejected">Reject</button>` : ''}
      </div></td></tr>`).join('')
      : ui.emptyRow(6, 'No applications yet', 'Add an applicant to begin the admissions register.');

    return `${ui.heading('Admissions', 'Review applications and admit new learners. Acceptance adds the learner to the student register.',
      '<button class="button accent" data-action="new-admission">+ New application</button>')}
      <section class="panel"><div class="panel-head"><div><h3>Applications</h3>
        <p>${data.applications.length} application${data.applications.length === 1 ? '' : 's'} recorded</p></div>
        <input class="search-input" data-filter="admissions" placeholder="Search applications" aria-label="Search applications"></div>
        <div class="table-wrap"><table><thead><tr><th>Application</th><th>Applicant</th><th>Applying for</th>
          <th>Guardian</th><th>Status</th><th>Actions</th></tr></thead><tbody>${rows}</tbody></table></div></section>`;
  }

  function openApplication(env) {
    const classes = env.setup.classes.length
      ? env.setup.classes
      : ['Nursery 1', 'Nursery 2', 'KG 1', 'KG 2', 'Basic 1', 'Basic 2', 'Basic 3', 'Basic 4', 'Basic 5', 'Basic 6', 'JHS 1', 'JHS 2', 'JHS 3'];
    const classField = env.setup.classes.length
      ? ui.selectField('Applying for class', 'className', classes)
      : ui.textField('Applying for class', 'className', '', { required: true });
    ui.openModal('New admission application', `<form data-form="admission-create" data-portal="admissions">
      <div class="form-grid">
        ${ui.textField('First name', 'firstName', '', { required: true })}
        ${ui.textField('Last name', 'lastName', '', { required: true })}
        ${ui.textField('Other names', 'otherNames')}
        ${ui.selectField('Gender', 'gender', [{ value: '', label: 'Not specified' }, 'Female', 'Male', 'Other'], '', false)}
        ${ui.textField('Date of birth', 'dateOfBirth', '', { type: 'date' })}
        ${classField}
        ${ui.textField('Guardian name', 'guardianName')}
        ${ui.textField('Guardian phone', 'guardianPhone', '', { type: 'tel' })}
        <div class="field full"><label for="application-address">Address</label><textarea id="application-address" name="address"></textarea></div>
      </div><div class="form-actions"><button type="button" class="button secondary" data-action="close-modal">Cancel</button>
        <button class="button" type="submit">Save application</button></div></form>`, true);
  }

  async function submit(form, values, env) {
    if (form.dataset.form !== 'admission-create') return false;
    await env.call(window.nineAs.admissions.save, values);
    ui.closeModal();
    env.notify('Admission application saved.');
    await env.reload('admissions');
    return true;
  }

  async function click(action, target, env) {
    if (action === 'new-admission') {
      openApplication(env);
      return true;
    }
    if (action !== 'admission-status') return false;
    const status = target.dataset.status;
    if (status === 'Accepted' && !window.confirm('Accept this application and create a student record?')) return true;
    await env.call(window.nineAs.admissions.setStatus, { id: target.dataset.id, status });
    env.notify(status === 'Accepted' ? 'Application accepted and student enrolled.' : 'Application rejected.');
    await env.reload('admissions');
    return true;
  }

  window.NineAsPortals.admissions = Object.freeze({ render, submit, click });
})();
