function initializeDatabase(db) {
  db.pragma('foreign_keys = ON');
  db.pragma('journal_mode = WAL');
  db.pragma('busy_timeout = 5000');

  db.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS school_logos (
      kind TEXT PRIMARY KEY CHECK (kind IN ('primary', 'secondary')),
      mime_type TEXT NOT NULL,
      image_data BLOB NOT NULL,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS school_profile (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      school_name TEXT NOT NULL,
      motto TEXT NOT NULL,
      ownership_type TEXT NOT NULL,
      school_code TEXT NOT NULL,
      physical_address TEXT NOT NULL DEFAULT '',
      digital_address TEXT NOT NULL DEFAULT '',
      town_city TEXT NOT NULL DEFAULT '',
      region TEXT NOT NULL DEFAULT '',
      postal_address TEXT NOT NULL DEFAULT '',
      circuit TEXT NOT NULL DEFAULT '',
      district TEXT NOT NULL DEFAULT '',
      primary_phone TEXT NOT NULL DEFAULT '',
      secondary_phone TEXT NOT NULL DEFAULT '',
      whatsapp_number TEXT NOT NULL DEFAULT '',
      official_email TEXT NOT NULL DEFAULT '',
      website TEXT NOT NULL DEFAULT '',
      headmaster_name TEXT NOT NULL DEFAULT '',
      headmaster_signature_enabled INTEGER NOT NULL DEFAULT 0 CHECK (headmaster_signature_enabled IN (0, 1)),
      headmaster_signature_mime_type TEXT NOT NULL DEFAULT '',
      headmaster_signature_data BLOB,
      bursar_name TEXT NOT NULL DEFAULT '',
      official_stamp_mime_type TEXT NOT NULL DEFAULT '',
      official_stamp_data BLOB,
      bank_account_name TEXT NOT NULL DEFAULT '',
      bank_name TEXT NOT NULL DEFAULT '',
      bank_branch TEXT NOT NULL DEFAULT '',
      bank_account_number TEXT NOT NULL DEFAULT '',
      momo_number TEXT NOT NULL DEFAULT '',
      merchant_id TEXT NOT NULL DEFAULT '',
      tin TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL COLLATE NOCASE UNIQUE,
      password_hash TEXT NOT NULL,
      password_salt TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('super_admin', 'administrator', 'staff')),
      account_type TEXT NOT NULL DEFAULT '',
      permissions TEXT NOT NULL DEFAULT '[]',
      department TEXT NOT NULL DEFAULT '',
      assigned_classes TEXT NOT NULL DEFAULT '[]',
      assigned_subjects TEXT NOT NULL DEFAULT '[]',
      teaching_assignments TEXT NOT NULL DEFAULT '{}',
      active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS student_saved_queries (
      id INTEGER PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      visibility TEXT NOT NULL CHECK (visibility IN ('shared', 'private')),
      name TEXT NOT NULL,
      query_json TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS admissions (
      id INTEGER PRIMARY KEY,
      application_no TEXT NOT NULL UNIQUE,
      first_name TEXT NOT NULL,
      last_name TEXT NOT NULL,
      other_names TEXT NOT NULL DEFAULT '',
      gender TEXT NOT NULL DEFAULT '',
      date_of_birth TEXT NOT NULL DEFAULT '',
      class_name TEXT NOT NULL,
      guardian_name TEXT NOT NULL DEFAULT '',
      guardian_phone TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL DEFAULT '',
      school_year TEXT NOT NULL DEFAULT '',
      admission_date TEXT NOT NULL DEFAULT '',
      mother_name TEXT NOT NULL DEFAULT '',
      mother_phone TEXT NOT NULL DEFAULT '',
      mother_residence TEXT NOT NULL DEFAULT '',
      father_name TEXT NOT NULL DEFAULT '',
      father_phone TEXT NOT NULL DEFAULT '',
      father_residence TEXT NOT NULL DEFAULT '',
      parent_email TEXT NOT NULL DEFAULT '',
      photo_mime_type TEXT NOT NULL DEFAULT '',
      photo_data BLOB,
      status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Accepted', 'Rejected')),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS students (
      id INTEGER PRIMARY KEY,
      admission_id INTEGER UNIQUE REFERENCES admissions(id),
      student_no TEXT NOT NULL UNIQUE,
      first_name TEXT NOT NULL,
      last_name TEXT NOT NULL,
      other_names TEXT NOT NULL DEFAULT '',
      gender TEXT NOT NULL DEFAULT '',
      date_of_birth TEXT NOT NULL DEFAULT '',
      class_name TEXT NOT NULL,
      guardian_name TEXT NOT NULL DEFAULT '',
      guardian_phone TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL DEFAULT '',
      photo_mime_type TEXT NOT NULL DEFAULT '',
      photo_data BLOB,
      status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
      completed_at TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS admissions_audit (
      id INTEGER PRIMARY KEY,
      actor_id INTEGER,
      actor_name TEXT NOT NULL,
      actor_email TEXT NOT NULL,
      action TEXT NOT NULL,
      details TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS system_audit (
      id INTEGER PRIMARY KEY,
      actor_id INTEGER,
      actor_name TEXT NOT NULL,
      actor_email TEXT NOT NULL DEFAULT '',
      portal TEXT NOT NULL,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL DEFAULT '',
      entity_id TEXT NOT NULL DEFAULT '',
      details TEXT NOT NULL DEFAULT '',
      outcome TEXT NOT NULL DEFAULT 'success' CHECK (outcome IN ('success', 'failure', 'cancelled')),
      source_channel TEXT NOT NULL DEFAULT '',
      source_admission_id INTEGER UNIQUE,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS school_classes (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL COLLATE NOCASE UNIQUE,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS academic_terms (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      school_year TEXT NOT NULL,
      start_date TEXT NOT NULL DEFAULT '',
      end_date TEXT NOT NULL DEFAULT '',
      is_current INTEGER NOT NULL DEFAULT 0 CHECK (is_current IN (0, 1)),
      UNIQUE (name, school_year)
    );

    CREATE TABLE IF NOT EXISTS subjects (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      code TEXT NOT NULL COLLATE NOCASE UNIQUE,
      class_level TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS academic_records (
      id INTEGER PRIMARY KEY,
      student_id INTEGER NOT NULL REFERENCES students(id),
      term_id INTEGER NOT NULL REFERENCES academic_terms(id),
      subject_id INTEGER NOT NULL REFERENCES subjects(id),
      score REAL NOT NULL,
      max_score REAL NOT NULL,
      class_score REAL,
      exam_score REAL,
      remarks TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE (student_id, term_id, subject_id),
      CHECK (score >= 0 AND max_score > 0 AND score <= max_score)
    );

    CREATE TABLE IF NOT EXISTS academic_record_sheets (
      id INTEGER PRIMARY KEY,
      student_id INTEGER NOT NULL REFERENCES students(id),
      term_id INTEGER NOT NULL REFERENCES academic_terms(id),
      class_name TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
      days_attended INTEGER NOT NULL DEFAULT 0 CHECK (days_attended >= 0),
      days_in_session INTEGER NOT NULL DEFAULT 0 CHECK (days_in_session >= 0),
      promoted_to TEXT NOT NULL DEFAULT '',
      vacation_date TEXT NOT NULL DEFAULT '',
      next_term_begins TEXT NOT NULL DEFAULT '',
      remarks TEXT NOT NULL DEFAULT '',
      deleted_at TEXT,
      created_by INTEGER REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE (student_id, term_id)
    );

    CREATE TABLE IF NOT EXISTS exam_records (
      id INTEGER PRIMARY KEY,
      student_id INTEGER NOT NULL REFERENCES students(id),
      term_id INTEGER NOT NULL REFERENCES academic_terms(id),
      subject_id INTEGER NOT NULL REFERENCES subjects(id),
      score REAL NOT NULL,
      max_score REAL NOT NULL DEFAULT 100 CHECK (max_score = 100),
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE (student_id, term_id, subject_id),
      CHECK (score >= 0 AND score <= 100)
    );

    CREATE TABLE IF NOT EXISTS exam_record_sheets (
      id INTEGER PRIMARY KEY,
      student_id INTEGER NOT NULL REFERENCES students(id),
      term_id INTEGER NOT NULL REFERENCES academic_terms(id),
      class_name TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
      days_attended INTEGER NOT NULL DEFAULT 0 CHECK (days_attended >= 0),
      days_in_session INTEGER NOT NULL DEFAULT 0 CHECK (days_in_session >= 0),
      promoted_to TEXT NOT NULL DEFAULT '',
      vacation_date TEXT NOT NULL DEFAULT '',
      next_term_begins TEXT NOT NULL DEFAULT '',
      remarks TEXT NOT NULL DEFAULT '',
      deleted_at TEXT,
      created_by INTEGER REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE (student_id, term_id)
    );

    CREATE TABLE IF NOT EXISTS mock_records (
      id INTEGER PRIMARY KEY,
      student_id INTEGER NOT NULL REFERENCES students(id),
      class_name TEXT NOT NULL,
      academic_year TEXT NOT NULL,
      term TEXT NOT NULL,
      mock_number INTEGER CHECK (mock_number IS NULL OR mock_number BETWEEN 1 AND 20),
      custom_name TEXT NOT NULL DEFAULT '',
      mock_key TEXT NOT NULL,
      subjects_json TEXT NOT NULL DEFAULT '[]',
      total_score REAL NOT NULL DEFAULT 0,
      average_score REAL NOT NULL DEFAULT 0,
      position INTEGER NOT NULL DEFAULT 0,
      total_students INTEGER NOT NULL DEFAULT 0,
      published INTEGER NOT NULL DEFAULT 0 CHECK (published IN (0, 1)),
      remarks TEXT NOT NULL DEFAULT '',
      deleted_at TEXT,
      created_by INTEGER REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE (student_id, class_name, academic_year, term, mock_key)
    );

    CREATE TABLE IF NOT EXISTS fee_invoices (
      id INTEGER PRIMARY KEY,
      student_id INTEGER NOT NULL REFERENCES students(id),
      term_id INTEGER REFERENCES academic_terms(id),
      description TEXT NOT NULL,
      amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS payments (
      id INTEGER PRIMARY KEY,
      invoice_id INTEGER NOT NULL REFERENCES fee_invoices(id),
      amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
      method TEXT NOT NULL DEFAULT 'Cash',
      reference TEXT NOT NULL DEFAULT '',
      receipt_no TEXT UNIQUE,
      paid_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS tutor_books (
      id INTEGER PRIMARY KEY,
      book_type TEXT NOT NULL CHECK (book_type IN ('assessment', 'exam', 'mock')),
      school_year TEXT NOT NULL,
      term TEXT NOT NULL,
      mock_number TEXT NOT NULL DEFAULT '',
      class_name TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Open' CHECK (status IN ('Open', 'Closed', 'Archived')),
      created_by INTEGER REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE (book_type, school_year, term, mock_number, class_name)
    );

    CREATE TABLE IF NOT EXISTS tutor_scores (
      id INTEGER PRIMARY KEY,
      book_id INTEGER NOT NULL REFERENCES tutor_books(id),
      student_id INTEGER NOT NULL REFERENCES students(id),
      subject_id INTEGER NOT NULL REFERENCES subjects(id),
      component TEXT NOT NULL,
      score REAL NOT NULL,
      max_score REAL NOT NULL,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE (book_id, student_id, subject_id, component),
      CHECK (score >= 0 AND max_score > 0 AND score <= max_score)
    );

    CREATE INDEX IF NOT EXISTS idx_admissions_status ON admissions(status);
    CREATE INDEX IF NOT EXISTS idx_students_class ON students(class_name);
    CREATE INDEX IF NOT EXISTS idx_student_saved_queries_scope
      ON student_saved_queries(visibility, user_id, updated_at DESC);
    CREATE INDEX IF NOT EXISTS idx_admissions_audit_created ON admissions_audit(created_at DESC, id DESC);
    CREATE INDEX IF NOT EXISTS idx_system_audit_created ON system_audit(created_at DESC, id DESC);
    CREATE INDEX IF NOT EXISTS idx_system_audit_portal ON system_audit(portal, created_at DESC, id DESC);
    CREATE INDEX IF NOT EXISTS idx_academic_records_term ON academic_records(term_id);
    CREATE INDEX IF NOT EXISTS idx_academic_record_sheets_term
      ON academic_record_sheets(term_id, class_name, status, deleted_at);
    CREATE INDEX IF NOT EXISTS idx_exam_records_term ON exam_records(term_id);
    CREATE INDEX IF NOT EXISTS idx_exam_record_sheets_term
      ON exam_record_sheets(term_id, class_name, status, deleted_at);
    CREATE INDEX IF NOT EXISTS idx_mock_records_group
      ON mock_records(class_name, academic_year, term, mock_key, deleted_at);
    CREATE INDEX IF NOT EXISTS idx_fee_invoices_student ON fee_invoices(student_id);
    CREATE INDEX IF NOT EXISTS idx_payments_invoice ON payments(invoice_id);
    CREATE INDEX IF NOT EXISTS idx_tutor_books_status ON tutor_books(status, book_type);
    CREATE INDEX IF NOT EXISTS idx_tutor_scores_book ON tutor_scores(book_id);
  `);

  const columns = (table) => new Set(db.prepare(`PRAGMA table_info(${table})`).all().map((column) => column.name));
  const addColumn = (table, name, definition) => {
    if (!columns(table).has(name)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${definition}`);
  };
  for (const [name, definition] of [
    ['school_year', "TEXT NOT NULL DEFAULT ''"],
    ['admission_date', "TEXT NOT NULL DEFAULT ''"],
    ['mother_name', "TEXT NOT NULL DEFAULT ''"],
    ['mother_phone', "TEXT NOT NULL DEFAULT ''"],
    ['mother_residence', "TEXT NOT NULL DEFAULT ''"],
    ['father_name', "TEXT NOT NULL DEFAULT ''"],
    ['father_phone', "TEXT NOT NULL DEFAULT ''"],
    ['father_residence', "TEXT NOT NULL DEFAULT ''"],
    ['parent_email', "TEXT NOT NULL DEFAULT ''"],
    ['photo_mime_type', "TEXT NOT NULL DEFAULT ''"],
    ['photo_data', 'BLOB']
  ]) addColumn('admissions', name, definition);
  for (const [name, definition] of [
    ['school_year', "TEXT NOT NULL DEFAULT ''"],
    ['admission_date', "TEXT NOT NULL DEFAULT ''"],
    ['mother_name', "TEXT NOT NULL DEFAULT ''"],
    ['mother_phone', "TEXT NOT NULL DEFAULT ''"],
    ['mother_residence', "TEXT NOT NULL DEFAULT ''"],
    ['father_name', "TEXT NOT NULL DEFAULT ''"],
    ['father_phone', "TEXT NOT NULL DEFAULT ''"],
    ['father_residence', "TEXT NOT NULL DEFAULT ''"],
    ['parent_email', "TEXT NOT NULL DEFAULT ''"],
    ['photo_mime_type', "TEXT NOT NULL DEFAULT ''"],
    ['photo_data', 'BLOB'],
    ['deleted_at', 'TEXT'],
    ['completed_at', 'TEXT']
  ]) addColumn('students', name, definition);
  addColumn('payments', 'receipt_no', 'TEXT');
  addColumn('academic_records', 'class_score', 'REAL');
  addColumn('academic_records', 'exam_score', 'REAL');
  addColumn('users', 'department', "TEXT NOT NULL DEFAULT ''");
  addColumn('users', 'account_type', "TEXT NOT NULL DEFAULT ''");
  addColumn('users', 'assigned_classes', "TEXT NOT NULL DEFAULT '[]'");
  addColumn('users', 'assigned_subjects', "TEXT NOT NULL DEFAULT '[]'");
  addColumn('users', 'teaching_assignments', "TEXT NOT NULL DEFAULT '{}'");
  db.prepare(`
    UPDATE users SET account_type = CASE role
      WHEN 'super_admin' THEN 'super_admin'
      WHEN 'administrator' THEN 'department_admin'
      ELSE 'staff'
    END
    WHERE account_type = ''
  `).run();
  db.prepare(`
    INSERT OR IGNORE INTO system_audit (
      actor_id, actor_name, actor_email, portal, action, entity_type, details,
      outcome, source_channel, source_admission_id, created_at
    )
    SELECT actor_id, actor_name, actor_email, 'Admissions', action, 'Student',
      details, 'success', 'admissions:legacy-audit', id, created_at
    FROM admissions_audit
  `).run();

  const defaultClasses = [
    'Nursery 1', 'Nursery 2', 'KG 1', 'KG 2',
    'Basic 1', 'Basic 2', 'Basic 3', 'Basic 4', 'Basic 5', 'Basic 6',
    'JHS 1', 'JHS 2', 'JHS 3'
  ];
  const insertClass = db.prepare('INSERT OR IGNORE INTO school_classes (name) VALUES (?)');
  db.transaction(() => defaultClasses.forEach((name) => insertClass.run(name)))();

  const tutorSubjects = db.prepare('SELECT code, class_level FROM subjects').all();
  const legacyAssignments = db.prepare(`
    SELECT id, assigned_classes, assigned_subjects, teaching_assignments FROM users
  `).all();
  const saveAssignments = db.prepare('UPDATE users SET teaching_assignments = ? WHERE id = ?');
  db.transaction(() => {
    legacyAssignments.forEach((user) => {
      const saved = JSON.parse(user.teaching_assignments || '{}');
      if (Object.keys(saved).length) return;
      const assignedClasses = JSON.parse(user.assigned_classes || '[]');
      const assignedSubjects = JSON.parse(user.assigned_subjects || '[]');
      if (!assignedClasses.length) return;
      const teachingAssignments = Object.fromEntries(assignedClasses.map((className) => [
        className,
        assignedSubjects.filter((code) => tutorSubjects.some((subject) => subject.code === code
          && (!subject.class_level || subject.class_level.toLocaleLowerCase() === className.toLocaleLowerCase())))
      ]));
      saveAssignments.run(JSON.stringify(teachingAssignments), user.id);
    });
  })();

  db.prepare(`
    INSERT OR IGNORE INTO academic_record_sheets (student_id, term_id, class_name)
    SELECT DISTINCT r.student_id, r.term_id, s.class_name
    FROM academic_records r
    JOIN students s ON s.id = r.student_id
  `).run();

  return db;
}

module.exports = { initializeDatabase };
