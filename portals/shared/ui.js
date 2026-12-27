(function () {
  window.NineAsPortals = Object.create(null);

  function escape(value) {
    return String(value ?? '').replace(/[&<>"']/g, (character) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[character]);
  }

  function currency(value) {
    return new Intl.NumberFormat('en-GH', { style: 'currency', currency: 'GHS' }).format(Number(value) || 0);
  }

  function date(value) {
    if (!value) return '—';
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? escape(value) : parsed.toLocaleDateString('en-GH');
  }

  function badge(status) {
    return `<span class="badge ${escape(String(status).toLowerCase())}">${escape(status)}</span>`;
  }

  function heading(title, description, button = '') {
    return `<div class="page-heading"><div><h2>${escape(title)}</h2><p>${escape(description)}</p></div>${button}</div>`;
  }

  function emptyRow(columns, title, copy) {
    return `<tr><td colspan="${columns}"><div class="empty-state"><strong>${escape(title)}</strong>${escape(copy)}</div></td></tr>`;
  }

  function textField(label, name, value = '', options = {}) {
    const {
      type = 'text', required = false, placeholder = '', full = false, min = '', step = '',
      accept = '', sanitize = '', maxLength = ''
    } = options;
    const fieldValue = type === 'file' ? '' : `value="${escape(value)}"`;
    const input = `<input id="${escape(name)}" name="${escape(name)}" type="${escape(type)}" ${fieldValue}
        placeholder="${escape(placeholder)}" ${required ? 'required' : ''}
        ${min ? `min="${escape(min)}"` : ''} ${step ? `step="${escape(step)}"` : ''}
        ${accept ? `accept="${escape(accept)}"` : ''} ${sanitize ? `data-sanitize="${escape(sanitize)}"` : ''}
        ${maxLength ? `maxlength="${escape(maxLength)}"` : ''}>`;
    return `<div class="field${full ? ' full' : ''}">
      <label for="${escape(name)}">${escape(label)}${required ? ' *' : ''}</label>
      ${type === 'password' ? `<div class="password-control">${input}
        <button class="password-toggle" type="button" data-action="toggle-password" data-target="${escape(name)}"
          aria-label="Show ${escape(label.toLowerCase())}" aria-pressed="false">Show</button></div>` : input}
    </div>`;
  }

  function imageField(label, name, previewUrl = '', {
    required = false,
    full = false,
    removable = true,
    accept = 'image/png,image/jpeg,image/webp',
    help = 'PNG, JPEG, or WebP; maximum 2 MB.'
  } = {}) {
    const hasPreview = Boolean(previewUrl);
    return `<div class="field image-upload${full ? ' full' : ''}">
      <label for="${escape(name)}">${escape(label)}${required ? ' *' : ''}</label>
      <input id="${escape(name)}" name="${escape(name)}" type="file" accept="${escape(accept)}"
        data-image-preview ${required ? 'required' : ''}>
      <input type="hidden" name="${escape(name)}Cleared" value="false">
      <div class="image-preview-row">
        <img id="preview-${escape(name)}" class="image-preview ${hasPreview ? '' : 'is-hidden'}"
          ${hasPreview ? `src="${escape(previewUrl)}"` : ''} alt="${escape(label)} preview">
        ${removable ? `<button type="button" class="button secondary small ${hasPreview ? '' : 'is-hidden'}"
          data-action="clear-image" data-target="${escape(name)}">Remove image</button>
          ` : ''}
      </div>
      <p class="muted image-help">${escape(help)}</p>
    </div>`;
  }

  function selectField(label, name, choices, selected = '', required = true) {
    const options = choices.map((choice) => {
      const value = typeof choice === 'string' ? choice : choice.value;
      const text = typeof choice === 'string' ? choice : choice.label;
      return `<option value="${escape(value)}" ${String(value) === String(selected) ? 'selected' : ''}>${escape(text)}</option>`;
    }).join('');
    return `<div class="field"><label for="${escape(name)}">${escape(label)}${required ? ' *' : ''}</label>
      <select id="${escape(name)}" name="${escape(name)}" ${required ? 'required' : ''}>${options}</select></div>`;
  }

  function checks(name, options, selected = []) {
    return `<div class="check-grid">${options.map((option) => {
      const value = typeof option === 'string' ? option : option.value;
      const label = typeof option === 'string' ? option : option.label;
      return `<label class="check-option"><input type="checkbox" name="${escape(name)}" value="${escape(value)}"
        ${selected.includes(value) ? 'checked' : ''}>${escape(label)}</label>`;
    }).join('')}</div>`;
  }

  function openModal(title, content, wide = false) {
    const root = document.getElementById('modal-root');
    root.innerHTML = `<div class="modal-backdrop" data-action="backdrop-close">
      <section class="modal-card ${wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-label="${escape(title)}">
        <header class="modal-head"><h3>${escape(title)}</h3>
          <button class="modal-close" type="button" data-action="close-modal" aria-label="Close">×</button></header>
        <div class="modal-content">${content}</div>
      </section></div>`;
    root.querySelector('input, select, textarea')?.focus();
  }

  function closeModal() {
    document.getElementById('modal-root').innerHTML = '';
  }

  window.NineAsUI = Object.freeze({
    escape,
    currency,
    date,
    badge,
    heading,
    emptyRow,
    textField,
    imageField,
    selectField,
    checks,
    openModal,
    closeModal
  });
})();
