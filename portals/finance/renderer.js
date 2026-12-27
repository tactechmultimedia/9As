(function () {
  const ui = window.NineAsUI;

  function render(data) {
    const invoiceRows = data.invoices.length ? data.invoices.map((invoice) => `<tr data-search="${ui.escape([
      invoice.student_no, invoice.first_name, invoice.last_name, invoice.description, invoice.receipt_no
    ].join(' ').toLowerCase())}">
      <td><strong>${ui.escape(invoice.student_no)}</strong><span class="subtext">${ui.escape(`${invoice.first_name} ${invoice.last_name}`)}</span></td>
      <td>${ui.escape(invoice.description)}<span class="subtext">${ui.escape(invoice.term_name ? `${invoice.term_name} ${invoice.school_year || ''}` : 'No term')}</span></td>
      <td class="currency">${ui.currency(invoice.amount)}</td><td class="currency">${ui.currency(invoice.paid)}</td>
      <td class="currency"><strong>${ui.currency(invoice.balance)}</strong></td>
      <td>${ui.badge(invoice.balance === 0 ? 'Paid' : invoice.paid > 0 ? 'Partial' : 'Pending')}</td>
      <td><button class="button secondary small" data-action="view-bill" data-id="${invoice.id}">View bill</button>
        ${invoice.balance > 0 ? `<button class="button secondary small" data-action="record-payment"
          data-id="${invoice.id}" data-balance="${invoice.balance}">Record payment</button>` : ''}</td>
    </tr>`).join('') : ui.emptyRow(7, 'No fee invoices yet', 'Create an invoice to start tracking fees.');
    const paymentRows = data.payments.length ? data.payments.map((payment) => `<tr data-search="${ui.escape([
      payment.receipt_no, payment.student_no, payment.first_name, payment.last_name, payment.description, payment.reference
    ].join(' ').toLowerCase())}">
      <td><strong>${ui.escape(payment.receipt_no || '—')}</strong><span class="subtext">${ui.date(payment.paid_at)}</span></td>
      <td><strong>${ui.escape(payment.student_no)}</strong><span class="subtext">${ui.escape(`${payment.first_name} ${payment.last_name}`)}</span></td>
      <td>${ui.escape(payment.description)}</td><td class="currency">${ui.currency(payment.amount)}</td>
      <td>${ui.escape(payment.method)}${payment.reference ? `<span class="subtext">${ui.escape(payment.reference)}</span>` : ''}</td>
      <td><button class="button secondary small" data-action="view-receipt" data-id="${payment.id}">View receipt</button></td>
    </tr>`).join('') : ui.emptyRow(6, 'No payments recorded', 'Recorded payments appear here with a receipt number.');
    const newInvoice = data.students.length ? '<button class="button accent" data-action="new-invoice">+ Create invoice</button>' : '';
    return `${ui.heading('Finance', 'Manage school fees, issue receipts, and track paid and outstanding balances.', newInvoice)}
      <section class="metric-grid">
        <article class="metric-card"><span>Total invoiced</span><strong>${ui.currency(data.totals.invoiced)}</strong><small>Across all fee invoices</small></article>
        <article class="metric-card"><span>Total received</span><strong>${ui.currency(data.totals.paid)}</strong><small>Payments recorded locally</small></article>
        <article class="metric-card"><span>Outstanding balance</span><strong>${ui.currency(data.totals.outstanding)}</strong><small>Remaining student balances</small></article>
      </section>
      ${!data.students.length ? '<section class="panel"><div class="panel-body muted">Add an active student before creating a fee invoice.</div></section>' : ''}
      <section class="panel"><div class="panel-head"><div><h3>Fee invoices</h3><p>${data.invoices.length} invoice${data.invoices.length === 1 ? '' : 's'}</p></div>
        <input class="search-input" data-filter="finance-invoices" placeholder="Search invoices" aria-label="Search invoices"></div>
        <div class="table-wrap"><table><thead><tr><th>Student</th><th>Fee</th><th>Invoiced</th><th>Paid</th><th>Balance</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>${invoiceRows}</tbody></table></div></section>
      <section class="panel"><div class="panel-head"><div><h3>Payments and receipts</h3><p>${data.payments.length} receipt${data.payments.length === 1 ? '' : 's'} recorded</p></div>
        <input class="search-input" data-filter="finance-payments" placeholder="Search receipts" aria-label="Search receipts"></div>
        <div class="table-wrap"><table><thead><tr><th>Receipt</th><th>Student</th><th>Fee type</th><th>Amount</th><th>Method / reference</th><th>Receipt</th></tr></thead>
          <tbody>${paymentRows}</tbody></table></div></section>`;
  }

  function openInvoice(env) {
    const students = env.data.students.map((student) => ({ value: student.id, label: `${student.student_no} · ${student.first_name} ${student.last_name}` }));
    const terms = [{ value: '', label: 'No term selected' }, ...env.data.terms.map((term) => ({ value: term.id, label: `${term.name} ${term.school_year}` }))];
    ui.openModal('Create fee invoice', `<form data-form="invoice-create" data-portal="finance">
      <div class="form-grid">
        ${ui.selectField('Student', 'studentId', students)}
        ${ui.selectField('Academic term', 'termId', terms, '', false)}
        ${ui.selectField('Fee type', 'description', ['School fees', 'Bus fees', 'PTA dues', 'Examination fees', 'Classes fees', 'Stationery', 'Other charges'])}
        ${ui.textField('Amount (GHS)', 'amount', '', { type: 'number', required: true, min: '0.01', step: '0.01' })}
      </div><div class="form-actions"><button type="button" class="button secondary" data-action="close-modal">Cancel</button>
        <button class="button" type="submit">Create invoice</button></div></form>`);
  }

  function openPayment(invoiceId, balance) {
    ui.openModal('Record payment', `<form data-form="payment-create" data-portal="finance" data-id="${ui.escape(invoiceId)}">
      <p class="auth-copy">Remaining balance: <strong>${ui.currency(balance)}</strong></p>
      <div class="form-grid">
        ${ui.textField('Payment amount (GHS)', 'amount', '', { type: 'number', required: true, min: '0.01', step: '0.01' })}
        ${ui.selectField('Payment method', 'method', ['Cash', 'Mobile Money', 'Bank transfer', 'Cheque', 'Other'])}
        ${ui.textField('Transaction / reference number', 'reference')}
        ${ui.textField('Payment date', 'paidAt', new Date().toISOString().slice(0, 10), { type: 'date', required: true })}
      </div><div class="form-actions"><button type="button" class="button secondary" data-action="close-modal">Cancel</button>
        <button class="button" type="submit">Save payment</button></div></form>`);
  }

  function receiptMarkup(payment, state) {
    const logo = state.branding?.logos?.primary;
    const secondLogo = state.branding?.logos?.secondary;
    const profile = state.data?.schoolProfile || {};
    return `<article class="receipt-print" id="receipt-print">
      <header class="receipt-brand">
        ${logo ? `<img src="${logo}" alt="">` : ''}
        <div><h2>${ui.escape(profile.schoolName || state.schoolName || 'School')}</h2>
          ${profile.motto ? `<p>${ui.escape(profile.motto)}</p>` : ''}
          <p>OFFICIAL PAYMENT RECEIPT</p></div>
        ${secondLogo ? `<img src="${secondLogo}" alt="">` : ''}
      </header>
      ${schoolContactMarkup(profile)}
      <div class="receipt-grid">
        <p><span>Receipt number</span><strong>${ui.escape(payment.receipt_no || '—')}</strong></p>
        <p><span>Payment date</span><strong>${ui.date(payment.paid_at)}</strong></p>
        <p><span>Student</span><strong>${ui.escape(`${payment.first_name} ${payment.last_name}`)}</strong></p>
        <p><span>Student number</span><strong>${ui.escape(payment.student_no)}</strong></p>
        <p><span>Description</span><strong>${ui.escape(payment.description)}</strong></p>
        <p><span>Payment method</span><strong>${ui.escape(payment.method)}</strong></p>
        <p><span>Reference</span><strong>${ui.escape(payment.reference || '—')}</strong></p>
        <p class="receipt-total"><span>Amount paid</span><strong>${ui.currency(payment.amount)}</strong></p>
      </div><p class="receipt-note">This is a computer-generated receipt. Thank you.<br>
        ${profile.bursarName ? `Received by: <strong>${ui.escape(profile.bursarName)}</strong><br>` : ''}
        ${profile.officialStamp ? `<img class="finance-stamp" src="${profile.officialStamp}" alt="School stamp">` : ''}
        ${profile.useHeadmasterSignature && profile.headmasterSignature
        ? `<img class="finance-signature" src="${profile.headmasterSignature}" alt="Headmaster signature">` : ''}<br>
        A Product of Tac Tech Multimedia · Contact Support: <strong>0240 443 532</strong></p>
    </article>`;
  }

  function schoolContactMarkup(profile) {
    const contact = [
      [profile.physicalAddress, profile.townCity, profile.region].filter(Boolean).join(', '),
      profile.digitalAddress,
      profile.primaryPhone,
      profile.secondaryPhone,
      profile.officialEmail
    ].filter(Boolean);
    return contact.length ? `<p class="finance-school-contact">${contact.map(ui.escape).join(' · ')}</p>` : '';
  }

  function billMarkup(invoice, env) {
    const profile = env.data.schoolProfile || {};
    const logo = env.state.branding?.logos?.primary;
    const secondLogo = env.state.branding?.logos?.secondary;
    const paymentDetails = [
      profile.bankAccountName && `Account name: ${profile.bankAccountName}`,
      profile.bankName && `Bank: ${profile.bankName}`,
      profile.bankBranch && `Branch: ${profile.bankBranch}`,
      profile.bankAccountNumber && `Account number: ${profile.bankAccountNumber}`,
      profile.momoNumber && `Mobile Money: ${profile.momoNumber}`,
      profile.merchantId && `Merchant ID: ${profile.merchantId}`
    ].filter(Boolean);
    return `<article class="receipt-print" id="bill-print">
      <header class="receipt-brand">
        ${logo ? `<img src="${logo}" alt="">` : ''}
        <div><h2>${ui.escape(profile.schoolName || env.state.schoolName || 'School')}</h2>
          ${profile.motto ? `<p>${ui.escape(profile.motto)}</p>` : ''}
          <p>FEE BILL / PAYMENT NOTICE</p></div>
        ${secondLogo ? `<img src="${secondLogo}" alt="">` : ''}
      </header>
      ${schoolContactMarkup(profile)}
      <div class="receipt-grid">
        <p><span>Bill number</span><strong>${ui.escape(`INV-${invoice.id}`)}</strong></p>
        <p><span>Bill date</span><strong>${ui.date(invoice.created_at)}</strong></p>
        <p><span>Student</span><strong>${ui.escape(`${invoice.first_name} ${invoice.last_name}`)}</strong></p>
        <p><span>Student number</span><strong>${ui.escape(invoice.student_no)}</strong></p>
        <p><span>Fee description</span><strong>${ui.escape(invoice.description)}</strong></p>
        <p><span>Term</span><strong>${ui.escape(invoice.term_name ? `${invoice.term_name} ${invoice.school_year || ''}` : '—')}</strong></p>
        <p><span>Total billed</span><strong>${ui.currency(invoice.amount)}</strong></p>
        <p><span>Paid</span><strong>${ui.currency(invoice.paid)}</strong></p>
        <p class="receipt-total"><span>Balance due</span><strong>${ui.currency(invoice.balance)}</strong></p>
      </div>
      ${paymentDetails.length ? `<section class="bill-payment-details"><h3>Payment instructions</h3>
        <p>${paymentDetails.map(ui.escape).join('<br>')}</p></section>` : ''}
      <p class="receipt-note">
        ${profile.bursarName ? `Bursar / Accountant: <strong>${ui.escape(profile.bursarName)}</strong><br>` : ''}
        ${profile.officialStamp ? `<img class="finance-stamp" src="${profile.officialStamp}" alt="School stamp">` : ''}
        ${profile.useHeadmasterSignature && profile.headmasterSignature
        ? `<img class="finance-signature" src="${profile.headmasterSignature}" alt="Headmaster signature">` : ''}<br>
        A Product of Tac Tech Multimedia · Contact Support: <strong>0240 443 532</strong></p>
    </article>`;
  }

  function openBill(invoice, env) {
    ui.openModal('Fee bill', `${billMarkup(invoice, env)}
      <div class="form-actions"><button class="button" type="button" data-action="print-bill">Print bill</button></div>`, true);
  }

  async function submit(form, values, env) {
    if (form.dataset.form === 'invoice-create') {
      await env.call(window.nineAs.finance.createInvoice, values);
      ui.closeModal();
      env.notify('Fee invoice created.');
      await env.reload('finance');
    } else if (form.dataset.form === 'payment-create') {
      await env.call(window.nineAs.finance.recordPayment, { ...values, invoiceId: form.dataset.id });
      env.notify('Payment recorded and receipt issued.');
      await env.reload('finance');
      const payment = env.data.payments[0];
      if (payment) ui.openModal('Payment receipt', `${receiptMarkup(payment, env.state)}
        <div class="form-actions"><button class="button" type="button" data-action="print-receipt">Print receipt</button></div>`, true);
    } else {
      return false;
    }
    return true;
  }

  function openReceipt(payment, env) {
    ui.openModal('Payment receipt', `${receiptMarkup(payment, env.state)}
      <div class="form-actions"><button class="button" type="button" data-action="print-receipt">Print receipt</button></div>`, true);
  }

  async function click(action, target, env) {
    if (action === 'new-invoice') {
      openInvoice(env);
      return true;
    }
    if (action === 'record-payment') {
      openPayment(target.dataset.id, Number(target.dataset.balance));
      return true;
    }
    if (action === 'view-receipt') {
      openReceipt(env.data.payments.find((payment) => payment.id === Number(target.dataset.id)), env);
      return true;
    }
    if (action === 'view-bill') {
      openBill(env.data.invoices.find((invoice) => invoice.id === Number(target.dataset.id)), env);
      return true;
    }
    if (action === 'print-receipt' || action === 'print-bill') {
      window.print();
      return true;
    }
    return false;
  }

  window.NineAsPortals.finance = Object.freeze({ render, submit, click });
})();
