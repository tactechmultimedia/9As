const PORTALS = [
  { id: 'admissions', label: 'Admissions', icon: 'AD', description: 'Review applications and admit new learners.' },
  { id: 'students', label: 'Students', icon: 'ST', description: 'Maintain student profiles and class records.' },
  { id: 'academics', label: 'Academics', icon: 'AC', description: 'Configure terms, subjects, and academic records.' },
  { id: 'finance', label: 'Finance', icon: 'FI', description: 'Issue receipts and track school fees.' },
  { id: 'tutors', label: 'Tutors', icon: 'TU', description: 'Create assessment books and record class marks.' },
  { id: 'administrator', label: 'Administrator', icon: 'AD', description: 'Manage school branding, users, and access.' }
];

const state = {
  user: null,
  schoolName: '',
  branding: { logos: {} },
  setup: { classes: [] },
  page: 'dashboard',
  data: null,
  license: null
};
const authRoot = document.getElementById('auth-root');
const appRoot = document.getElementById('app-root');
const modalRoot = document.getElementById('modal-root');
const toastRoot = document.getElementById('toast-root');
const ui = window.NineAsUI;

async function call(operation, ...args) {
  const result = await operation(...args);
  if (!result?.ok) throw new Error(result?.error || 'The requested operation failed.');
  return result.data;
}

function notify(message, type = 'success') {
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.textContent = message;
  toastRoot.append(toast);
  window.setTimeout(() => toast.remove(), 3800);
}

function initials(name) {
  return String(name || '9As').trim().split(/\s+/).slice(0, 2).map((part) => part[0] || '').join('').toUpperCase();
}

function readFormValues(form) {
  const values = {};
  for (const [key, value] of new FormData(form).entries()) {
    if (!(value instanceof File)) values[key] = value;
  }
  return values;
}

async function readImage(file) {
  if (!file) return null;
  if (file.size > 2 * 1024 * 1024) throw new Error('Images must be smaller than 2 MB.');
  if (file.type !== 'image/svg+xml' && !file.name.toLowerCase().endsWith('.svg')) {
    return { name: file.name, data: new Uint8Array(await file.arrayBuffer()) };
  }
  const source = await file.text();
  if (/<!DOCTYPE/i.test(source)) throw new Error('SVG images with document declarations are not supported.');
  const documentNode = new DOMParser().parseFromString(source, 'image/svg+xml');
  const svg = documentNode.documentElement;
  if (svg.localName !== 'svg' || documentNode.querySelector('parsererror')) {
    throw new Error('Choose a valid SVG image.');
  }
  documentNode.querySelectorAll(
    'script, foreignObject, iframe, object, embed, style, use, animate, animateMotion, animateTransform, set'
  ).forEach((node) => node.remove());
  documentNode.querySelectorAll('*').forEach((node) => {
    [...node.attributes].forEach((attribute) => {
      const name = attribute.name.toLowerCase();
      const value = attribute.value.trim();
      if (name.startsWith('on') || name === 'style'
        || ((name === 'href' || name.endsWith(':href')) && !value.startsWith('#'))
        || (/url\s*\(/i.test(value) && !/^url\(\s*['"]?#[-\w]+\s*['"]?\)$/i.test(value))) {
        node.removeAttribute(attribute.name);
      }
    });
  });
  const viewBox = (svg.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number);
  const widthAttribute = Number.parseFloat(svg.getAttribute('width'));
  const heightAttribute = Number.parseFloat(svg.getAttribute('height'));
  const sourceWidth = viewBox.length === 4 && Number.isFinite(viewBox[2]) && viewBox[2] > 0
    ? viewBox[2] : Number.isFinite(widthAttribute) && widthAttribute > 0 ? widthAttribute : 1024;
  const sourceHeight = viewBox.length === 4 && Number.isFinite(viewBox[3]) && viewBox[3] > 0
    ? viewBox[3] : Number.isFinite(heightAttribute) && heightAttribute > 0 ? heightAttribute : 1024;
  const scale = Math.min(1, 1200 / Math.max(sourceWidth, sourceHeight));
  svg.setAttribute('width', String(Math.max(1, Math.round(sourceWidth * scale))));
  svg.setAttribute('height', String(Math.max(1, Math.round(sourceHeight * scale))));
  const svgBlob = new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' });
  const bitmap = await createImageBitmap(svgBlob);
  const canvas = document.createElement('canvas');
  canvas.width = Math.min(1200, Math.max(1, bitmap.width));
  canvas.height = Math.min(1200, Math.max(1, bitmap.height));
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const rasterized = await new Promise((resolve, reject) => {
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('Could not convert the SVG image.')), 'image/webp');
  });
  if (rasterized.size > 2 * 1024 * 1024) throw new Error('The converted image is too large; choose a simpler SVG.');
  return { name: file.name.replace(/\.svg$/i, '.webp'), data: new Uint8Array(await rasterized.arrayBuffer()) };
}

function savedLoginEmail() {
  return localStorage.getItem('9as-login-email') || '';
}

const portalEnvironment = {
  get data() { return state.data; },
  get user() { return state.user; },
  get state() { return state; },
  get setup() { return state.setup; },
  get license() { return state.license; },
  get schoolName() { return state.schoolName; },
  get portals() { return PORTALS; },
  call,
  notify,
  readImage,
  readLogo: readImage,
  reload: loadPage,
  closeModal() { modalRoot.innerHTML = ''; },
  render() { renderPage(); }
};

function showAuth(needsSetup, defaultEmail = '') {
  appRoot.classList.add('is-hidden');
  authRoot.classList.remove('is-hidden');
  const schoolLogoAccept = 'image/png,image/jpeg,image/webp,image/svg+xml,.svg';
  const setupSchoolProfile = needsSetup ? `<section class="setup-profile-section">
    <h3>Required school identity</h3>
    <div class="form-grid">
      ${ui.textField('Official school name', 'schoolName', '', { required: true, full: true, maxLength: 160 })}
      ${ui.imageField('Primary school crest / logo', 'primaryLogo', '', {
        required: true, full: true, accept: schoolLogoAccept,
        help: 'PNG, JPEG, WebP, or SVG; maximum 2 MB. SVG files are safely converted to WebP.'
      })}
      ${ui.textField('School motto / slogan', 'motto', '', { required: true, full: true, maxLength: 250 })}
      ${ui.textField('School type / ownership', 'ownershipType', '', {
        required: true, full: true, placeholder: 'For example: Public, Private, Mission', maxLength: 100
      })}
      ${ui.textField('School code / GES Registration ID', 'schoolCode', '', {
        required: true, full: true, placeholder: 'Enter EMIS code or private registration number', maxLength: 80
      })}
      ${ui.imageField('Second school logo (optional)', 'secondaryLogo', '', {
        full: true, accept: schoolLogoAccept,
        help: 'Optional PNG, JPEG, WebP, or SVG; maximum 2 MB.'
      })}
    </div>
  </section>
  <details class="setup-optional-section">
    <summary>Optional school details <span>These can be completed or edited later in Administrator settings.</span></summary>
    <div class="form-grid">
      ${ui.textField('Physical address', 'physicalAddress', '', { full: true, maxLength: 500 })}
      ${ui.textField('GhanaPost GPS digital address', 'digitalAddress', '', { maxLength: 80 })}
      ${ui.textField('Town / city', 'townCity', '', { maxLength: 100 })}
      ${ui.textField('Region', 'region', '', { maxLength: 100 })}
      ${ui.textField('Postal address', 'postalAddress', '', { full: true, maxLength: 250 })}
      ${ui.textField('Circuit', 'circuit', '', { maxLength: 120 })}
      ${ui.textField('District / municipal education office', 'district', '', { maxLength: 160 })}
      ${ui.textField('Primary phone number', 'primaryPhone', '', { type: 'tel', maxLength: 40 })}
      ${ui.textField('Second phone number', 'secondaryPhone', '', { type: 'tel', maxLength: 40 })}
      ${ui.textField('WhatsApp number', 'whatsappNumber', '', { type: 'tel', maxLength: 40 })}
      ${ui.textField('Official email address', 'officialEmail', '', { type: 'email', maxLength: 254 })}
      ${ui.textField('School website', 'website', '', { type: 'url', maxLength: 254 })}
      ${ui.textField('Headmaster / headmistress full name', 'headmasterName', '', { maxLength: 160 })}
      <label class="setup-signature-toggle"><input type="checkbox" name="useHeadmasterSignature" data-toggle-target="setup-signature-fields">
        Use a digital headmaster signature</label>
      <div id="setup-signature-fields" class="full" hidden>
        ${ui.imageField('Headmaster signature image', 'headmasterSignature', '', {
          full: true, accept: schoolLogoAccept,
          help: 'Optional PNG, JPEG, WebP, or SVG; maximum 2 MB.'
        })}
      </div>
      ${ui.textField('Bursar / accountant full name', 'bursarName', '', { maxLength: 160 })}
      ${ui.imageField('Official school stamp', 'officialStamp', '', {
        full: true, accept: schoolLogoAccept,
        help: 'Optional PNG, JPEG, WebP, or SVG; maximum 2 MB.'
      })}
      ${ui.textField('Bank account name', 'bankAccountName', '', { maxLength: 160 })}
      ${ui.textField('Bank name', 'bankName', '', { maxLength: 120 })}
      ${ui.textField('Bank branch', 'bankBranch', '', { maxLength: 120 })}
      ${ui.textField('Bank account number', 'bankAccountNumber', '', { maxLength: 80 })}
      ${ui.textField('Mobile Money number', 'momoNumber', '', { type: 'tel', maxLength: 40 })}
      ${ui.textField('Mobile Money Merchant ID', 'merchantId', '', { maxLength: 100 })}
      ${ui.textField('Tax / TIN number', 'tin', '', { maxLength: 80 })}
    </div>
  </details>` : '';
  const licenseText = state.license
    ? `${state.license.message}${needsSetup && !state.license.canWrite
      ? ' Complete first-time setup to access license activation; other editing remains disabled.'
      : ''}`
    : '';
  const licenseMessage = licenseText
    ? `<p class="auth-license ${state.license.canWrite ? '' : 'read-only'}">${ui.escape(licenseText)}</p>`
    : '';
  authRoot.innerHTML = `<section class="auth-card ${needsSetup ? 'setup-auth-card' : ''}">
    <div class="auth-brand"><img src="./assets/logo.png" alt="Tac Tech Multimedia logo">
      <h1>9As</h1><p>Offline school management</p></div>
    ${licenseMessage}
    ${needsSetup ? `<h2>Set up your school</h2>
      <p class="auth-copy">Create your school profile and first Super Admin account. This account can assign portal access to other users.</p>
      <form data-form="setup">
        ${setupSchoolProfile}
        <section class="setup-profile-section"><h3>Super Admin account</h3><div class="form-grid">
          ${ui.textField('Super Admin name', 'name', '', { required: true, full: true, sanitize: 'person-name' })}
          ${ui.textField('Email address', 'email', '', { type: 'email', required: true, full: true })}
          ${ui.textField('Password (at least 10 characters)', 'password', '', { type: 'password', required: true, full: true })}
          ${ui.textField('Confirm password', 'confirmPassword', '', { type: 'password', required: true, full: true })}
        </div></section>
        <div class="form-actions"><button class="button" type="submit">Create Super Admin</button></div>
      </form>` : `<h2>Welcome back</h2>
      <p class="auth-copy">Sign in to manage your school. Your data stays on this computer.</p>
      <form data-form="login"><div class="form-grid">
        ${ui.textField('Email address', 'email', defaultEmail, { type: 'email', required: true, full: true })}
        ${ui.textField('Password', 'password', '', { type: 'password', required: true, full: true })}
      </div><label class="remember-email"><input type="checkbox" name="rememberEmail" ${defaultEmail ? 'checked' : ''}>
        Remember email on this computer</label>
      <div class="form-actions"><button class="button" type="submit">Sign in</button></div></form>`}
    <footer class="app-footer auth-footer">
      <span>A Product of Tac Tech Multimedia</span>
      <span>Contact Support: <strong>0240 443 532</strong></span>
    </footer>
  </section>`;
}

function permittedPortals() {
  return PORTALS.filter((portal) => state.user?.role === 'super_admin'
    || state.user?.permissions.includes(portal.id));
}

function renderFooter() {
  return `<footer class="app-footer"><span>A Product of Tac Tech Multimedia</span>
    <span>Contact Support: <strong>0240 443 532</strong></span></footer>`;
}

function renderLicenseNotice() {
  if (!state.license) return '';
  if (state.license.canWrite && state.license.status !== 'trial' && state.license.status !== 'grace') return '';
  const isReadOnly = !state.license.canWrite;
  const canManageLicense = permittedPortals().some((portal) => portal.id === 'administrator');
  const daysRemaining = Number.isInteger(state.license.daysRemaining)
    ? ` ${state.license.daysRemaining} day${state.license.daysRemaining === 1 ? '' : 's'} remaining.`
    : '';
  const action = canManageLicense
    ? '<button class="button secondary small" data-page="administrator">Manage license</button>'
    : '<span>Contact Tac Tech Multimedia to renew or activate.</span>';
  return `<section class="license-notice ${isReadOnly ? 'read-only' : 'trial'}" role="status">
    <div><strong>${ui.escape(`${state.license.message}${daysRemaining}`)}</strong>
      ${isReadOnly ? '<span>Your school records remain viewable and can be backed up.</span>' : ''}</div>${action}
  </section>`;
}

function applyLicenseRestrictions() {
  if (state.license?.canWrite !== false) return;
  [appRoot, modalRoot].forEach((root) => {
    root.querySelectorAll('form[data-form]').forEach((form) => {
      form.querySelectorAll('input, select, textarea, button[type="submit"]').forEach((control) => {
        control.disabled = true;
      });
    });
  });
  const writeActions = new Set([
    'admission-status', 'new-admission', 'edit-student', 'student-status', 'student-delete',
    'new-student', 'restore-student', 'import-confirm', 'edit-term', 'edit-subject', 'new-invoice', 'record-payment',
    'tutor-book-status', 'toggle-user'
  ]);
  appRoot.querySelectorAll('button[data-action]').forEach((button) => {
    if (writeActions.has(button.dataset.action)) button.disabled = true;
  });
}

function renderShell(content) {
  const title = state.page === 'dashboard' ? 'Overview' : PORTALS.find((portal) => portal.id === state.page)?.label || 'Overview';
  const nav = permittedPortals().map((portal) => `<button class="nav-link ${state.page === portal.id ? 'active' : ''}"
    data-page="${portal.id}"><span class="nav-icon">${portal.icon}</span><span class="nav-text">${portal.label}</span></button>`).join('');
  const primaryLogo = state.branding.logos?.primary;
  const secondaryLogo = state.branding.logos?.secondary;
  appRoot.innerHTML = `<aside class="sidebar">
    <div class="brand-lockup">
      ${primaryLogo ? `<img src="${primaryLogo}" alt="${ui.escape(state.schoolName)} logo">` : '<div class="school-logo-placeholder">9A</div>'}
      ${secondaryLogo ? `<img class="secondary-school-logo" src="${secondaryLogo}" alt="Second school logo">` : ''}
      <div><strong>9As</strong><span>${ui.escape(state.schoolName || 'School Management')}</span></div>
    </div>
    <div class="nav-caption">Workspace</div>
    <nav class="nav-list" aria-label="Main navigation">
      <button class="nav-link ${state.page === 'dashboard' ? 'active' : ''}" data-page="dashboard">
        <span class="nav-icon">OV</span><span class="nav-text">Overview</span></button>${nav}
    </nav>
    <div class="sidebar-spacer"></div>
    <div class="sidebar-note">Offline school workspace</div>
  </aside>
  <section class="main-area">
    <header class="topbar"><div><div class="topbar-label">${ui.escape(state.schoolName || '9As School Management')}</div><h1>${ui.escape(title)}</h1></div>
      <div class="user-menu"><div class="user-avatar">${ui.escape(initials(state.user.name))}</div>
        <div class="user-meta"><strong>${ui.escape(state.user.name)}</strong><span>${ui.escape(state.user.role.replace('_', ' '))}</span></div>
        <button class="button secondary small" data-action="logout">Sign out</button></div>
    </header>
    <main class="content">${renderLicenseNotice()}${content}</main>${renderFooter()}
  </section>`;
  appRoot.classList.remove('is-hidden');
  authRoot.classList.add('is-hidden');
  applyLicenseRestrictions();
}

function renderDashboard(data) {
  const metrics = [
    ['students', 'Active students', 'Currently enrolled learners'],
    ['pendingAdmissions', 'Pending applications', 'Awaiting an admission decision'],
    ['outstandingFees', 'Fees outstanding', 'Unpaid balance across invoices'],
    ['openTutorBooks', 'Open tutor books', 'Available for mark entry'],
    ['subjects', 'Subjects', 'Configured academic subjects'],
    ['users', 'Active users', 'Accounts enabled to sign in']
  ].filter(([key]) => Object.hasOwn(data.metrics, key));
  const cards = permittedPortals().map((portal) => `<button class="portal-card" data-page="${portal.id}">
    <span class="nav-icon">${portal.icon}</span><strong>${portal.label}</strong><span>${portal.description}</span></button>`).join('');
  renderShell(`<section class="welcome-panel"><div><h2>${ui.escape(data.schoolName || 'Welcome to 9As')}</h2>
    <p>Your school's offline workspace is ready. Changes are saved on this computer.</p></div><div class="welcome-mark">9As</div></section>
    <section class="metric-grid">${metrics.map(([key, label, note]) => `<article class="metric-card"><span>${label}</span>
      <strong>${key === 'outstandingFees' ? new Intl.NumberFormat('en-GH', { style: 'currency', currency: 'GHS' }).format(data.metrics[key]) : ui.escape(data.metrics[key])}</strong>
      <small>${note}</small></article>`).join('')}</section>
    <div class="page-heading"><div><h2>Your portals</h2><p>Choose an area to continue.</p></div></div>
    <section class="portal-grid">${cards || '<div class="empty-state">No portals have been assigned to this account.</div>'}</section>`);
}

async function getPageData(page) {
  if (page === 'admissions') return call(window.nineAs.admissions.list);
  if (page === 'students') return call(window.nineAs.students.list);
  if (page === 'academics') return call(window.nineAs.academics.get);
  if (page === 'finance') return call(window.nineAs.finance.get);
  if (page === 'tutors') return call(window.nineAs.tutors.get);
  if (page === 'administrator') return call(window.nineAs.users.list);
  return call(window.nineAs.dashboard);
}

function renderPage() {
  if (!state.user) return;
  if (state.page === 'dashboard') {
    renderDashboard(state.data);
    return;
  }
  const module = window.NineAsPortals[state.page];
  if (!module) throw new Error('Portal could not be loaded.');
  renderShell(module.render(state.data, portalEnvironment));
}

async function loadPage(page = state.page) {
  if (page !== 'dashboard' && !permittedPortals().some((portal) => portal.id === page)) {
    throw new Error('You do not have permission to access this portal.');
  }
  state.page = page;
  state.data = await getPageData(page);
  if (page === 'dashboard') state.schoolName = state.data.schoolName || state.schoolName;
  if (page === 'administrator') {
    state.setup.classes = [...new Set([...state.setup.classes, ...state.data.classes])];
  }
  renderPage();
}

async function handleSubmit(form) {
  const formType = form.dataset.form;
  const values = readFormValues(form);
  if (formType === 'setup') {
    values.primaryLogo = await readImage(form.elements.primaryLogo.files[0]);
    values.secondaryLogo = await readImage(form.elements.secondaryLogo.files[0]);
    values.headmasterSignature = await readImage(form.elements.headmasterSignature.files[0]);
    values.officialStamp = await readImage(form.elements.officialStamp.files[0]);
    await call(window.nineAs.setupAdmin, values);
    notify('School profile and Super Admin account created. Sign in to continue.');
    showAuth(false, values.email);
    return;
  }
  if (formType === 'login') {
    state.user = await call(window.nineAs.login, values);
    if (values.rememberEmail === 'on') localStorage.setItem('9as-login-email', values.email.trim());
    else localStorage.removeItem('9as-login-email');
    state.license = await call(window.nineAs.licenseStatus).catch((error) => {
      console.error('Unable to read license status:', error);
      return {
        status: 'invalid',
        canWrite: false,
        message: 'License status is unavailable. School records remain available; contact Tac Tech support.'
      };
    });
    state.branding = await call(window.nineAs.schoolBranding);
    state.schoolName = state.branding.schoolName;
    state.setup = await call(window.nineAs.schoolSetupData);
    await loadPage('dashboard');
    return;
  }

  const portal = window.NineAsPortals[form.dataset.portal || state.page];
  if (!portal?.submit) throw new Error('This portal form is not available.');
  const handled = await portal.submit(form, values, portalEnvironment);
  if (!handled) throw new Error('This portal does not support this form.');
}

async function handleClick(event) {
  const target = event.target.closest('[data-page], [data-action]');
  if (!target) return;
  if (target.dataset.page) {
    try { await loadPage(target.dataset.page); } catch (error) { notify(error.message, 'error'); }
    return;
  }
  const action = target.dataset.action;
  try {
    if (action === 'logout') {
      await call(window.nineAs.logout);
      state.user = null;
      state.data = null;
      state.branding = { logos: {} };
      state.page = 'dashboard';
      showAuth(false, savedLoginEmail());
      return;
    }
    if (action === 'close-modal') {
      modalRoot.innerHTML = '';
      return;
    }
    if (action === 'toggle-password') {
      const input = target.closest('form')?.elements.namedItem(target.dataset.target);
      if (!(input instanceof HTMLInputElement)) return;
      const visible = input.type === 'password';
      input.type = visible ? 'text' : 'password';
      target.textContent = visible ? 'Hide' : 'Show';
      target.setAttribute('aria-label', `${visible ? 'Hide' : 'Show'} ${input.labels?.[0]?.textContent || 'password'}`);
      target.setAttribute('aria-pressed', String(visible));
      return;
    }
    if (action === 'clear-image') {
      const form = target.closest('form');
      const input = form?.elements.namedItem(target.dataset.target);
      const cleared = form?.elements.namedItem(`${target.dataset.target}Cleared`);
      const preview = document.getElementById(`preview-${target.dataset.target}`);
      if (input instanceof HTMLInputElement && cleared instanceof HTMLInputElement) {
        input.value = '';
        cleared.value = 'true';
      }
      if (preview instanceof HTMLImageElement) {
        if (preview.src.startsWith('blob:')) URL.revokeObjectURL(preview.src);
        preview.removeAttribute('src');
        preview.classList.add('is-hidden');
      }
      target.classList.add('is-hidden');
      return;
    }
    if (action === 'backdrop-close' && event.target === target) {
      modalRoot.innerHTML = '';
      return;
    }
    const activePortal = window.NineAsPortals[state.page];
    if (activePortal?.click && await activePortal.click(action, target, portalEnvironment)) {
      applyLicenseRestrictions();
      return;
    }
  } catch (error) {
    notify(error.message, 'error');
  }
}

function attachFormHandler(root) {
  root.addEventListener('submit', async (event) => {
    const form = event.target.closest('form[data-form]');
    if (!form) return;
    event.preventDefault();
    const button = form.querySelector('button[type="submit"]');
    if (button) button.disabled = true;
    try {
      await handleSubmit(form);
    } catch (error) {
      notify(error.message, 'error');
    } finally {
      if (button?.isConnected) button.disabled = false;
    }
  });
}

function attachSearchHandler(root) {
  root.addEventListener('input', (event) => {
    const sanitizedInput = event.target.closest('[data-sanitize]');
    if (sanitizedInput) {
      if (sanitizedInput.dataset.sanitize === 'person-name') {
        sanitizedInput.value = sanitizedInput.value.replace(/[^\p{L}\p{M} -]/gu, '').replace(/ {2,}/g, ' ');
      } else if (sanitizedInput.dataset.sanitize === 'phone') {
        sanitizedInput.value = sanitizedInput.value.replace(/[^\d+() -]/g, '').replace(/(?!^)\+/g, '');
      }
    }
    const filter = event.target.closest('[data-filter]');
    if (!filter) return;
    const query = filter.value.trim().toLowerCase();
    const panel = filter.closest('.panel') || root;
    panel.querySelectorAll('tbody tr[data-search]').forEach((row) => {
      row.hidden = !row.dataset.search.includes(query);
    });
  });
}

function initialize() {
  attachFormHandler(authRoot);
  attachFormHandler(appRoot);
  attachFormHandler(modalRoot);
  appRoot.addEventListener('click', handleClick);
  authRoot.addEventListener('click', handleClick);
  modalRoot.addEventListener('click', handleClick);
  appRoot.addEventListener('change', (event) => window.NineAsPortals[state.page]?.change?.(event));
  appRoot.addEventListener('change', (event) => window.NineAsPortals[state.page]?.changeMockNumber?.(event));
  appRoot.addEventListener('input', (event) => window.NineAsPortals[state.page]?.input?.(event, portalEnvironment));
  modalRoot.addEventListener('change', (event) => window.NineAsPortals[state.page]?.change?.(event));
  attachSearchHandler(appRoot);
  attachSearchHandler(authRoot);
  attachSearchHandler(modalRoot);
  const attachImagePreview = (root) => root.addEventListener('change', (event) => {
    const toggle = event.target.closest('input[type="checkbox"][data-toggle-target]');
    if (toggle) {
      const fields = document.getElementById(toggle.dataset.toggleTarget);
      if (fields) fields.hidden = !toggle.checked;
    }
    const input = event.target.closest('input[type="file"][data-image-preview]');
    if (!input) return;
    const preview = document.getElementById(`preview-${input.name}`);
    const removeButton = input.closest('.image-upload')?.querySelector('[data-action="clear-image"]');
    const cleared = input.form?.elements.namedItem(`${input.name}Cleared`);
    const file = input.files[0];
    if (!file || !preview) {
      preview?.classList.add('is-hidden');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      input.value = '';
      notify('Images must be smaller than 2 MB.', 'error');
      return;
    }
    if (preview.src.startsWith('blob:')) URL.revokeObjectURL(preview.src);
    preview.src = URL.createObjectURL(file);
    preview.classList.remove('is-hidden');
    removeButton?.classList.remove('is-hidden');
    if (cleared) cleared.value = 'false';
  });
  [authRoot, appRoot, modalRoot].forEach(attachImagePreview);

  Promise.all([
    call(window.nineAs.bootstrapStatus),
    call(window.nineAs.licenseStatus).catch((error) => {
      console.error('Unable to read license status:', error);
      return {
        status: 'invalid',
        canWrite: false,
        message: 'License status is unavailable. School records remain available; contact Tac Tech support.'
      };
    })
  ]).then(([setup, license]) => {
    state.schoolName = setup.schoolName || '';
    state.license = license;
    if (setup.needsSetup) showAuth(true);
    else showAuth(false, savedLoginEmail());
  }).catch((error) => {
    authRoot.innerHTML = `<section class="auth-card"><h2>9As could not start</h2>
      <p class="auth-copy">${ui.escape(error.message)}</p></section>`;
    authRoot.classList.remove('is-hidden');
  });
}

initialize();
