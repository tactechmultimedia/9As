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
  const accountTypeLabels = {
    super_admin: 'Super Administrator',
    department_admin: 'Department Administrator',
    staff: 'Department Staff',
    teacher: 'Teacher'
  };

  function availablePortals(env) {
    return env.portals.filter((portal) => env.user.role === 'super_admin'
      || env.user.permissions.includes(portal.id));
  }

  function userTeachingAssignments(user) {
    return user.teachingAssignments || Object.fromEntries((user.assignedClasses || []).map((className) => [
      className, user.assignedSubjects || []
    ]));
  }

  function teachingAssignmentFields(data, env, selected = {}, hidden = true) {
    const actorAssignments = env.user.role === 'super_admin'
      ? Object.fromEntries(data.classes.map((className) => [className, data.subjects.map((subject) => subject.code)]))
      : userTeachingAssignments(env.user);
    const selectedAssignments = userTeachingAssignments(selected);
    const groups = Object.entries(actorAssignments).flatMap(([className, codes]) => {
      if (!data.classes.includes(className)) return [];
      const subjects = data.subjects.filter((subject) => codes.includes(subject.code)
        && (!subject.class_level || subject.class_level.toLocaleLowerCase() === className.toLocaleLowerCase()));
      if (!subjects.length) return [];
      const options = subjects.map((subject) => ({
        value: JSON.stringify([className, subject.code]),
        label: `${subject.name} (${subject.code})`
      }));
      const selectedValues = (selectedAssignments[className] || [])
        .map((code) => JSON.stringify([className, code]));
      return [`<fieldset class="tutor-assignment-class"><legend>${ui.escape(className)}</legend>
        ${ui.checks('teachingAssignments', options, selectedValues)}</fieldset>`];
    }).join('');
    return `<div class="field full tutor-assignment-fields" data-user-role-field="assignments" ${hidden ? 'hidden' : ''}><label>Class and subject assignments</label>
      ${groups ? `<div class="tutor-assignment-grid">${groups}</div>`
      : '<p class="muted">No class and subject assignments are available to assign.</p>'}
      <p class="muted">A user can enter marks only for the subjects selected within each assigned class.</p></div>`;
  }

  function departmentField(selected = '', required = true, hidden = false) {
    const choices = [
      { value: 'admission', label: 'Admissions' },
      { value: 'academic', label: 'Academics' },
      { value: 'finance', label: 'Finance' }
    ];
    if (selected && !choices.some((choice) => choice.value === selected)) {
      choices.push({ value: selected, label: selected });
    }
    return `<div class="field full" data-user-role-field="department" ${hidden ? 'hidden' : ''}>
      <label for="department">Department${required ? ' *' : ''}</label>
      <select id="department" name="department" ${required ? 'required' : ''}>
        ${choices.map((choice) => `<option value="${ui.escape(choice.value)}"
          ${choice.value === selected ? 'selected' : ''}>${ui.escape(choice.label)}</option>`).join('')}
      </select></div>`;
  }

  function accountTypeField(env) {
    const choices = env.user.role === 'super_admin'
      ? ['staff', 'teacher', 'department_admin', 'super_admin']
      : ['staff', ...(env.user.permissions.includes('tutors') ? ['teacher'] : [])];
    return `<div class="field full"><label for="accountType">Role *</label>
      <select id="accountType" name="accountType" data-user-account-type required>
        ${choices.map((type) => `<option value="${type}" ${type === 'staff' ? 'selected' : ''}>
          ${accountTypeLabels[type]}</option>`).join('')}
      </select></div>`;
  }

  function accountTypeOf(user) {
    return user.accountType || (user.role === 'super_admin'
      ? 'super_admin' : user.role === 'administrator' ? 'department_admin' : 'staff');
  }

  function readTeachingAssignments(formData) {
    const assignments = {};
    for (const value of formData.getAll('teachingAssignments')) {
      let parsed;
      try {
        parsed = JSON.parse(value);
      } catch {
        throw new Error('A teaching assignment is invalid. Reopen the form and try again.');
      }
      if (!Array.isArray(parsed) || parsed.length !== 2
        || parsed.some((part) => typeof part !== 'string')) {
        throw new Error('A teaching assignment is invalid. Reopen the form and try again.');
      }
      const [className, subjectCode] = parsed;
      assignments[className] ||= [];
      assignments[className].push(subjectCode);
    }
    return assignments;
  }

  function schoolProfilePanel(data, env) {
    const profile = data.schoolProfile || {};
    const logos = env.state?.branding?.logos || {};
    const logoAccept = 'image/png,image/jpeg,image/webp,image/svg+xml,.svg';
    return `<section class="school-profile-panel"><form data-form="school-profile" data-portal="administrator">
      <h4>Required school identity</h4>
      <div class="form-grid">
        ${ui.textField('Official school name', 'schoolName', profile.schoolName || env.schoolName, { required: true, full: true, maxLength: 160 })}
        ${ui.textField('School motto / slogan', 'motto', profile.motto, { required: true, full: true, maxLength: 250 })}
        ${ui.textField('School type / ownership', 'ownershipType', profile.ownershipType, {
          required: true, placeholder: 'For example: Public, Private, Mission', maxLength: 100
        })}
        ${ui.textField('School code / GES Registration ID', 'schoolCode', profile.schoolCode, { required: true, maxLength: 80 })}
        ${ui.imageField('Change primary school crest / logo', 'primaryLogo', logos.primary, {
          full: true, removable: false, accept: logoAccept,
          help: 'PNG, JPEG, WebP, or SVG; maximum 2 MB. SVG files are safely converted to WebP.'
        })}
        ${ui.imageField('Second school logo (optional)', 'secondaryLogo', logos.secondary, {
          full: true, accept: logoAccept,
          help: 'Leave unchanged to keep the current image; remove it to clear the optional logo.'
        })}
      </div>
      <details class="profile-optional-fields"><summary>Optional school details</summary>
        <div class="form-grid">
          ${ui.textField('Physical address', 'physicalAddress', profile.physicalAddress, { full: true, maxLength: 500 })}
          ${ui.textField('GhanaPost GPS digital address', 'digitalAddress', profile.digitalAddress, { maxLength: 80 })}
          ${ui.textField('Town / city', 'townCity', profile.townCity, { maxLength: 100 })}
          ${ui.textField('Region', 'region', profile.region, { maxLength: 100 })}
          ${ui.textField('Postal address', 'postalAddress', profile.postalAddress, { full: true, maxLength: 250 })}
          ${ui.textField('Circuit', 'circuit', profile.circuit, { maxLength: 120 })}
          ${ui.textField('District / municipal education office', 'district', profile.district, { maxLength: 160 })}
          ${ui.textField('Primary phone number', 'primaryPhone', profile.primaryPhone, { type: 'tel', maxLength: 40 })}
          ${ui.textField('Second phone number', 'secondaryPhone', profile.secondaryPhone, { type: 'tel', maxLength: 40 })}
          ${ui.textField('WhatsApp number', 'whatsappNumber', profile.whatsappNumber, { type: 'tel', maxLength: 40 })}
          ${ui.textField('Official email address', 'officialEmail', profile.officialEmail, { type: 'email', maxLength: 254 })}
          ${ui.textField('School website', 'website', profile.website, { type: 'url', maxLength: 254 })}
          ${ui.textField('Headmaster / headmistress full name', 'headmasterName', profile.headmasterName, { maxLength: 160 })}
          <label class="profile-signature-toggle"><input type="checkbox" name="useHeadmasterSignature"
            data-toggle-target="administrator-signature-fields" ${profile.useHeadmasterSignature ? 'checked' : ''}>
            Use a digital headmaster signature</label>
          <div id="administrator-signature-fields" class="full" ${profile.useHeadmasterSignature ? '' : 'hidden'}>
            ${ui.imageField('Headmaster signature image', 'headmasterSignature', profile.headmasterSignature, {
              full: true, accept: logoAccept, help: 'Optional PNG, JPEG, WebP, or SVG; maximum 2 MB.'
            })}
          </div>
          ${ui.textField('Bursar / accountant full name', 'bursarName', profile.bursarName, { maxLength: 160 })}
          ${ui.imageField('Official school stamp', 'officialStamp', profile.officialStamp, {
            full: true, accept: logoAccept, help: 'Optional PNG, JPEG, WebP, or SVG; maximum 2 MB.'
          })}
          ${ui.textField('Bank account name', 'bankAccountName', profile.bankAccountName, { maxLength: 160 })}
          ${ui.textField('Bank name', 'bankName', profile.bankName, { maxLength: 120 })}
          ${ui.textField('Bank branch', 'bankBranch', profile.bankBranch, { maxLength: 120 })}
          ${ui.textField('Bank account number', 'bankAccountNumber', profile.bankAccountNumber, { maxLength: 80 })}
          ${ui.textField('Mobile Money number', 'momoNumber', profile.momoNumber, { type: 'tel', maxLength: 40 })}
          ${ui.textField('Mobile Money Merchant ID', 'merchantId', profile.merchantId, { maxLength: 100 })}
          ${ui.textField('Tax / TIN number', 'tin', profile.tin, { maxLength: 80 })}
        </div>
      </details>
      <div class="form-actions">
        <button class="button secondary" type="button" data-action="close-modal">Cancel</button>
        <button class="button" type="submit">Save school profile</button>
      </div>
    </form></section>`;
  }

  function classesPanel(data) {
    const classRows = data.classes.map((name) => `<span class="badge">${ui.escape(name)}</span>`).join('')
      || '<span class="muted">No classes added yet.</span>';
    return `<section class="panel"><div class="panel-head"><div><h3>School classes</h3>
      <p>${data.classes.length} class levels used throughout 9As.</p></div></div>
      <div class="panel-body"><form data-form="school-class" data-portal="administrator" class="inline-form">
        ${ui.textField('Add a class', 'name', '', { required: true })}
        <button class="button secondary" type="button" data-action="close-modal">Cancel</button>
        <button class="button" type="submit">Add class</button>
      </form><div class="class-tags">${classRows}</div></div>
    </section>`;
  }

  function licensePanel(license) {
    const licenseEndDate = license.expiresAt || license.trialEndsAt;
    const licenseStatusLabel = {
      trial: 'Free trial',
      active: 'Active',
      grace: 'Renewal grace',
      expired: 'Read-only',
      invalid: 'License invalid',
      clock_rollback: 'Date check required',
      unavailable: 'Unavailable'
    }[license.status] || license.status;
    return `<section class="panel license-panel"><div class="panel-head"><div><h3>License and data backup</h3>
      <p>GH₵200 per computer per year after the 14-day free trial.</p></div>
      <span class="badge ${license.canWrite ? 'active' : 'inactive'}">${ui.escape(licenseStatusLabel)}</span></div>
      <div class="panel-body"><p class="license-message">${ui.escape(license.message)}</p>
        ${licenseEndDate ? `<p class="muted">Valid through: ${ui.escape(new Date(licenseEndDate).toLocaleDateString('en-GH'))}</p>` : ''}
        ${Number.isInteger(license.daysRemaining) ? `<p class="muted">${license.daysRemaining} day${license.daysRemaining === 1 ? '' : 's'} remaining.</p>` : ''}
        <div class="license-actions">
          <button class="button" type="button" data-action="export-license-request">Export activation request</button>
          <button class="button secondary" type="button" data-action="import-license">Import license file</button>
          <button class="button secondary" type="button" data-action="backup-school-database">Back up school database</button>
        </div>
        <p class="muted">Activation requests contain the school name, app version, and a device identifier only. Student records are never sent.</p>
      </div>
    </section>`;
  }

  function userCreatePanel(data, env, portals) {
    return `<section class="panel"><div class="panel-head"><div><h3>Create a user</h3>
      <p>Choose the account role to show the matching department or teaching assignments.</p></div></div>
      <div class="panel-body"><form data-form="user-create" data-portal="administrator">
        <div class="form-grid">
          ${ui.textField('Full name', 'name', '', { required: true, sanitize: 'person-name' })}
          ${ui.textField('Email address', 'email', '', { type: 'email', required: true })}
          ${ui.textField('Temporary password (10+ characters)', 'password', '', { type: 'password', required: true })}
          ${accountTypeField(env)}
          ${departmentField('admission')}
          <div class="field full" data-user-role-field="permissions">
            <label>Portal permissions</label>${ui.checks('permissions', portals)}</div>
          <p class="field full muted" data-user-role-field="super-admin-access" hidden>
            Super Administrators automatically receive every portal and all current and future classes and subjects.
          </p>
          ${(env.user.role === 'super_admin' || env.user.permissions.includes('tutors'))
            ? teachingAssignmentFields(data, env) : ''}
        </div>
        <div class="form-actions">
          <button class="button secondary" type="button" data-action="close-modal">Cancel</button>
          <button class="button" type="submit">Create account</button>
        </div>
      </form></div>
    </section>`;
  }

  function userAccountsPanel(data, env, portals) {
    const users = data.users.map((user) => {
      const canManage = user.role !== 'super_admin' && user.id !== env.user.id
        && (env.user.role === 'super_admin' || user.role !== 'administrator');
      const teachingAssignments = userTeachingAssignments(user);
      const assignmentLabels = user.role === 'super_admin' ? ['All classes and subjects']
        : Object.entries(teachingAssignments).map(([className, subjects]) =>
        `${className}: ${subjects.join(', ') || 'No subjects'}`);
      const assignments = assignmentLabels.join(' · ') || 'No teaching assignments';
      const search = [user.name, user.email, user.role, accountTypeOf(user), user.department, ...user.permissions,
        ...assignmentLabels, ...Object.values(teachingAssignments).flat()].join(' ').toLocaleLowerCase();
      return `<tr data-search="${ui.escape(search)}"><td><strong>${ui.escape(user.name)}</strong><span class="subtext">${ui.escape(user.email)}</span></td>
        <td>${ui.escape(accountTypeLabels[accountTypeOf(user)] || user.role.replace('_', ' '))}${user.department ? `<span class="subtext">${ui.escape(user.department)}</span>` : ''}</td>
        <td>${ui.badge(user.active ? 'Active' : 'Inactive')}</td>
        <td><div class="permission-list">${user.permissions.map((id) =>
          `<span class="badge">${ui.escape(portals.find((portal) => portal.id === id)?.label || id)}</span>`
        ).join('') || '<span class="muted">No portal access</span>'}</div>
          <span class="subtext">${ui.escape(assignments)}</span></td>
        <td>${canManage ? `<button class="button secondary small" data-action="edit-user" data-id="${user.id}">Edit access</button>
          <button class="button ${user.active ? 'danger' : 'secondary'} small" data-action="toggle-user"
            data-id="${user.id}" data-active="${user.active ? 'false' : 'true'}">${user.active ? 'Deactivate' : 'Activate'}</button>` : '—'}</td>
      </tr>`;
    }).join('') || ui.emptyRow(5, 'No user accounts', 'Create accounts with the roles and portal access they need.');
    return `<section class="panel"><div class="panel-head"><div><h3>User accounts</h3><p>${data.users.length} account${data.users.length === 1 ? '' : 's'} · Super administrator access cannot be changed here.</p></div>
        <input class="search-input" data-filter="admin-users" placeholder="Search users" aria-label="Search users"></div>
        <div class="table-wrap"><table><thead><tr><th>User</th><th>Account type</th><th>Status</th><th>Portal / teaching access</th><th>Actions</th></tr></thead>
            <tbody>${users}</tbody></table></div></section>`;
  }

  function systemAuditPanel(entries) {
    const rows = entries.map((entry) => {
      const timestamp = entry.created_at
        ? new Date(`${entry.created_at.replace(' ', 'T')}Z`).toLocaleString('en-GH') : '';
      const actor = [entry.actor_name, entry.actor_email].filter(Boolean).join(' · ');
      const detail = [entry.entity_type && `${entry.entity_type}${entry.entity_id ? ` #${entry.entity_id}` : ''}`,
        entry.details].filter(Boolean).join(' — ');
      const searchable = [timestamp, actor, entry.portal, entry.action, entry.outcome,
        entry.entity_type, entry.entity_id, entry.details, entry.source_channel].join(' ').toLocaleLowerCase();
      return `<tr data-search="${ui.escape(searchable)}">
        <td>${ui.escape(timestamp)}</td><td>${ui.escape(actor || 'Unknown user')}</td>
        <td>${ui.escape(entry.portal)}</td><td><strong>${ui.escape(entry.action)}</strong>
          <span class="subtext">${ui.escape(entry.source_channel || '')}</span></td>
        <td>${ui.badge(entry.outcome)}</td><td>${ui.escape(detail)}</td>
      </tr>`;
    }).join('') || ui.emptyRow(6, 'No system activity yet', 'Portal activity will appear here as users sign in and work.');
    return `<section class="panel system-audit-panel"><div class="panel-head"><div><h3>System Audit Logs</h3>
      <p>${entries.length} event${entries.length === 1 ? '' : 's'} · newest first. Passwords and credentials are never recorded.</p></div>
      <input class="search-input" data-filter="admin-audit" placeholder="Search activity"
        aria-label="Search audit activity"></div>
      <div class="table-wrap"><table><thead><tr><th>Time</th><th>User</th><th>Portal</th>
        <th>Action</th><th>Result</th><th>Affected record / details</th></tr></thead>
        <tbody>${rows}</tbody></table></div></section>`;
  }

  function featureCard(action, icon, title, description, detail) {
    return `<button type="button" class="admin-feature-card" data-action="${action}" aria-haspopup="dialog">
      <span class="admin-feature-icon" aria-hidden="true">${icon}</span>
      <span class="admin-feature-copy"><strong>${ui.escape(title)}</strong>
        <span>${ui.escape(description)}</span></span>
      <span class="admin-feature-detail">${ui.escape(detail)}</span>
      <span class="admin-feature-arrow" aria-hidden="true">›</span>
    </button>`;
  }

  function openFeature(action, env) {
    const portals = availablePortals(env);
    if (action === 'admin-open-profile') {
      ui.openModal('School Profile', schoolProfilePanel(env.data, env), true);
    } else if (action === 'admin-open-classes') {
      ui.openModal('School Classes', classesPanel(env.data));
    } else if (action === 'admin-open-user-create') {
      ui.openModal('Create User Account', userCreatePanel(env.data, env, portals), true);
    } else if (action === 'admin-open-users') {
      ui.openModal('User Accounts', userAccountsPanel(env.data, env, portalLabels), true);
    } else if (action === 'admin-open-license') {
      const license = env.license || { status: 'unavailable', canWrite: false, message: 'License status unavailable.' };
      ui.openModal('License and Data Backup', licensePanel(license));
    }
  }

  function render(data, env) {
    const license = env.license || { status: 'unavailable', canWrite: false, message: 'License status unavailable.' };
    const profile = data.schoolProfile || {};
    const activeUsers = data.users.filter((user) => user.active).length;
    const inactiveUsers = data.users.length - activeUsers;
    const logo = '<svg viewBox="0 0 24 24" fill="none"><path d="M3 9.5 12 4l9 5.5v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-10Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M8 21v-7h8v7M8 9h.01M12 9h.01M16 9h.01" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
    const classesIcon = '<svg viewBox="0 0 24 24" fill="none"><rect x="4" y="4" width="16" height="16" rx="2" stroke="currentColor" stroke-width="1.8"/><path d="M8 9h8M8 13h5M8 17h3" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
    const createUserIcon = '<svg viewBox="0 0 24 24" fill="none"><circle cx="9" cy="8" r="4" stroke="currentColor" stroke-width="1.8"/><path d="M3 20c.5-3.4 2.5-5 6-5 2 0 3.5.5 4.5 1.7M19 14v7m-3.5-3.5h7" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    const usersIcon = '<svg viewBox="0 0 24 24" fill="none"><circle cx="9" cy="8" r="3.5" stroke="currentColor" stroke-width="1.8"/><path d="M2.5 20c.5-3.4 2.7-5 6.5-5s6 1.6 6.5 5M16 5a3.5 3.5 0 0 1 0 6.8M17 15c2.7.3 4.2 1.9 4.5 5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
    const auditIcon = '<svg viewBox="0 0 24 24" fill="none"><path d="M5 4h14v16H5zM8 8h8M8 12h8M8 16h5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="m3 7 2-2m16 2-2-2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
    const backupIcon = '<svg viewBox="0 0 24 24" fill="none"><ellipse cx="12" cy="5" rx="8" ry="3" stroke="currentColor" stroke-width="1.8"/><path d="M4 5v7c0 1.7 3.6 3 8 3m8-10v4M4 12v7c0 1.7 3.6 3 8 3m8-7v5m-3-2.5h6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M4 8c0 1.7 3.6 3 8 3" stroke="currentColor" stroke-width="1.8"/></svg>';
    const licenseDetail = license.canWrite ? 'Writing enabled' : 'Read-only access';
    const featureCards = [
      featureCard('admin-open-profile', logo, 'School Profile',
        'Edit school identity, logos, contacts, officials, and payment details.',
        profile.schoolName || env.schoolName || 'Complete school details'),
      featureCard('admin-open-classes', classesIcon, 'School Classes',
        'Add and review the class levels used across the school portals.',
        `${data.classes.length} class${data.classes.length === 1 ? '' : 'es'} configured`),
      featureCard('admin-open-user-create', createUserIcon, 'Create User',
        'Create role-based accounts with the right department and access.',
        'New account'),
      featureCard('admin-open-users', usersIcon, 'User Accounts',
        'Review accounts, update permissions, and activate or deactivate users.',
        `${activeUsers} active · ${inactiveUsers} inactive`),
      ...(env.user.role === 'super_admin'
        ? [featureCard('admin-open-audit', auditIcon, 'System Audit Logs',
          'Trace sign-ins and actions performed across every portal.',
          'All portal activity')]
        : []),
      featureCard('admin-open-license', backupIcon, 'License & Data Backup',
        'Manage activation, check license status, and create an offline database backup.',
        licenseDetail)
    ].join('');
    return `${ui.heading('Administrator', 'Choose a settings area to manage your school and staff.')}
      <section class="admin-feature-grid" aria-label="Administrator settings">
        ${featureCards}
      </section>`;
  }

  async function submit(form, values, env) {
    const formType = form.dataset.form;
    const formData = new FormData(form);
    if (formType === 'school-profile') {
      const primaryLogo = await env.readImage(form.elements.primaryLogo.files[0]);
      const secondaryLogo = await env.readImage(form.elements.secondaryLogo.files[0]);
      const headmasterSignature = await env.readImage(form.elements.headmasterSignature.files[0]);
      const officialStamp = await env.readImage(form.elements.officialStamp.files[0]);
      const profile = await env.call(window.nineAs.saveSchoolProfile, {
        ...values, primaryLogo, secondaryLogo, headmasterSignature, officialStamp
      });
      env.state.schoolName = profile.schoolName;
      env.state.branding = await env.call(window.nineAs.schoolBranding);
      env.notify('School profile updated.');
    } else if (formType === 'school-class') {
      await env.call(window.nineAs.saveSchoolClass, values);
      env.setup = await env.call(window.nineAs.schoolSetupData);
      env.notify('School class added.');
    } else if (formType === 'user-create') {
      values.permissions = formData.getAll('permissions');
      if (form.querySelector('[name="teachingAssignments"]')) {
        values.teachingAssignments = readTeachingAssignments(formData);
      }
      await env.call(window.nineAs.users.create, values);
      env.notify('User account created.');
    } else if (formType === 'user-update') {
      values.id = form.dataset.id;
      values.permissions = formData.getAll('permissions');
      if (form.querySelector('[name="teachingAssignments"]')) {
        values.teachingAssignments = readTeachingAssignments(formData);
      }
      await env.call(window.nineAs.users.update, values);
      env.notify('User permissions updated.');
    } else {
      return false;
    }
    ui.closeModal();
    await env.reload('administrator');
    return true;
  }

  function editUser(user, env) {
    const canAssign = env.user.role === 'super_admin'
      ? portalLabels
      : portalLabels.filter((portal) => env.user.permissions.includes(portal.id));
    ui.openModal(`Edit access · ${user.name}`, `<form data-form="user-update" data-portal="administrator" data-id="${user.id}">
      <div class="form-grid">
        ${departmentField(user.department || '', false,
          !['staff', 'department_admin'].includes(accountTypeOf(user)))}
        <div class="field full"><label>Portal permissions</label>${ui.checks('permissions', canAssign, user.permissions)}</div>
        ${(env.user.role === 'super_admin' || env.user.permissions.includes('tutors'))
          ? teachingAssignmentFields(env.data, env, user,
            accountTypeOf(user) !== 'teacher' && !user.permissions.includes('tutors')) : ''}
      </div><div class="form-actions"><button class="button secondary" type="button" data-action="close-modal">Cancel</button>
        <button class="button" type="submit">Save access</button></div></form>`, true);
  }

  function change(event) {
    const form = event.target.closest('form[data-form="user-create"]');
    if (!form) return false;
    const roleSelect = form.querySelector('[data-user-account-type]');
    if (!roleSelect) return false;
    const accountType = roleSelect.value;
    const department = form.querySelector('[data-user-role-field="department"]');
    const departmentSelect = department?.querySelector('select');
    const needsDepartment = ['staff', 'department_admin'].includes(accountType);
    if (department) department.hidden = !needsDepartment;
    if (departmentSelect) departmentSelect.required = needsDepartment;

    const permissionsField = form.querySelector('[data-user-role-field="permissions"]');
    const superAdminAccess = form.querySelector('[data-user-role-field="super-admin-access"]');
    if (permissionsField) permissionsField.hidden = accountType === 'super_admin';
    if (superAdminAccess) superAdminAccess.hidden = accountType !== 'super_admin';
    const tutorsPermission = permissionsField?.querySelector('input[name="permissions"][value="tutors"]');
    if (accountType === 'teacher' && tutorsPermission) tutorsPermission.checked = true;

    const assignments = form.querySelector('[data-user-role-field="assignments"]');
    if (assignments) {
      assignments.hidden = accountType === 'super_admin'
        || (accountType !== 'teacher' && !tutorsPermission?.checked);
    }
    return true;
  }

  async function click(action, target, env) {
    if (action === 'admin-open-audit') {
      const entries = await env.call(window.nineAs.audit.list);
      ui.openModal('System Audit Logs', systemAuditPanel(entries), true);
      return true;
    }
    if (['admin-open-profile', 'admin-open-classes', 'admin-open-user-create',
      'admin-open-users', 'admin-open-license'].includes(action)) {
      openFeature(action, env);
      return true;
    }
    if (action === 'export-license-request') {
      const result = await env.call(window.nineAs.exportLicenseRequest);
      if (result) env.notify(`Activation request saved to ${result.filePath}.`);
      return true;
    }
    if (action === 'import-license') {
      const license = await env.call(window.nineAs.importLicense);
      if (license) {
        env.state.license = license;
        env.notify(license.message, license.canWrite ? 'success' : 'error');
        await env.reload('administrator');
        openFeature('admin-open-license', env);
      }
      return true;
    }
    if (action === 'backup-school-database') {
      const backup = await env.call(window.nineAs.backupSchoolDatabase);
      if (backup) env.notify(`School database backed up to ${backup.filePath}.`);
      return true;
    }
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
      openFeature('admin-open-users', env);
      return true;
    }
    return false;
  }

  window.NineAsPortals.administrator = Object.freeze({ render, submit, click, change });
})();
