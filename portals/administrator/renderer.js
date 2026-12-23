(function () {
  const ui = window.NineAsUI;
  const portalLabels = [
    { id: 'admissions', label: 'Admissions' },
    { id: 'students', label: 'Students' },
    { id: 'academics', label: 'Academics' },
    { id: 'finance', label: 'Finance' },
    { id: 'tutors', label: 'Tutors' },
    { id: 'administrator', label: 'Administrator' }
  ];

  function render(data, env) {
    const availablePortals = env.portals.filter((portal) => env.user.role === 'super_admin'
      || env.user.permissions.includes(portal.id));
    const users = data.users.map((user) => {
      const canManage = user.role !== 'super_admin' && user.id !== env.user.id
        && (env.user.role === 'super_admin' || user.role !== 'administrator');
      const assignments = user.assignedClasses.length
        ? `${user.assignedClasses.join(', ')}${user.assignedSubjects.length ? ` · ${user.assignedSubjects.join(', ')}` : ''}`
        : 'No teaching assignments';
      return `<tr><td><strong>${ui.escape(user.name)}</strong><span class="subtext">${ui.escape(user.email)}</span></td>
        <td>${ui.escape(user.role.replace('_', ' '))}${user.department ? `<span class="subtext">${ui.escape(user.department)}</span>` : ''}</td>
        <td>${ui.badge(user.active ? 'Active' : 'Inactive')}</td>
        <td><div class="permission-list">${user.permissions.map((id) =>
          `<span class="badge">${ui.escape(portalLabels.find((portal) => portal.id === id)?.label || id)}</span>`
        ).join('') || '<span class="muted">No portal access</span>'}</div>
          <span class="subtext">${ui.escape(assignments)}</span></td>
        <td>${canManage ? `<button class="button secondary small" data-action="edit-user" data-id="${user.id}">Edit access</button>
          <button class="button ${user.active ? 'danger' : 'secondary'} small" data-action="toggle-user"
            data-id="${user.id}" data-active="${user.active ? 'false' : 'true'}">${user.active ? 'Deactivate' : 'Activate'}</button>` : '—'}</td>
      </tr>`;
    }).join('') || ui.emptyRow(5, 'No user accounts', 'Create staff accounts and assign the portals they need.');
    const classRows = data.classes.map((name) => `<span class="badge">${ui.escape(name)}</span>`).join('')
      || '<span class="muted">No classes added yet.</span>';
    return `${ui.heading('Administrator', 'Manage school branding, classes, user accounts, and portal-level access.')}
      <div class="split-grid">
        <section class="panel"><div class="panel-head"><div><h3>School details and logos</h3><p>School marks are stored in the local database.</p></div></div>
          <div class="panel-body">
            <form data-form="school-name" data-portal="administrator"><div class="form-grid">
              ${ui.textField('School name', 'schoolName', env.schoolName, { required: true, full: true })}
            </div><div class="form-actions"><button class="button" type="submit">Save school name</button></div></form>
            <form data-form="school-logos" data-portal="administrator" class="school-logo-form">
              <div class="form-grid">
                ${ui.textField('Replace primary school logo', 'primaryLogo', '', { type: 'file', accept: 'image/png,image/jpeg,image/webp' })}
                ${ui.textField('Replace second school logo', 'secondaryLogo', '', { type: 'file', accept: 'image/png,image/jpeg,image/webp' })}
              </div><p class="muted">PNG, JPEG, or WebP; maximum 2 MB per image. Leave a field empty to keep its current logo.</p>
              <div class="form-actions"><button class="button secondary" type="submit">Save logos</button></div>
            </form>
          </div>
        </section>
        <section class="panel"><div class="panel-head"><div><h3>School classes</h3><p>${data.classes.length} class levels used</p></div></div>
          <div class="panel-body"><form data-form="school-class" data-portal="administrator" class="inline-form">
            ${ui.textField('Add a class', 'name', '', { required: true })}
            <button class="button" type="submit">Add class</button>
          </form><div class="class-tags">${classRows}</div></div>
        </section>
      </div>
      <section class="panel"><div class="panel-head"><div><h3>Create a user</h3><p>Tutor access requires at least one class and subject assignment.</p></div></div>
        <div class="panel-body"><form data-form="user-create" data-portal="administrator">
          <div class="form-grid">
            ${ui.textField('Full name', 'name', '', { required: true })}
            ${ui.textField('Email address', 'email', '', { type: 'email', required: true })}
            ${ui.textField('Temporary password (10+ characters)', 'password', '', { type: 'password', required: true })}
            ${env.user.role === 'super_admin'
              ? ui.selectField('Account type', 'role', [{ value: 'staff', label: 'Staff' }, { value: 'administrator', label: 'School administrator' }])
              : '<input type="hidden" name="role" value="staff">'}
            ${ui.textField('Department', 'department')}
            <div class="field full"><label>Portal permissions</label>
              ${ui.checks('permissions', portalLabels.filter((portal) => availablePortals.some((allowed) => allowed.id === portal.id)))}
            </div>
            <div class="field full"><label>Assigned classes</label>${ui.checks('assignedClasses', data.classes)}</div>
            <div class="field full"><label>Assigned subjects</label>${ui.checks('assignedSubjects', data.subjects.map((subject) => ({
              value: subject.code, label: `${subject.name} (${subject.code})`
            })))}</div>
          </div><div class="form-actions"><button class="button" type="submit">Create account</button></div>
        </form></div>
      </section>
      <section class="panel"><div class="panel-head"><div><h3>User accounts</h3><p>${data.users.length} account${data.users.length === 1 ? '' : 's'} · Super administrator access cannot be changed here.</p></div>
        <input class="search-input" data-filter="admin-users" placeholder="Search users" aria-label="Search users"></div>
        <div class="table-wrap"><table><thead><tr><th>User</th><th>Account type</th><th>Status</th><th>Portal / teaching access</th><th>Actions</th></tr></thead>
          <tbody>${users}</tbody></table></div></section>`;
  }

  async function submit(form, values, env) {
    const formType = form.dataset.form;
    const formData = new FormData(form);
    if (formType === 'school-name') {
      const result = await env.call(window.nineAs.users.updateSchoolName, values);
      env.state.schoolName = result.schoolName;
      env.notify('School name updated.');
    } else if (formType === 'school-logos') {
      const primaryLogo = await env.readLogo(form.elements.primaryLogo.files[0]);
      const secondaryLogo = await env.readLogo(form.elements.secondaryLogo.files[0]);
      await env.call(window.nineAs.saveSchoolLogos, { primaryLogo, secondaryLogo });
      env.state.branding = await env.call(window.nineAs.schoolBranding);
      env.notify('School logos updated.');
    } else if (formType === 'school-class') {
      await env.call(window.nineAs.saveSchoolClass, values);
      env.setup = await env.call(window.nineAs.schoolSetupData);
      env.notify('School class added.');
    } else if (formType === 'user-create') {
      values.permissions = formData.getAll('permissions');
      values.assignedClasses = formData.getAll('assignedClasses');
      values.assignedSubjects = formData.getAll('assignedSubjects');
      await env.call(window.nineAs.users.create, values);
      env.notify('User account created.');
    } else if (formType === 'user-update') {
      values.id = form.dataset.id;
      values.permissions = formData.getAll('permissions');
      values.assignedClasses = formData.getAll('assignedClasses');
      values.assignedSubjects = formData.getAll('assignedSubjects');
      await env.call(window.nineAs.users.update, values);
      env.notify('User permissions updated.');
    } else {
      return false;
    }
    await env.reload('administrator');
    return true;
  }

  function editUser(user, env) {
    const canAssign = env.user.role === 'super_admin'
      ? portalLabels
      : portalLabels.filter((portal) => env.user.permissions.includes(portal.id));
    ui.openModal(`Edit access · ${user.name}`, `<form data-form="user-update" data-portal="administrator" data-id="${user.id}">
      <div class="form-grid">
        ${ui.textField('Department', 'department', user.department || '')}
        <div class="field full"><label>Portal permissions</label>${ui.checks('permissions', canAssign, user.permissions)}</div>
        <div class="field full"><label>Assigned classes</label>${ui.checks('assignedClasses', env.data.classes, user.assignedClasses)}</div>
        <div class="field full"><label>Assigned subjects</label>${ui.checks('assignedSubjects', env.data.subjects.map((subject) => ({
          value: subject.code, label: `${subject.name} (${subject.code})`
        })), user.assignedSubjects)}</div>
      </div><div class="form-actions"><button class="button secondary" type="button" data-action="close-modal">Cancel</button>
        <button class="button" type="submit">Save access</button></div></form>`, true);
  }

  async function click(action, target, env) {
    if (action === 'edit-user') {
      const user = env.data.users.find((row) => row.id === Number(target.dataset.id));
      if (user) editUser(user, env);
      return true;
    }
    if (action === 'toggle-user') {
      await env.call(window.nineAs.users.update, {
        id: target.dataset.id, active: target.dataset.active === 'true'
      });
      env.notify(target.dataset.active === 'true' ? 'User account activated.' : 'User account deactivated.');
      await env.reload('administrator');
      return true;
    }
    return false;
  }

  window.NineAsPortals.administrator = Object.freeze({ render, submit, click });
})();
