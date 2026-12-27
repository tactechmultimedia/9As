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
    const license = env.license || { status: 'unavailable', canWrite: false, message: 'License status unavailable.' };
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
    const profile = data.schoolProfile || {};
    const logos = env.state?.branding?.logos || {};
    const logoAccept = 'image/png,image/jpeg,image/webp,image/svg+xml,.svg';
    return `${ui.heading('Administrator', 'Manage the school profile, classes, user accounts, and portal-level access.')}
      <section class="panel school-profile-panel"><div class="panel-head"><div><h3>School Profile</h3>
          <p>Required identity information and optional school details. Logos and images are stored locally.</p></div></div>
          <div class="panel-body"><form data-form="school-profile" data-portal="administrator">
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
            <div class="form-actions"><button class="button" type="submit">Save school profile</button></div>
          </form></div>
        </section>
      <section class="panel"><div class="panel-head"><div><h3>School classes</h3><p>${data.classes.length} class levels used</p></div></div>
          <div class="panel-body"><form data-form="school-class" data-portal="administrator" class="inline-form">
            ${ui.textField('Add a class', 'name', '', { required: true })}
            <button class="button" type="submit">Add class</button>
          </form><div class="class-tags">${classRows}</div></div>
      </section>
      <section class="panel license-panel"><div class="panel-head"><div><h3>License and data backup</h3>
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
        </div></section>
      <section class="panel"><div class="panel-head"><div><h3>Create a user</h3><p>Tutor access requires at least one class and subject assignment.</p></div></div>
        <div class="panel-body"><form data-form="user-create" data-portal="administrator">
          <div class="form-grid">
            ${ui.textField('Full name', 'name', '', { required: true, sanitize: 'person-name' })}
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
      return true;
    }
    return false;
  }

  window.NineAsPortals.administrator = Object.freeze({ render, submit, click });
})();
