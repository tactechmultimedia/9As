(function () {
  const ui = window.NineAsUI;
  const typeNames = { assessment: 'Assessment', exam: 'Examination', mock: 'Mock' };
  const componentsFor = (type) => type === 'assessment'
    ? ['CAT 1', 'CAT 2', 'Group work', 'Project work']
    : [type === 'exam' ? 'Examination' : 'Mock'];

  function render(data) {
    const rows = data.books.length ? data.books.map((book) => `<tr data-search="${ui.escape([
      typeNames[book.book_type], book.term, book.school_year, book.mock_number, book.class_name
    ].join(' ').toLowerCase())}">
      <td><strong>${typeNames[book.book_type]}${book.book_type === 'mock' ? ` · ${ui.escape(book.mock_number)}` : ''}</strong></td>
      <td>${ui.escape(book.term)}<span class="subtext">${ui.escape(book.school_year)}</span></td>
      <td>${ui.escape(book.class_name)}</td><td>${book.student_count}</td><td>${book.score_count}</td><td>${ui.badge(book.status)}</td>
      <td><div class="row-actions">
        <button class="button small" data-action="tutor-book-open" data-id="${book.id}">Enter marks</button>
        ${book.status !== 'Archived' ? `<button class="button ${book.status === 'Open' ? 'secondary' : 'accent'} small"
          data-action="tutor-book-status" data-id="${book.id}" data-status="${book.status === 'Open' ? 'Closed' : 'Open'}">
          ${book.status === 'Open' ? 'Close book' : 'Reopen'}</button>
          <button class="button danger small" data-action="tutor-book-status" data-id="${book.id}" data-status="Archived">Archive</button>`
          : `<button class="button accent small" data-action="tutor-book-status" data-id="${book.id}" data-status="Open">Restore</button>`}
      </div></td></tr>`).join('')
      : ui.emptyRow(7, 'No assessment books yet', 'Create an assessment, examination, or mock book for a class.');
    const classes = data.classes.length ? data.classes : [];
    const createForm = classes.length ? `<form data-form="tutor-book" data-portal="tutors">
      <div class="form-grid">
        ${ui.selectField('Book type', 'bookType', [
          { value: 'assessment', label: 'Assessment book' },
          { value: 'exam', label: 'Examination book' },
          { value: 'mock', label: 'Mock book' }
        ])}
        ${ui.selectField('Class', 'className', classes)}
        ${ui.textField('Academic year', 'schoolYear', new Date().getFullYear() + '/' + (new Date().getFullYear() + 1), { required: true })}
        ${ui.selectField('Term', 'term', ['First Term', 'Second Term', 'Third Term'])}
        <div class="field" data-mock-field hidden><label for="mockNumber">Mock number</label>
          <select id="mockNumber" name="mockNumber"><option value="1">Mock 1</option><option value="2">Mock 2</option>
            <option value="3">Mock 3</option><option value="4">Mock 4</option>
            <option value="custom">Custom mock name</option></select></div>
        <div class="field custom-mock-field" hidden><label for="customMockNumber">Custom mock name</label>
          <input id="customMockNumber" name="customMockNumber" type="text"></div>
      </div><div class="form-actions"><button class="button" type="submit">Create book</button></div></form>`
      : '<p class="muted">Add school classes in Administrator before creating tutor books.</p>';

    return `${ui.heading('Tutors', 'Create class assessment, examination, and mock books, then enter and review subject marks.')}
      <section class="panel"><div class="panel-head"><div><h3>Create a book</h3><p>Each book is tied to one academic year, term, and class.</p></div></div>
        <div class="panel-body">${createForm}</div></section>
      <section class="panel"><div class="panel-head"><div><h3>Assessment books</h3><p>${data.books.length} book${data.books.length === 1 ? '' : 's'} recorded</p></div>
        <input class="search-input" data-filter="tutor-books" placeholder="Search books" aria-label="Search books"></div>
        <div class="table-wrap"><table><thead><tr><th>Book</th><th>Term / year</th><th>Class</th><th>Students</th>
          <th>Marks</th><th>Status</th><th>Actions</th></tr></thead><tbody>${rows}</tbody></table></div></section>
      <p class="portal-note">Assessment book marks include CAT 1, CAT 2, group work, and project work. Closed books are read-only.</p>`;
  }

  function openBook(data, env) {
    const { book, students, subjects, scores } = data;
    const recordRows = scores.length ? scores.map((score) => `<tr><td>${ui.escape(score.student_no)} · ${ui.escape(`${score.first_name} ${score.last_name}`)}</td>
      <td>${ui.escape(score.subject_name)}</td><td>${ui.escape(score.component)}</td>
      <td>${ui.escape(score.score)} / ${ui.escape(score.max_score)}</td>
      <td>${Math.round(score.score / score.max_score * 100)}%</td><td>${ui.date(score.updated_at)}</td></tr>`).join('')
      : ui.emptyRow(6, 'No marks entered', 'Saved marks for this book will appear here.');
    const form = book.status === 'Open' && students.length && subjects.length ? `<form data-form="tutor-score" data-portal="tutors" data-book-id="${book.id}">
      <div class="form-grid three">
        ${ui.selectField('Student', 'studentId', students.map((student) => ({
          value: student.id, label: `${student.student_no} · ${student.first_name} ${student.last_name}`
        })))}
        ${ui.selectField('Subject', 'subjectId', subjects.map((subject) => ({
          value: subject.id, label: `${subject.name} (${subject.code})`
        })))}
        ${ui.selectField('Mark type', 'component', componentsFor(book.book_type))}
        ${ui.textField('Score', 'score', '', { type: 'number', required: true, min: '0', step: '0.01' })}
        ${ui.textField('Maximum score', 'maxScore', book.book_type === 'assessment' ? '30' : '100', {
          type: 'number', required: true, min: '0.01', step: '0.01'
        })}
      </div><div class="form-actions"><button class="button" type="submit">Save mark</button></div></form>`
      : `<p class="muted">${book.status !== 'Open' ? 'This book is closed and cannot be changed.' : 'Add active students and subjects before entering marks.'}</p>`;
    ui.openModal(`${typeNames[book.book_type]} · ${book.term} ${book.school_year} · ${book.class_name}`,
      `${form}<section class="panel tutor-score-list"><div class="panel-head"><div><h3>Recorded marks</h3><p>${scores.length} component scores</p></div></div>
        <div class="table-wrap"><table><thead><tr><th>Student</th><th>Subject</th><th>Component</th><th>Score</th><th>Percentage</th><th>Updated</th></tr></thead>
          <tbody>${recordRows}</tbody></table></div></section>`, true);
  }

  async function submit(form, values, env) {
    if (form.dataset.form === 'tutor-book') {
      if (values.bookType === 'mock' && values.mockNumber === 'custom') {
        values.mockNumber = values.customMockNumber;
      }
      delete values.customMockNumber;
      await env.call(window.nineAs.tutors.createBook, values);
      env.notify('Tutor book created.');
      await env.reload('tutors');
    } else if (form.dataset.form === 'tutor-score') {
      await env.call(window.nineAs.tutors.saveScore, { ...values, bookId: form.dataset.bookId });
      env.notify('Mark saved.');
      const currentBookId = Number(form.dataset.bookId);
      const bookData = await env.call(window.nineAs.tutors.getBook, { id: currentBookId });
      openBook(bookData, env);
    } else {
      return false;
    }
    return true;
  }

  async function click(action, target, env) {
    if (action === 'tutor-book-open') {
      const book = await env.call(window.nineAs.tutors.getBook, { id: target.dataset.id });
      openBook(book, env);
      return true;
    }
    if (action === 'tutor-book-status') {
      const status = target.dataset.status;
      if (status === 'Archived' && !window.confirm('Archive this book? Its recorded marks will be retained.')) return true;
      await env.call(window.nineAs.tutors.setBookStatus, { id: target.dataset.id, status });
      env.notify(`Book ${status.toLowerCase()}.`);
      await env.reload('tutors');
      return true;
    }
    return false;
  }

  function change(event) {
    if (event.target.name !== 'bookType') return;
    const field = event.target.form?.querySelector('[data-mock-field]');
    const custom = event.target.form?.elements.customMockNumber?.closest('.field');
    const showMock = event.target.value === 'mock';
    if (field) field.hidden = !showMock;
    if (custom) custom.hidden = !showMock || event.target.form.elements.mockNumber.value !== 'custom';
  }

  function changeMockNumber(event) {
    if (event.target.name !== 'mockNumber') return;
    const field = event.target.form?.elements.customMockNumber?.closest('.field');
    if (field) field.hidden = event.target.value !== 'custom';
  }

  window.NineAsPortals.tutors = Object.freeze({ render, submit, click, change, changeMockNumber });
})();
