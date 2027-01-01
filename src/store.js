const crypto = require('node:crypto');

const PORTALS = ['admissions', 'students', 'academics', 'finance', 'tutors', 'administrator'];
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const STUDENT_QUERY_COLUMNS = Object.freeze([
  { id: 'studentId', label: 'Student ID' },
  { id: 'studentName', label: 'Full Name' },
  { id: 'gender', label: 'Gender' },
  { id: 'dob', label: 'Date of Birth' },
  { id: 'class', label: 'Class' },
  { id: 'year', label: 'Year' },
  { id: 'status', label: 'Status' },
  { id: 'admissionDate', label: 'Admission Date' },
  { id: 'motherName', label: "Mother's Name" },
  { id: 'motherContact', label: "Mother's Contact" },
  { id: 'fatherName', label: "Father's Name" },
  { id: 'fatherContact', label: "Father's Contact" },
  { id: 'guardian', label: 'Guardian' },
  { id: 'parentEmail', label: 'Parent Email' }
]);

class AppError extends Error {}

function fail(message) {
  throw new AppError(message);
}

function requiredText(value, label, maxLength = 120) {
  if (typeof value !== 'string' || !value.trim()) fail(`${label} is required.`);
  const text = value.trim();
  if (text.length > maxLength) fail(`${label} must be ${maxLength} characters or fewer.`);
  return text;
}

function optionalText(value, label, maxLength = 240) {
  const text = typeof value === 'string' ? value.trim() : '';
  if (text.length > maxLength) fail(`${label} must be ${maxLength} characters or fewer.`);
  return text;
}

function personName(value, label, optional = false) {
  const text = optional ? optionalText(value, label) : requiredText(value, label);
  if (text && !/^[\p{L}\p{M}]+(?:[ -][\p{L}\p{M}]+)*$/u.test(text)) {
    fail(`${label} may contain letters, spaces, and hyphens only.`);
  }
  return text;
}

function phoneValue(value, label) {
  const phone = optionalText(value, label, 40);
  if (phone && !/^\+?[0-9][0-9 ()-]*$/.test(phone)) {
    fail(`${label} may contain digits, spaces, parentheses, hyphens, and one leading plus only.`);
  }
  return phone;
}

function optionalEmail(value, label) {
  const email = optionalText(value, label, 254).toLowerCase();
  if (email && !EMAIL_PATTERN.test(email)) fail(`Enter a valid ${label.toLowerCase()}.`);
  return email;
}

function websiteValue(value) {
  const website = optionalText(value, 'Website', 254);
  if (!website) return '';
  const normalized = /^https?:\/\//i.test(website) ? website : `https://${website}`;
  let url;
  try {
    url = new URL(normalized);
  } catch {
    fail('Enter a valid school website address.');
  }
  if (!['http:', 'https:'].includes(url.protocol) || !url.hostname.includes('.')) {
    fail('Enter a valid school website address.');
  }
  return url.toString();
}

function schoolProfileValues(input = {}) {
  return {
    schoolName: requiredText(input.schoolName, 'Official school name', 160),
    motto: requiredText(input.motto, 'School motto', 250),
    ownershipType: requiredText(input.ownershipType, 'School ownership or management type', 100),
    schoolCode: requiredText(input.schoolCode, 'School code / GES Registration ID', 80),
    physicalAddress: optionalText(input.physicalAddress, 'Physical address', 500),
    digitalAddress: optionalText(input.digitalAddress, 'GhanaPost GPS digital address', 80),
    townCity: optionalText(input.townCity, 'Town / city', 100),
    region: optionalText(input.region, 'Region', 100),
    postalAddress: optionalText(input.postalAddress, 'Postal address', 250),
    circuit: optionalText(input.circuit, 'Circuit', 120),
    district: optionalText(input.district, 'District / municipal education office', 160),
    primaryPhone: phoneValue(input.primaryPhone, 'Primary phone number'),
    secondaryPhone: phoneValue(input.secondaryPhone, 'Second phone number'),
    whatsappNumber: phoneValue(input.whatsappNumber, 'WhatsApp number'),
    officialEmail: optionalEmail(input.officialEmail, 'official email address'),
    website: websiteValue(input.website),
    headmasterName: optionalText(input.headmasterName, 'Headmaster / headmistress name', 160),
    headmasterSignatureEnabled: Number(input.useHeadmasterSignature === true
      || input.useHeadmasterSignature === 'true'
      || input.useHeadmasterSignature === 'on'),
    bursarName: optionalText(input.bursarName, 'Bursar / accountant name', 160),
    bankAccountName: optionalText(input.bankAccountName, 'Bank account name', 160),
    bankName: optionalText(input.bankName, 'Bank name', 120),
    bankBranch: optionalText(input.bankBranch, 'Bank branch', 120),
    bankAccountNumber: optionalText(input.bankAccountNumber, 'Bank account number', 80),
    momoNumber: phoneValue(input.momoNumber, 'Mobile Money number'),
    merchantId: optionalText(input.merchantId, 'Mobile Money merchant ID', 100),
    tin: optionalText(input.tin, 'Tax / TIN number', 80)
  };
}

function dateValue(value, label) {
  const date = optionalText(value, label, 10);
  if (!date) return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) fail(`${label} must be a valid date.`);
  const [, year, month, day] = match;
  const parsed = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  if (parsed.getUTCFullYear() !== Number(year)
    || parsed.getUTCMonth() !== Number(month) - 1
    || parsed.getUTCDate() !== Number(day)) {
    fail(`${label} must be a valid date.`);
  }
  return date;
}

function positiveId(value, label = 'Record') {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id < 1) fail(`${label} is invalid.`);
  return id;
}

function emailValue(value) {
  const email = requiredText(value, 'Email', 254).toLowerCase();
  if (!EMAIL_PATTERN.test(email)) fail('Enter a valid email address.');
  return email;
}

function passwordValue(value) {
  if (typeof value !== 'string' || value.length < 10) {
    fail('Password must be at least 10 characters long.');
  }
  if (value.length > 200) fail('Password is too long.');
  return value;
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, 64);
  return { salt: salt.toString('hex'), hash: hash.toString('hex') };
}

function parseUser(row) {
  if (!row) return null;
  const legacyClasses = JSON.parse(row.assigned_classes || '[]');
  const legacySubjects = JSON.parse(row.assigned_subjects || '[]');
  const savedAssignments = JSON.parse(row.teaching_assignments || '{}');
  if (!savedAssignments || typeof savedAssignments !== 'object' || Array.isArray(savedAssignments)
    || Object.entries(savedAssignments).some(([className, subjects]) => !className
      || !Array.isArray(subjects) || subjects.some((subject) => typeof subject !== 'string'))) {
    fail('Saved class and subject assignments are invalid.');
  }
  const hasSavedAssignments = Object.keys(savedAssignments).length > 0;
  const teachingAssignments = hasSavedAssignments
    ? savedAssignments
    : Object.fromEntries(legacyClasses.map((className) => [className, legacySubjects]));
  return {
    ...row,
    account_type: row.account_type || (row.role === 'super_admin'
      ? 'super_admin' : row.role === 'administrator' ? 'department_admin' : 'staff'),
    active: Boolean(row.active),
    permissions: JSON.parse(row.permissions),
    teachingAssignments,
    assignedClasses: Object.keys(teachingAssignments),
    assignedSubjects: [...new Set(Object.values(teachingAssignments).flat())]
  };
}

function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    accountType: user.account_type,
    permissions: user.permissions,
    department: user.department,
    assignedClasses: user.assignedClasses,
    assignedSubjects: user.assignedSubjects,
    teachingAssignments: user.teachingAssignments,
    active: user.active
  };
}

function assignedSubjectsForClass(actor, className) {
  const assignments = actor.teachingAssignments;
  if (assignments && Object.hasOwn(assignments, className)) return assignments[className];
  if (!assignments && actor.assignedClasses?.includes(className)) return actor.assignedSubjects || [];
  return [];
}

function canUseTutorClass(actor, className) {
  return actor.role === 'super_admin'
    || Boolean(actor.teachingAssignments && Object.hasOwn(actor.teachingAssignments, className))
    || (!actor.teachingAssignments && actor.assignedClasses?.includes(className));
}

function canUseTutorSubject(actor, className, code) {
  return actor.role === 'super_admin'
    || assignedSubjectsForClass(actor, className).some((assignedCode) =>
      String(assignedCode).toLocaleLowerCase() === String(code).toLocaleLowerCase());
}

function canEditTutorBook(actor, book) {
  return book.status === 'Open' || (book.status === 'Closed' && actor.role === 'super_admin');
}

function getUserById(db, id) {
  return parseUser(db.prepare('SELECT * FROM users WHERE id = ?').get(id));
}

function allTeachingAssignments(db) {
  const subjects = db.prepare('SELECT code, class_level FROM subjects').all();
  return Object.fromEntries(listSchoolClasses(db).map((className) => [
    className,
    subjects.filter((subject) => !subject.class_level
      || subject.class_level.toLocaleLowerCase() === className.toLocaleLowerCase())
      .map((subject) => subject.code)
  ]));
}

function getBootstrapStatus(db) {
  const userCount = db.prepare('SELECT COUNT(*) AS count FROM users').get().count;
  const schoolName = db.prepare('SELECT school_name FROM school_profile WHERE id = 1').get()?.school_name
    || db.prepare("SELECT value FROM settings WHERE key = 'school_name'").get()?.value || '';
  const logos = db.prepare('SELECT kind FROM school_logos').all().map((row) => row.kind);
  return { needsSetup: userCount === 0, schoolName, logos };
}

function validateImage(input, label, required = false) {
  if (!input || input.data === undefined || input.data === null) {
    if (required) fail(`${label} is required.`);
    return null;
  }
  if (!(input.data instanceof Uint8Array) && !Buffer.isBuffer(input.data)) {
    fail(`${label} must be an image file.`);
  }
  const data = Buffer.from(input.data);
  if (!data.length || data.length > 2 * 1024 * 1024) fail(`${label} must be smaller than 2 MB.`);
  const mimeType = data[0] === 0x89 && data.subarray(1, 4).toString() === 'PNG'
    ? 'image/png'
    : data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff
      ? 'image/jpeg'
      : data.subarray(0, 4).toString() === 'RIFF' && data.subarray(8, 12).toString() === 'WEBP'
        ? 'image/webp'
        : '';
  if (!mimeType) fail(`${label} must be a PNG, JPEG, or WebP image.`);
  return { data, mimeType };
}

function imageDataUrl(row) {
  if (!row.photo_data || !row.photo_mime_type) return null;
  return `data:${row.photo_mime_type};base64,${Buffer.from(row.photo_data).toString('base64')}`;
}

function getSchoolProfile(db) {
  const row = db.prepare('SELECT * FROM school_profile WHERE id = 1').get();
  const fallbackSchoolName = db.prepare("SELECT value FROM settings WHERE key = 'school_name'").get()?.value || '';
  return {
    schoolName: row?.school_name || fallbackSchoolName,
    motto: row?.motto || '',
    ownershipType: row?.ownership_type || '',
    schoolCode: row?.school_code || '',
    physicalAddress: row?.physical_address || '',
    digitalAddress: row?.digital_address || '',
    townCity: row?.town_city || '',
    region: row?.region || '',
    postalAddress: row?.postal_address || '',
    circuit: row?.circuit || '',
    district: row?.district || '',
    primaryPhone: row?.primary_phone || '',
    secondaryPhone: row?.secondary_phone || '',
    whatsappNumber: row?.whatsapp_number || '',
    officialEmail: row?.official_email || '',
    website: row?.website || '',
    headmasterName: row?.headmaster_name || '',
    useHeadmasterSignature: Boolean(row?.headmaster_signature_enabled),
    headmasterSignature: row?.headmaster_signature_data && row?.headmaster_signature_mime_type
      ? `data:${row.headmaster_signature_mime_type};base64,${Buffer.from(row.headmaster_signature_data).toString('base64')}`
      : null,
    bursarName: row?.bursar_name || '',
    officialStamp: row?.official_stamp_data && row?.official_stamp_mime_type
      ? `data:${row.official_stamp_mime_type};base64,${Buffer.from(row.official_stamp_data).toString('base64')}`
      : null,
    bankAccountName: row?.bank_account_name || '',
    bankName: row?.bank_name || '',
    bankBranch: row?.bank_branch || '',
    bankAccountNumber: row?.bank_account_number || '',
    momoNumber: row?.momo_number || '',
    merchantId: row?.merchant_id || '',
    tin: row?.tin || '',
    updatedAt: row?.updated_at || ''
  };
}

function saveLogo(db, kind, logo) {
  if (!logo) return;
  db.prepare(`
    INSERT INTO school_logos (kind, mime_type, image_data, updated_at)
    VALUES (?, ?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(kind) DO UPDATE SET
      mime_type = excluded.mime_type, image_data = excluded.image_data, updated_at = CURRENT_TIMESTAMP
  `).run(kind, logo.mimeType, logo.data);
}

function getSchoolBranding(db) {
  const logos = Object.fromEntries(db.prepare('SELECT kind, mime_type, image_data FROM school_logos').all()
    .map((row) => [row.kind, `data:${row.mime_type};base64,${Buffer.from(row.image_data).toString('base64')}`]));
  return { schoolName: getBootstrapStatus(db).schoolName, logos };
}

function prepareSchoolProfile(db, input = {}, initialSetup = false) {
  const values = schoolProfileValues(input);
  const current = db.prepare('SELECT * FROM school_profile WHERE id = 1').get();
  const currentPrimaryLogo = db.prepare("SELECT kind FROM school_logos WHERE kind = 'primary'").get();
  const primaryLogo = validateImage(input.primaryLogo, 'Primary school crest / logo', initialSetup || !currentPrimaryLogo);
  if (input.primaryLogoCleared === 'true' && !primaryLogo) fail('A primary school logo is required.');
  const secondaryLogo = validateImage(input.secondaryLogo, 'Second school logo');
  const signature = validateImage(input.headmasterSignature, 'Headmaster signature');
  const stamp = validateImage(input.officialStamp, 'Official school stamp');
  const signatureCleared = input.headmasterSignatureCleared === true || input.headmasterSignatureCleared === 'true';
  const stampCleared = input.officialStampCleared === true || input.officialStampCleared === 'true';
  const signatureMimeType = signature?.mimeType
    || (signatureCleared ? '' : current?.headmaster_signature_mime_type || '');
  const signatureData = signature?.data
    || (signatureCleared ? null : current?.headmaster_signature_data || null);
  if (values.headmasterSignatureEnabled && !signatureData) {
    fail('Upload a headmaster signature or turn off the digital signature option.');
  }
  const stampMimeType = stamp?.mimeType || (stampCleared ? '' : current?.official_stamp_mime_type || '');
  const stampData = stamp?.data || (stampCleared ? null : current?.official_stamp_data || null);
  return {
    values,
    primaryLogo,
    secondaryLogo,
    secondaryLogoCleared: input.secondaryLogoCleared === true || input.secondaryLogoCleared === 'true',
    signatureMimeType,
    signatureData,
    stampMimeType,
    stampData,
    stampCleared
  };
}

function persistSchoolProfile(db, prepared) {
  const { values } = prepared;
  db.prepare(`
    INSERT INTO school_profile (
      id, school_name, motto, ownership_type, school_code, physical_address, digital_address,
      town_city, region, postal_address, circuit, district, primary_phone, secondary_phone,
      whatsapp_number, official_email, website, headmaster_name, headmaster_signature_enabled,
      headmaster_signature_mime_type, headmaster_signature_data, bursar_name,
      official_stamp_mime_type, official_stamp_data, bank_account_name, bank_name, bank_branch,
      bank_account_number, momo_number, merchant_id, tin, updated_at
    ) VALUES (
      1, @schoolName, @motto, @ownershipType, @schoolCode, @physicalAddress, @digitalAddress,
      @townCity, @region, @postalAddress, @circuit, @district, @primaryPhone, @secondaryPhone,
      @whatsappNumber, @officialEmail, @website, @headmasterName, @headmasterSignatureEnabled,
      @signatureMimeType, @signatureData, @bursarName, @stampMimeType, @stampData,
      @bankAccountName, @bankName, @bankBranch, @bankAccountNumber, @momoNumber, @merchantId,
      @tin, CURRENT_TIMESTAMP
    )
    ON CONFLICT(id) DO UPDATE SET
      school_name = excluded.school_name, motto = excluded.motto,
      ownership_type = excluded.ownership_type, school_code = excluded.school_code,
      physical_address = excluded.physical_address, digital_address = excluded.digital_address,
      town_city = excluded.town_city, region = excluded.region, postal_address = excluded.postal_address,
      circuit = excluded.circuit, district = excluded.district, primary_phone = excluded.primary_phone,
      secondary_phone = excluded.secondary_phone, whatsapp_number = excluded.whatsapp_number,
      official_email = excluded.official_email, website = excluded.website,
      headmaster_name = excluded.headmaster_name,
      headmaster_signature_enabled = excluded.headmaster_signature_enabled,
      headmaster_signature_mime_type = excluded.headmaster_signature_mime_type,
      headmaster_signature_data = excluded.headmaster_signature_data,
      bursar_name = excluded.bursar_name,
      official_stamp_mime_type = excluded.official_stamp_mime_type,
      official_stamp_data = excluded.official_stamp_data,
      bank_account_name = excluded.bank_account_name, bank_name = excluded.bank_name,
      bank_branch = excluded.bank_branch, bank_account_number = excluded.bank_account_number,
      momo_number = excluded.momo_number, merchant_id = excluded.merchant_id, tin = excluded.tin,
      updated_at = CURRENT_TIMESTAMP
  `).run({
    ...values,
    signatureMimeType: prepared.signatureMimeType,
    signatureData: prepared.signatureData,
    stampMimeType: prepared.stampMimeType,
    stampData: prepared.stampData
  });
  db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('school_name', ?)").run(values.schoolName);
  saveLogo(db, 'primary', prepared.primaryLogo);
  saveLogo(db, 'secondary', prepared.secondaryLogo);
  if (prepared.secondaryLogoCleared) db.prepare("DELETE FROM school_logos WHERE kind = 'secondary'").run();
}

function saveSchoolProfile(db, input = {}) {
  const prepared = prepareSchoolProfile(db, input);
  db.transaction(() => persistSchoolProfile(db, prepared))();
  return getSchoolProfile(db);
}

function createInitialAdmin(db, input = {}) {
  if (db.prepare('SELECT COUNT(*) AS count FROM users').get().count !== 0) {
    fail('Initial administrator setup has already been completed.');
  }
  const name = personName(input.name, 'Administrator name');
  const email = emailValue(input.email);
  const password = passwordValue(input.password);
  if (input.password !== input.confirmPassword) fail('Passwords do not match.');
  const schoolProfile = prepareSchoolProfile(db, input, true);
  const credentials = hashPassword(password);

  const create = db.transaction(() => {
    const teachingAssignments = allTeachingAssignments(db);
    const result = db.prepare(`
      INSERT INTO users (
        name, email, password_hash, password_salt, role, account_type, permissions,
        assigned_classes, assigned_subjects, teaching_assignments
      ) VALUES (?, ?, ?, ?, 'super_admin', 'super_admin', ?, ?, ?, ?)
    `).run(
      name, email, credentials.hash, credentials.salt, JSON.stringify(PORTALS),
      JSON.stringify(Object.keys(teachingAssignments)),
      JSON.stringify([...new Set(Object.values(teachingAssignments).flat())]),
      JSON.stringify(teachingAssignments)
    );
    persistSchoolProfile(db, schoolProfile);
    return result.lastInsertRowid;
  });
  return publicUser(getUserById(db, create()));
}

function setSchoolLogos(db, input = {}) {
  const primaryLogo = validateImage(input.primaryLogo, 'Primary school logo');
  const secondaryLogo = validateImage(input.secondaryLogo, 'Second school logo');
  if (!primaryLogo && !secondaryLogo) fail('Select at least one logo to update.');
  const save = db.transaction(() => {
    saveLogo(db, 'primary', primaryLogo);
    saveLogo(db, 'secondary', secondaryLogo);
  });
  save();
  return getSchoolBranding(db);
}

function authenticate(db, input = {}) {
  const email = emailValue(input.email);
  if (typeof input.password !== 'string' || input.password.length > 200) {
    fail('Email or password is incorrect.');
  }
  const row = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!row || !row.active) fail('Email or password is incorrect.');
  const supplied = crypto.scryptSync(input.password, Buffer.from(row.password_salt, 'hex'), 64);
  const expected = Buffer.from(row.password_hash, 'hex');
  if (supplied.length !== expected.length || !crypto.timingSafeEqual(supplied, expected)) {
    fail('Email or password is incorrect.');
  }
  return parseUser(row);
}

function getDashboard(db, user) {
  const allowed = new Set(user.role === 'super_admin' ? PORTALS : user.permissions);
  const schoolName = db.prepare("SELECT value FROM settings WHERE key = 'school_name'").get()?.value || '';
  const metrics = {};

  if (allowed.has('admissions')) {
    metrics.admissionStudents = db.prepare('SELECT COUNT(*) AS count FROM students WHERE deleted_at IS NULL').get().count;
  }
  if (allowed.has('students')) {
    metrics.students = db.prepare("SELECT COUNT(*) AS count FROM students WHERE status = 'Active'").get().count;
  }
  if (allowed.has('academics')) {
    metrics.subjects = db.prepare('SELECT COUNT(*) AS count FROM subjects').get().count;
  }
  if (allowed.has('finance')) {
    metrics.outstandingFees = db.prepare(`
      SELECT COALESCE(SUM(i.amount_cents - COALESCE(p.paid_cents, 0)), 0) AS cents
      FROM fee_invoices i
      LEFT JOIN (
        SELECT invoice_id, SUM(amount_cents) AS paid_cents FROM payments GROUP BY invoice_id
      ) p ON p.invoice_id = i.id
    `).get().cents / 100;
  }
  if (allowed.has('tutors')) {
    metrics.openTutorBooks = db.prepare("SELECT COUNT(*) AS count FROM tutor_books WHERE status = 'Open'").get().count;
  }
  if (allowed.has('administrator')) {
    metrics.users = db.prepare('SELECT COUNT(*) AS count FROM users WHERE active = 1').get().count;
  }
  return { schoolName, metrics };
}

function studentRecord(row) {
  if (!row) return null;
  return {
    ...row,
    status: row.deleted_at ? 'Archived' : row.completed_at ? 'Complete' : row.status,
    photo: imageDataUrl(row)
  };
}

function studentQueryValues(input = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) fail('Student query is invalid.');
  const columns = Array.isArray(input.columns)
    ? [...new Set(input.columns)]
    : STUDENT_QUERY_COLUMNS.map((column) => column.id);
  if (columns.length === 0 || columns.some((id) => !STUDENT_QUERY_COLUMNS.some((column) => column.id === id))) {
    fail('Select at least one valid student query column.');
  }
  const classFilter = optionalText(input.classFilter, 'Class filter', 160);
  const statusFilter = optionalText(input.statusFilter, 'Status filter', 20);
  if (statusFilter && !['All', 'Active', 'Inactive', 'Complete', 'Archived'].includes(statusFilter)) {
    fail('Student status filter is invalid.');
  }
  const genderFilter = optionalText(input.genderFilter, 'Gender filter', 40);
  if (genderFilter && !['Male', 'Female', 'Other', 'Not specified'].includes(genderFilter)) {
    fail('Student gender filter is invalid.');
  }
  const sortColumn = input.sortColumn || 'studentName';
  if (!STUDENT_QUERY_COLUMNS.some((column) => column.id === sortColumn)) fail('Student query sort column is invalid.');
  const sortDirection = input.sortDirection || 'asc';
  if (!['asc', 'desc'].includes(sortDirection)) fail('Student query sort direction is invalid.');
  const pageSize = input.pageSize === undefined ? 20 : Number(input.pageSize);
  if (![10, 20, 50, 100].includes(pageSize)) fail('Student query page size is invalid.');
  return {
    columns,
    classFilter,
    statusFilter,
    yearFilter: optionalText(input.yearFilter, 'Year filter', 20),
    genderFilter,
    searchTerm: optionalText(input.searchTerm, 'Search term', 160),
    reportTitle: optionalText(input.reportTitle, 'Report title', 160),
    sortColumn,
    sortDirection,
    pageSize
  };
}

function studentQueryColumnValue(student, columnId) {
  const values = {
    studentId: student.student_no,
    studentName: [student.first_name, student.other_names, student.last_name].filter(Boolean).join(' '),
    gender: student.gender || 'Not specified',
    dob: student.date_of_birth,
    class: student.class_name,
    year: student.school_year,
    status: student.status,
    admissionDate: student.admission_date,
    motherName: student.mother_name,
    motherContact: student.mother_phone,
    fatherName: student.father_name,
    fatherContact: student.father_phone,
    guardian: student.guardian_name,
    parentEmail: student.parent_email
  };
  return values[columnId] ?? '';
}

function getStudentQueryResults(db, input = {}) {
  const query = studentQueryValues(input);
  const search = query.searchTerm.toLocaleLowerCase();
  return listStudents(db).filter((student) => {
    const status = student.status;
    if (query.statusFilter === 'Archived') {
      if (status !== 'Archived') return false;
    } else {
      if (status === 'Archived') return false;
      if (query.statusFilter && query.statusFilter !== 'All' && status !== query.statusFilter) return false;
    }
    if (query.classFilter && student.class_name !== query.classFilter) return false;
    if (query.yearFilter && student.school_year !== query.yearFilter) return false;
    if (query.genderFilter) {
      const gender = String(student.gender || '').trim().toLocaleLowerCase();
      if (query.genderFilter === 'Not specified') {
        if (gender) return false;
      } else if (query.genderFilter === 'Other') {
        if (!gender || gender === 'male' || gender === 'female') return false;
      } else if (gender !== query.genderFilter.toLocaleLowerCase()) {
        return false;
      }
    }
    if (search) {
      const searchable = [
        ...STUDENT_QUERY_COLUMNS.map((column) => studentQueryColumnValue(student, column.id)),
        student.mother_residence,
        student.father_residence,
        student.guardian_phone,
        student.address,
        student.deleted_at
      ].filter(Boolean).join(' ').toLocaleLowerCase();
      if (!searchable.includes(search)) return false;
    }
    return true;
  }).sort((left, right) => {
    const leftValue = String(studentQueryColumnValue(left, query.sortColumn) || '').toLocaleLowerCase();
    const rightValue = String(studentQueryColumnValue(right, query.sortColumn) || '').toLocaleLowerCase();
    return leftValue.localeCompare(rightValue, undefined, { numeric: true }) * (query.sortDirection === 'asc' ? 1 : -1);
  });
}

function getStudentQueryExportData(db, input = {}) {
  const query = studentQueryValues(input);
  const rows = getStudentQueryResults(db, query);
  const columnLabels = new Map(STUDENT_QUERY_COLUMNS.map((column) => [column.id, column.label]));
  return {
    headers: query.columns.map((column) => columnLabels.get(column)),
    rows: rows.map((student) => query.columns.map((column) => studentQueryColumnValue(student, column)))
  };
}

function getStudentStatistics(db) {
  const students = listStudents(db);
  const currentStudents = students.filter((student) => student.status !== 'Archived');
  const classes = [...new Set([
    ...listSchoolClasses(db),
    ...currentStudents.map((student) => student.class_name).filter(Boolean)
  ])];
  const categories = ['Active', 'Inactive', 'Complete'];
  const summaries = {};
  const counts = {};

  for (const status of categories) {
    const categoryStudents = currentStudents.filter((student) => student.status === status);
    const classRows = new Map(classes.map((className) => [className, {
      className, male: 0, female: 0, other: 0, unspecified: 0, total: 0
    }]));
    for (const student of categoryStudents) {
      if (!classRows.has(student.class_name)) {
        classRows.set(student.class_name, {
          className: student.class_name, male: 0, female: 0, other: 0, unspecified: 0, total: 0
        });
      }
      const row = classRows.get(student.class_name);
      const gender = String(student.gender || '').trim().toLocaleLowerCase();
      if (gender === 'male') row.male += 1;
      else if (gender === 'female') row.female += 1;
      else if (gender) row.other += 1;
      else row.unspecified += 1;
      row.total += 1;
    }
    const rows = [...classRows.values()].filter((row) => row.total > 0);
    const totals = rows.reduce((total, row) => ({
      male: total.male + row.male,
      female: total.female + row.female,
      other: total.other + row.other,
      unspecified: total.unspecified + row.unspecified,
      total: total.total + row.total
    }), { male: 0, female: 0, other: 0, unspecified: 0, total: 0 });
    summaries[status] = { rows, totals };
    counts[status] = categoryStudents.length;
  }

  const grandTotal = categories.reduce((total, status) => total + counts[status], 0);
  const grandGenderTotals = categories.reduce((total, status) => ({
    male: total.male + summaries[status].totals.male,
    female: total.female + summaries[status].totals.female,
    other: total.other + summaries[status].totals.other,
    unspecified: total.unspecified + summaries[status].totals.unspecified,
    total: total.total + summaries[status].totals.total
  }), { male: 0, female: 0, other: 0, unspecified: 0, total: 0 });

  return {
    counts: { ...counts, GrandTotal: grandTotal, Archived: students.length - currentStudents.length },
    summaries,
    grandGenderTotals
  };
}

function listStudentSavedQueries(db, actor) {
  if (!actor || !Number.isSafeInteger(actor.id)) fail('Query owner is invalid.');
  return db.prepare(`
    SELECT id, user_id, visibility, name, query_json, created_at, updated_at
    FROM student_saved_queries
    WHERE visibility = 'shared' OR user_id = ?
    ORDER BY visibility = 'shared' DESC, updated_at DESC, id DESC
  `).all(actor.id).map((row) => ({
    id: row.id,
    userId: row.user_id,
    visibility: row.visibility,
    name: row.name,
    config: JSON.parse(row.query_json),
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }));
}

function saveStudentQuery(db, actor, input = {}) {
  if (!actor || !Number.isSafeInteger(actor.id)) fail('Query owner is invalid.');
  const name = requiredText(input.name, 'Saved query name', 80);
  const config = studentQueryValues(input.config);
  const visibility = ['super_admin', 'administrator'].includes(actor.role) ? 'shared' : 'private';
  const result = db.prepare(`
    INSERT INTO student_saved_queries (user_id, visibility, name, query_json)
    VALUES (?, ?, ?, ?)
  `).run(actor.id, visibility, name, JSON.stringify(config));
  return listStudentSavedQueries(db, actor).find((query) => query.id === Number(result.lastInsertRowid));
}

function deleteStudentQuery(db, actor, input = {}) {
  if (!actor || !Number.isSafeInteger(actor.id)) fail('Query owner is invalid.');
  const id = positiveId(input.id, 'Saved query');
  const query = db.prepare('SELECT user_id, visibility FROM student_saved_queries WHERE id = ?').get(id);
  if (!query) fail('Saved query was not found.');
  const canDelete = query.visibility === 'shared'
    ? ['super_admin', 'administrator'].includes(actor.role)
    : query.user_id === actor.id;
  if (!canDelete) fail('You do not have permission to delete this saved query.');
  db.prepare('DELETE FROM student_saved_queries WHERE id = ?').run(id);
  return { id };
}

function listStudents(db) {
  return db.prepare('SELECT * FROM students ORDER BY deleted_at IS NOT NULL, last_name COLLATE NOCASE, first_name COLLATE NOCASE').all()
    .map(studentRecord);
}

function listActiveStudents(db) {
  return db.prepare(`
    SELECT * FROM students WHERE deleted_at IS NULL AND completed_at IS NULL AND status = 'Active'
    ORDER BY last_name COLLATE NOCASE, first_name COLLATE NOCASE
  `).all().map(studentRecord);
}

function listArchivedStudents(db) {
  return db.prepare(`
    SELECT * FROM students WHERE deleted_at IS NOT NULL
    ORDER BY deleted_at DESC, last_name COLLATE NOCASE, first_name COLLATE NOCASE
  `).all().map(studentRecord);
}

function countArchivedStudents(db) {
  return db.prepare('SELECT COUNT(*) AS count FROM students WHERE deleted_at IS NOT NULL').get().count;
}

function studentValues(input) {
  const photo = input.photo ? validateImage(input.photo, 'Student photo') : null;
  const status = input.status === undefined ? null : input.status;
  if (status !== null && !['Active', 'Inactive', 'Complete'].includes(status)) fail('Student status is invalid.');
  return {
    studentNo: optionalText(input.studentNo, 'Student number', 40),
    firstName: personName(input.firstName, 'First name'),
    lastName: personName(input.lastName, 'Last name'),
    otherNames: personName(input.otherNames, 'Other names', true),
    gender: optionalText(input.gender, 'Gender', 30),
    dateOfBirth: dateValue(input.dateOfBirth, 'Date of birth'),
    className: requiredText(input.className, 'Class'),
    schoolYear: optionalText(input.schoolYear, 'School year', 20),
    admissionDate: dateValue(input.admissionDate, 'Admission date'),
    guardianName: personName(input.guardianName, 'Guardian name', true),
    guardianPhone: phoneValue(input.guardianPhone, 'Guardian phone'),
    motherName: personName(input.motherName, 'Mother name', true),
    motherPhone: phoneValue(input.motherPhone, 'Mother phone'),
    motherResidence: optionalText(input.motherResidence, 'Mother residence', 500),
    fatherName: personName(input.fatherName, 'Father name', true),
    fatherPhone: phoneValue(input.fatherPhone, 'Father phone'),
    fatherResidence: optionalText(input.fatherResidence, 'Father residence', 500),
    parentEmail: optionalEmail(input.parentEmail, 'parent email'),
    address: optionalText(input.address, 'Address', 500),
    status,
    photo,
    photoCleared: Number(input.photoCleared === true || input.photoCleared === 'true')
  };
}

function saveStudent(db, input = {}) {
  const values = studentValues(input);
  if (input.id) {
    const id = positiveId(input.id, 'Student');
    const existing = db.prepare('SELECT student_no FROM students WHERE id = ?').get(id);
    if (!existing) fail('Student was not found.');
    const result = db.prepare(`
      UPDATE students SET student_no = @studentNo, first_name = @firstName, last_name = @lastName,
        other_names = @otherNames, gender = @gender, date_of_birth = @dateOfBirth,
        class_name = @className, school_year = @schoolYear, admission_date = @admissionDate,
        guardian_name = @guardianName, guardian_phone = @guardianPhone,
        mother_name = @motherName, mother_phone = @motherPhone, mother_residence = @motherResidence,
        father_name = @fatherName, father_phone = @fatherPhone, father_residence = @fatherResidence,
        parent_email = @parentEmail, address = @address,
        status = CASE WHEN @status = 'Complete' THEN 'Inactive' ELSE COALESCE(@status, status) END,
        completed_at = CASE WHEN @status = 'Complete' THEN COALESCE(completed_at, CURRENT_TIMESTAMP)
          WHEN @status IS NOT NULL THEN NULL ELSE completed_at END,
        photo_mime_type = CASE WHEN @photoCleared THEN '' WHEN @photoData IS NOT NULL THEN @photoMimeType ELSE photo_mime_type END,
        photo_data = CASE WHEN @photoCleared THEN NULL WHEN @photoData IS NOT NULL THEN @photoData ELSE photo_data END,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = @id
    `).run({
      ...values,
      studentNo: values.studentNo || existing.student_no,
      photoMimeType: values.photo?.mimeType || '',
      photoData: values.photo?.data || null,
      id
    });
    if (result.changes === 0) fail('Student was not found.');
    return studentRecord(db.prepare('SELECT * FROM students WHERE id = ?').get(id));
  }

  const create = db.transaction(() => {
    const result = db.prepare(`
      INSERT INTO students (
        student_no, first_name, last_name, other_names, gender, date_of_birth,
        class_name, school_year, admission_date, guardian_name, guardian_phone,
        mother_name, mother_phone, mother_residence, father_name, father_phone, father_residence,
        parent_email, address, photo_mime_type, photo_data, status, completed_at
      ) VALUES ('PENDING', @firstName, @lastName, @otherNames, @gender, @dateOfBirth,
        @className, @schoolYear, @admissionDate, @guardianName, @guardianPhone,
        @motherName, @motherPhone, @motherResidence, @fatherName, @fatherPhone, @fatherResidence,
        @parentEmail, @address, @photoMimeType, @photoData,
        CASE WHEN @status = 'Complete' THEN 'Inactive' ELSE COALESCE(@status, 'Active') END,
        CASE WHEN @status = 'Complete' THEN CURRENT_TIMESTAMP ELSE NULL END)
    `).run({
      ...values,
      photoMimeType: values.photo?.mimeType || '',
      photoData: values.photo?.data || null
    });
    const id = Number(result.lastInsertRowid);
    const year = String(new Date().getFullYear());
    const yearPrefix = `${year}02`;
    const lastSequence = db.prepare(`
      SELECT MAX(CAST(substr(student_no, 7, 4) AS INTEGER)) AS sequence
      FROM students
      WHERE student_no GLOB ?
    `).get(`${yearPrefix}[0-9][0-9][0-9][0-9]`).sequence || 0;
    if (lastSequence >= 9999) fail(`No more student index numbers are available for ${year}.`);
    const studentNo = `${yearPrefix}${String(lastSequence + 1).padStart(4, '0')}`;
    db.prepare('UPDATE students SET student_no = ? WHERE id = ?').run(studentNo, id);
    return id;
  });
  return studentRecord(db.prepare('SELECT * FROM students WHERE id = ?').get(create()));
}

function setStudentStatus(db, input = {}) {
  const id = positiveId(input.id, 'Student');
  if (!['Active', 'Inactive', 'Complete'].includes(input.status)) fail('Student status is invalid.');
  const result = db.prepare(`
    UPDATE students SET
      status = CASE WHEN ? = 'Complete' THEN 'Inactive' ELSE ? END,
      completed_at = CASE WHEN ? = 'Complete' THEN COALESCE(completed_at, CURRENT_TIMESTAMP) ELSE NULL END,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(input.status, input.status, input.status, id);
  if (result.changes === 0) fail('Student was not found.');
  return studentRecord(db.prepare('SELECT * FROM students WHERE id = ?').get(id));
}

function setStudentDeleted(db, input = {}) {
  const id = positiveId(input.id, 'Student');
  if (typeof input.deleted !== 'boolean') fail('Student archive status is invalid.');
  const result = db.prepare(`
    UPDATE students SET deleted_at = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?
  `).run(input.deleted ? new Date().toISOString() : null, id);
  if (result.changes === 0) fail('Student was not found.');
  return studentRecord(db.prepare('SELECT * FROM students WHERE id = ?').get(id));
}

function importStudents(db, input = {}) {
  if (!Array.isArray(input.students) || input.students.length === 0) fail('Choose at least one student to import.');
  if (input.students.length > 500) fail('Import files may contain no more than 500 students at a time.');
  const importRows = db.transaction(() => input.students.map((student, index) => {
    try {
      if (!student || typeof student !== 'object' || Array.isArray(student) || student.id) {
        fail('Each import row must contain new student details only.');
      }
      return saveStudent(db, student);
    } catch (error) {
      fail(`Import row ${index + 1}: ${error.message}`);
    }
  }));
  return importRows();
}

function recordAdmissionAudit(db, input = {}) {
  const actor = input.actor;
  if (!actor || !Number.isSafeInteger(actor.id)) fail('Audit actor is invalid.');
  const action = requiredText(input.action, 'Audit action', 80);
  const details = optionalText(input.details, 'Audit details', 500);
  db.prepare(`
    INSERT INTO admissions_audit (actor_id, actor_name, actor_email, action, details)
    VALUES (?, ?, ?, ?, ?)
  `).run(actor.id, requiredText(actor.name, 'Audit user', 120), emailValue(actor.email), action, details);
}

function listAdmissionsAudit(db) {
  return db.prepare(`
    SELECT id, actor_name, actor_email, action, details, created_at
    FROM admissions_audit ORDER BY created_at DESC, id DESC LIMIT 1000
  `).all();
}

function recordSystemAudit(db, input = {}) {
  const actor = input.actor && typeof input.actor === 'object' ? input.actor : {};
  const actorId = Number.isSafeInteger(actor.id) ? actor.id : null;
  const actorName = optionalText(input.actorName ?? actor.name, 'Audit user', 120) || 'Unknown user';
  const actorEmail = optionalText(input.actorEmail ?? actor.email, 'Audit email', 254).toLocaleLowerCase();
  const portal = requiredText(input.portal, 'Audit portal', 40);
  if (!['System', 'Dashboard', 'Admissions', 'Students', 'Academics', 'Finance',
    'Tutors', 'Administrator'].includes(portal)) fail('Audit portal is invalid.');
  const action = requiredText(input.action, 'Audit action', 120);
  const entityType = optionalText(input.entityType, 'Audit record type', 80);
  const entityId = input.entityId == null ? '' : optionalText(String(input.entityId), 'Audit record ID', 100);
  const details = optionalText(input.details, 'Audit details', 2000);
  const outcome = input.outcome || 'success';
  if (!['success', 'failure', 'cancelled'].includes(outcome)) fail('Audit outcome is invalid.');
  const sourceChannel = optionalText(input.sourceChannel, 'Audit source', 100);
  db.prepare(`
    INSERT INTO system_audit (
      actor_id, actor_name, actor_email, portal, action, entity_type, entity_id,
      details, outcome, source_channel
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(actorId, actorName, actorEmail, portal, action, entityType, entityId,
    details, outcome, sourceChannel);
}

function listSystemAudit(db) {
  return db.prepare(`
    SELECT id, actor_id, actor_name, actor_email, portal, action, entity_type,
      entity_id, details, outcome, source_channel, created_at
    FROM system_audit ORDER BY created_at DESC, id DESC
  `).all();
}

function changeOwnPassword(db, actor, input = {}) {
  if (typeof input.currentPassword !== 'string' || typeof input.newPassword !== 'string') {
    fail('Enter your current password and a new password.');
  }
  const newPassword = passwordValue(input.newPassword);
  if (input.newPassword !== input.confirmPassword) fail('New passwords do not match.');
  if (input.currentPassword === newPassword) fail('Choose a password different from your current one.');
  const row = db.prepare('SELECT password_hash, password_salt FROM users WHERE id = ? AND active = 1').get(actor.id);
  if (!row) fail('This account is no longer active.');
  const supplied = crypto.scryptSync(input.currentPassword, Buffer.from(row.password_salt, 'hex'), 64);
  const expected = Buffer.from(row.password_hash, 'hex');
  if (supplied.length !== expected.length || !crypto.timingSafeEqual(supplied, expected)) {
    fail('Current password is incorrect.');
  }
  const credentials = hashPassword(newPassword);
  db.prepare('UPDATE users SET password_hash = ?, password_salt = ? WHERE id = ?')
    .run(credentials.hash, credentials.salt, actor.id);
  return true;
}

function getAdmissionReport(db, input = {}) {
  const conditions = ['deleted_at IS NULL'];
  const values = {};
  const fromDate = input.fromDate ? dateValue(input.fromDate, 'Start date') : '';
  const toDate = input.toDate ? dateValue(input.toDate, 'End date') : '';
  if (fromDate && toDate && fromDate > toDate) fail('Start date cannot be after end date.');
  const filters = [
    ['className', 'class_name'],
    ['gender', 'gender'],
    ['schoolYear', 'school_year']
  ];
  for (const [key, column] of filters) {
    if (input[key]) {
      conditions.push(`${column} = @${key}`);
      values[key] = optionalText(input[key], key, 100);
    }
  }
  if (fromDate) {
    conditions.push('admission_date >= @fromDate');
    values.fromDate = fromDate;
  }
  if (toDate) {
    conditions.push('admission_date <= @toDate');
    values.toDate = toDate;
  }
  return db.prepare(`
    SELECT student_no, first_name, other_names, last_name, gender, date_of_birth, class_name,
      school_year, admission_date, guardian_name, guardian_phone, mother_name, mother_phone,
      father_name, father_phone, parent_email, address, status
    FROM students WHERE ${conditions.join(' AND ')}
    ORDER BY class_name COLLATE NOCASE, last_name COLLATE NOCASE, first_name COLLATE NOCASE
  `).all(values);
}

function listSchoolClasses(db) {
  return db.prepare(`
    SELECT name FROM school_classes
    UNION
    SELECT DISTINCT class_name AS name FROM students WHERE trim(class_name) != ''
    ORDER BY name COLLATE NOCASE
  `).all().map((row) => row.name);
}

function getSchoolSetupData(db) {
  return { classes: listSchoolClasses(db) };
}

function saveSchoolClass(db, input = {}) {
  const name = requiredText(input.name, 'Class name', 80);
  const duplicate = db.prepare(`
    SELECT id FROM school_classes WHERE name = ? COLLATE NOCASE AND id != COALESCE(?, -1)
  `).get(name, input.id ? positiveId(input.id, 'Class') : null);
  if (duplicate) fail('This class already exists.');
  if (input.id) {
    const id = positiveId(input.id, 'Class');
    const result = db.prepare('UPDATE school_classes SET name = ? WHERE id = ?').run(name, id);
    if (result.changes === 0) fail('Class was not found.');
  } else {
    db.prepare('INSERT INTO school_classes (name) VALUES (?)').run(name);
  }
  return listSchoolClasses(db);
}

function getAcademics(db) {
  const recordSheets = db.prepare(`
    SELECT sh.*, s.student_no, s.first_name, s.other_names, s.last_name, s.gender, s.photo_data,
      s.photo_mime_type, t.name AS term_name, t.school_year
    FROM academic_record_sheets sh
    JOIN students s ON s.id = sh.student_id
    JOIN academic_terms t ON t.id = sh.term_id
    ORDER BY t.school_year DESC, t.id DESC, sh.class_name COLLATE NOCASE,
      s.last_name COLLATE NOCASE, s.first_name COLLATE NOCASE
  `).all();
  const sheetSubjects = db.prepare(`
    SELECT r.*, sub.name AS subject_name, sub.code AS subject_code
    FROM academic_records r
    JOIN subjects sub ON sub.id = r.subject_id
    ORDER BY sub.name COLLATE NOCASE
  `).all();
  const subjectsBySheet = new Map();
  const sheetByStudentAndTerm = new Map(recordSheets.map((sheet) => [
    `${sheet.student_id}:${sheet.term_id}`, sheet
  ]));
  for (const subject of sheetSubjects) {
    const sheet = sheetByStudentAndTerm.get(`${subject.student_id}:${subject.term_id}`);
    if (!sheet) continue;
    if (!subjectsBySheet.has(sheet.id)) subjectsBySheet.set(sheet.id, []);
    subjectsBySheet.get(sheet.id).push({
      id: subject.id,
      subjectId: subject.subject_id,
      subjectName: subject.subject_name,
      subjectCode: subject.subject_code,
      classScore: subject.class_score,
      examScore: subject.exam_score,
      score: subject.score,
      maxScore: subject.max_score,
      legacy: subject.class_score === null && subject.exam_score === null,
      remarks: subject.remarks
    });
  }
  for (const sheet of recordSheets) {
    sheet.subjects = subjectsBySheet.get(sheet.id) || [];
    sheet.totalScore = sheet.subjects.reduce((sum, subject) => sum + Number(subject.score), 0);
    sheet.maximumScore = sheet.subjects.reduce((sum, subject) => sum + Number(subject.maxScore), 0);
    sheet.averageScore = sheet.maximumScore
      ? Math.round((sheet.totalScore / sheet.maximumScore) * 10000) / 100
      : 0;
    sheet.photo = imageDataUrl(sheet);
    delete sheet.photo_data;
    delete sheet.photo_mime_type;
  }
  rankAcademicSheets(recordSheets);

  const examRecordSheets = db.prepare(`
    SELECT sh.*, s.student_no, s.first_name, s.other_names, s.last_name, s.gender, s.photo_data,
      s.photo_mime_type, t.name AS term_name, t.school_year
    FROM exam_record_sheets sh
    JOIN students s ON s.id = sh.student_id
    JOIN academic_terms t ON t.id = sh.term_id
    ORDER BY t.school_year DESC, t.id DESC, sh.class_name COLLATE NOCASE,
      s.last_name COLLATE NOCASE, s.first_name COLLATE NOCASE
  `).all();
  const examSubjects = db.prepare(`
    SELECT r.*, sub.name AS subject_name, sub.code AS subject_code
    FROM exam_records r
    JOIN subjects sub ON sub.id = r.subject_id
    ORDER BY sub.name COLLATE NOCASE
  `).all();
  const examSubjectsBySheet = new Map();
  const examSheetByStudentAndTerm = new Map(examRecordSheets.map((sheet) => [
    `${sheet.student_id}:${sheet.term_id}`, sheet
  ]));
  for (const subject of examSubjects) {
    const sheet = examSheetByStudentAndTerm.get(`${subject.student_id}:${subject.term_id}`);
    if (!sheet) continue;
    if (!examSubjectsBySheet.has(sheet.id)) examSubjectsBySheet.set(sheet.id, []);
    examSubjectsBySheet.get(sheet.id).push({
      id: subject.id,
      subjectId: subject.subject_id,
      subjectName: subject.subject_name,
      subjectCode: subject.subject_code,
      score: subject.score,
      maxScore: subject.max_score
    });
  }
  for (const sheet of examRecordSheets) {
    sheet.subjects = examSubjectsBySheet.get(sheet.id) || [];
    sheet.totalScore = sheet.subjects.reduce((sum, subject) => sum + Number(subject.score), 0);
    sheet.maximumScore = sheet.subjects.reduce((sum, subject) => sum + Number(subject.maxScore), 0);
    sheet.averageScore = sheet.maximumScore
      ? Math.round((sheet.totalScore / sheet.maximumScore) * 10000) / 100
      : 0;
    sheet.photo = imageDataUrl(sheet);
    delete sheet.photo_data;
    delete sheet.photo_mime_type;
  }
  rankAcademicSheets(examRecordSheets);

  const mockRecords = db.prepare(`
    SELECT m.*, s.student_no, s.first_name, s.other_names, s.last_name, s.gender, s.photo_data,
      s.photo_mime_type
    FROM mock_records m
    JOIN students s ON s.id = m.student_id
    ORDER BY m.academic_year DESC, m.term COLLATE NOCASE, m.class_name COLLATE NOCASE,
      m.mock_key COLLATE NOCASE, s.last_name COLLATE NOCASE, s.first_name COLLATE NOCASE
  `).all().map((record) => ({
    ...record,
    subjects: JSON.parse(record.subjects_json),
    published: Boolean(record.published),
    photo: imageDataUrl(record)
  }));
  for (const record of mockRecords) {
    delete record.photo_data;
    delete record.photo_mime_type;
  }
  rankMockRecords(mockRecords);

  return {
    students: listStudents(db).filter((student) => !student.deleted_at),
    classes: listSchoolClasses(db),
    terms: db.prepare('SELECT * FROM academic_terms ORDER BY school_year DESC, id DESC').all(),
    subjects: db.prepare('SELECT * FROM subjects ORDER BY name COLLATE NOCASE').all(),
    recordSheets,
    examRecordSheets,
    mockRecords,
    schoolProfile: getSchoolProfile(db),
    logos: getSchoolBranding(db).logos,
    records: db.prepare(`
      SELECT r.*, s.student_no, s.first_name, s.last_name, t.name AS term_name,
        t.school_year, sub.name AS subject_name, sub.code AS subject_code
      FROM academic_records r
      JOIN students s ON s.id = r.student_id
      JOIN academic_terms t ON t.id = r.term_id
      JOIN subjects sub ON sub.id = r.subject_id
      ORDER BY t.school_year DESC, t.id DESC, s.last_name COLLATE NOCASE, sub.name COLLATE NOCASE
    `).all()
  };
}

function rankAcademicSheets(records) {
  const groups = new Map();
  for (const record of records) {
    if (record.deleted_at) continue;
    const key = `${record.class_name}:${record.term_id}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(record);
  }
  for (const group of groups.values()) {
    group.sort((left, right) => right.totalScore - left.totalScore
      || left.last_name.localeCompare(right.last_name)
      || left.first_name.localeCompare(right.first_name));
    group.forEach((record, index) => {
      record.position = index > 0 && record.totalScore === group[index - 1].totalScore
        ? group[index - 1].position : index + 1;
      record.totalStudents = group.length;
    });
  }
}

function importTutorScoresForAcademicRecord(db, input = {}) {
  const className = requiredText(input.className, 'Class', 80);
  const schoolYear = requiredText(input.schoolYear, 'School year', 20);
  const term = requiredText(input.term, 'Term', 80);
  if (!listSchoolClasses(db).some((name) => name.toLocaleLowerCase() === className.toLocaleLowerCase())) {
    fail('Choose a class configured in the school.');
  }

  const books = db.prepare(`
    SELECT * FROM tutor_books
    WHERE book_type IN ('assessment', 'exam')
      AND lower(trim(school_year)) = lower(trim(?))
      AND lower(trim(term)) = lower(trim(?))
      AND lower(trim(class_name)) = lower(trim(?))
    ORDER BY book_type
  `).all(schoolYear, term, className);
  const booksByType = new Map();
  for (const book of books) {
    const matches = booksByType.get(book.book_type) || [];
    matches.push(book);
    booksByType.set(book.book_type, matches);
  }
  for (const [type, matches] of booksByType) {
    if (matches.length > 1) {
      fail(`More than one ${type} book matches ${className}, ${term}, ${schoolYear}.`);
    }
  }
  if (!books.length) {
    return {
      assessmentBookFound: false,
      examBookFound: false,
      unmatchedStudentCount: 0,
      partialAssessmentCount: 0,
      scores: []
    };
  }

  const eligibleStudents = new Set(db.prepare(`
    SELECT id FROM students
    WHERE lower(class_name) = lower(?) AND status = 'Active' AND deleted_at IS NULL
  `).all(className).map((student) => student.id));
  const bookIds = books.map((book) => book.id);
  const placeholders = bookIds.map(() => '?').join(', ');
  const sourceRows = db.prepare(`
    SELECT r.student_id, r.subject_id, r.component, r.score, r.max_score,
      sub.name AS subject_name, sub.class_level, b.book_type
    FROM tutor_scores r
    JOIN tutor_books b ON b.id = r.book_id
    JOIN subjects sub ON sub.id = r.subject_id
    WHERE b.id IN (${placeholders})
    ORDER BY r.student_id, r.subject_id, r.component
  `).all(...bookIds);
  const unmatchedStudents = new Set();
  const imported = new Map();
  const assessmentMaxima = new Map([
    ['CAT 1', 30], ['CAT 2', 30], ['Group work', 20], ['Project work', 20]
  ]);

  for (const row of sourceRows) {
    if (!eligibleStudents.has(row.student_id)) {
      unmatchedStudents.add(row.student_id);
      continue;
    }
    if (row.class_level && row.class_level.toLocaleLowerCase() !== className.toLocaleLowerCase()) continue;
    const key = `${row.student_id}:${row.subject_id}`;
    if (!imported.has(key)) {
      imported.set(key, {
        studentId: row.student_id,
        subjectId: row.subject_id,
        subjectName: row.subject_name,
        assessmentTotal: 0,
        assessmentComponents: new Set(),
        classScore: null,
        examScore: null
      });
    }
    const entry = imported.get(key);
    if (row.book_type === 'assessment') {
      const maximum = assessmentMaxima.get(row.component);
      if (!maximum || Number(row.max_score) !== maximum
        || !Number.isFinite(Number(row.score)) || Number(row.score) < 0 || Number(row.score) > maximum) {
        fail(`Assessment marks for ${row.subject_name} contain an invalid component score.`);
      }
      entry.assessmentTotal += Number(row.score);
      entry.assessmentComponents.add(row.component);
    } else {
      if (row.component !== 'Examination' || Number(row.max_score) !== 100
        || !Number.isFinite(Number(row.score)) || Number(row.score) < 0 || Number(row.score) > 100) {
        fail(`Exam marks for ${row.subject_name} contain an invalid score.`);
      }
      entry.examScore = Math.round(Number(row.score) / 2);
    }
  }

  let partialAssessmentCount = 0;
  const scores = [...imported.values()].map((entry) => {
    if (entry.assessmentComponents.size) {
      entry.classScore = Math.round(entry.assessmentTotal / 2);
      if (entry.assessmentComponents.size < assessmentMaxima.size) partialAssessmentCount += 1;
    }
    delete entry.assessmentTotal;
    entry.assessmentComponents = entry.assessmentComponents.size;
    return entry;
  });
  return {
    assessmentBookFound: booksByType.has('assessment'),
    examBookFound: booksByType.has('exam'),
    unmatchedStudentCount: unmatchedStudents.size,
    partialAssessmentCount,
    scores
  };
}

function rankMockRecords(records) {
  const groups = new Map();
  for (const record of records) {
    if (record.deleted_at) continue;
    const key = `${record.class_name}:${record.academic_year}:${record.term}:${record.mock_key}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(record);
  }
  for (const group of groups.values()) {
    group.sort((left, right) => right.total_score - left.total_score
      || left.last_name.localeCompare(right.last_name)
      || left.first_name.localeCompare(right.first_name));
    group.forEach((record, index) => {
      record.position = index > 0 && record.total_score === group[index - 1].total_score
        ? group[index - 1].position : index + 1;
      record.total_students = group.length;
    });
  }
}

function saveTerm(db, input = {}) {
  const name = requiredText(input.name, 'Term name', 80);
  const schoolYear = requiredText(input.schoolYear, 'School year', 20);
  const startDate = optionalText(input.startDate, 'Start date', 10);
  const endDate = optionalText(input.endDate, 'End date', 10);
  const current = Boolean(input.isCurrent);
  const save = db.transaction(() => {
    if (current) db.prepare('UPDATE academic_terms SET is_current = 0').run();
    if (input.id) {
      const id = positiveId(input.id, 'Term');
      const result = db.prepare(`
        UPDATE academic_terms SET name = ?, school_year = ?, start_date = ?, end_date = ?, is_current = ?
        WHERE id = ?
      `).run(name, schoolYear, startDate, endDate, Number(current), id);
      if (result.changes === 0) fail('Term was not found.');
      return id;
    }
    return Number(db.prepare(`
      INSERT INTO academic_terms (name, school_year, start_date, end_date, is_current)
      VALUES (?, ?, ?, ?, ?)
    `).run(name, schoolYear, startDate, endDate, Number(current)).lastInsertRowid);
  });
  return db.prepare('SELECT * FROM academic_terms WHERE id = ?').get(save());
}

function saveSubject(db, input = {}) {
  const name = requiredText(input.name, 'Subject name', 100);
  const code = requiredText(input.code, 'Subject code', 30).toUpperCase();
  const classLevel = optionalText(input.classLevel, 'Class', 80);
  if (input.id) {
    const id = positiveId(input.id, 'Subject');
    const result = db.prepare('UPDATE subjects SET name = ?, code = ?, class_level = ? WHERE id = ?')
      .run(name, code, classLevel, id);
    if (result.changes === 0) fail('Subject was not found.');
    return db.prepare('SELECT * FROM subjects WHERE id = ?').get(id);
  }
  const id = Number(db.prepare('INSERT INTO subjects (name, code, class_level) VALUES (?, ?, ?)')
    .run(name, code, classLevel).lastInsertRowid);
  return db.prepare('SELECT * FROM subjects WHERE id = ?').get(id);
}

function saveAcademicRecord(db, input = {}) {
  const studentId = positiveId(input.studentId, 'Student');
  const termId = positiveId(input.termId, 'Term');
  const subjectId = positiveId(input.subjectId, 'Subject');
  const score = Number(input.score);
  const maxScore = Number(input.maxScore);
  if (!Number.isFinite(score) || !Number.isFinite(maxScore) || maxScore <= 0 || score < 0 || score > maxScore) {
    fail('Score must be between zero and the maximum score.');
  }
  const remarks = optionalText(input.remarks, 'Remarks', 500);
  const id = Number(db.prepare(`
    INSERT INTO academic_records (student_id, term_id, subject_id, score, max_score, remarks)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT (student_id, term_id, subject_id) DO UPDATE SET
      score = excluded.score, max_score = excluded.max_score, remarks = excluded.remarks,
      updated_at = CURRENT_TIMESTAMP
    RETURNING id
  `).get(studentId, termId, subjectId, score, maxScore, remarks).id);
  return db.prepare('SELECT * FROM academic_records WHERE id = ?').get(id);
}

function ensureAcademicTerm(db, name, schoolYear) {
  let term = db.prepare('SELECT id FROM academic_terms WHERE name = ? COLLATE NOCASE AND school_year = ?')
    .get(name, schoolYear);
  if (!term) {
    const result = db.prepare('INSERT INTO academic_terms (name, school_year) VALUES (?, ?)')
      .run(name, schoolYear);
    term = { id: Number(result.lastInsertRowid) };
  }
  return term.id;
}

function ensureAcademicSubject(db, name, className) {
  let subject = db.prepare(`
    SELECT id FROM subjects
    WHERE name = ? COLLATE NOCASE AND (class_level = ? OR class_level = '')
    ORDER BY CASE WHEN class_level = ? THEN 0 ELSE 1 END LIMIT 1
  `).get(name, className, className);
  if (subject) return subject.id;

  const base = `${name}-${className}`.toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 27);
  let code = base || 'SUBJECT';
  let suffix = 1;
  while (db.prepare('SELECT 1 FROM subjects WHERE code = ? COLLATE NOCASE').get(code)) {
    const postfix = `-${suffix++}`;
    code = `${base.slice(0, 30 - postfix.length)}${postfix}`;
  }
  const result = db.prepare('INSERT INTO subjects (name, code, class_level) VALUES (?, ?, ?)')
    .run(name, code, className);
  return Number(result.lastInsertRowid);
}

function saveAcademicRecordSheets(db, input = {}) {
  const className = requiredText(input.className, 'Class', 80);
  const schoolYear = requiredText(input.schoolYear, 'School year', 20);
  const termName = requiredText(input.term, 'Term', 80);
  const status = input.status === 'published' ? 'published' : input.status === 'draft' || !input.status
    ? 'draft' : fail('Academic record status is invalid.');
  const daysInSession = input.daysInSession === '' || input.daysInSession == null ? 0 : Number(input.daysInSession);
  if (!Number.isInteger(daysInSession) || daysInSession < 0 || daysInSession > 366) {
    fail('Days in session must be a whole number between zero and 366.');
  }
  if (!Array.isArray(input.students) || !input.students.length || input.students.length > 500) {
    fail('Select at least one student; an entry cannot exceed 500 students.');
  }
  const studentIds = input.students.map((entry) => positiveId(entry.studentId, 'Student'));
  if (new Set(studentIds).size !== studentIds.length) fail('A student is listed more than once.');
  const vacationDate = dateValue(input.vacationDate, 'Vacation date');
  const nextTermBegins = dateValue(input.nextTermBegins, 'Next term date');

  const save = db.transaction(() => {
    const termId = ensureAcademicTerm(db, termName, schoolYear);
    const activeClass = db.prepare("SELECT 1 FROM students WHERE class_name = ? COLLATE NOCASE LIMIT 1").get(className);
    if (!listSchoolClasses(db).some((item) => item.toLowerCase() === className.toLowerCase()) && !activeClass) {
      fail('Select a class configured in the school setup.');
    }
    const editingSheet = input.id ? db.prepare('SELECT * FROM academic_record_sheets WHERE id = ?')
      .get(positiveId(input.id, 'Academic record')) : null;
    if (input.id && !editingSheet) fail('Academic record was not found.');
    if (editingSheet && (input.students.length !== 1
      || Number(input.students[0].studentId) !== editingSheet.student_id)) {
      fail('An existing academic report can only be edited for its original student.');
    }

    for (const entry of input.students) {
      const studentId = positiveId(entry.studentId, 'Student');
      const daysAttended = entry.daysAttended === '' || entry.daysAttended == null ? 0 : Number(entry.daysAttended);
      if (!Number.isInteger(daysAttended) || daysAttended < 0 || daysAttended > daysInSession) {
        fail('Days attended must be a whole number between zero and days in session.');
      }
      const promotedTo = optionalText(entry.promotedTo, 'Promoted to', 80);
      const remarks = optionalText(entry.remarks, 'Remarks', 1000);
      const student = db.prepare('SELECT id, class_name, status FROM students WHERE id = ? AND deleted_at IS NULL').get(studentId);
      if (!student) fail('One or more selected students are no longer available.');
      if (!editingSheet && student.status !== 'Active') {
        fail('Only active students may be added to new academic reports.');
      }
      if (!editingSheet && student.class_name.toLowerCase() !== className.toLowerCase()) {
        fail('Each selected student must belong to the chosen class.');
      }
      const currentSheet = db.prepare(`
        SELECT id FROM academic_record_sheets WHERE student_id = ? AND term_id = ?
      `).get(studentId, termId);
      if (currentSheet && (!editingSheet || currentSheet.id !== editingSheet.id) && !input.overwriteExisting) {
        fail('An academic report already exists for a selected student and term. Confirm overwrite or edit the existing report.');
      }
      if (editingSheet) {
        const conflictingSheet = db.prepare(`
          SELECT id FROM academic_record_sheets WHERE student_id = ? AND term_id = ? AND id != ?
        `).get(studentId, termId, editingSheet.id);
        if (conflictingSheet) fail('This student already has an academic report for the selected term.');
        if (editingSheet.term_id !== termId) {
          db.prepare('UPDATE academic_records SET term_id = ? WHERE student_id = ? AND term_id = ?')
            .run(termId, studentId, editingSheet.term_id);
        }
        db.prepare(`
          UPDATE academic_record_sheets SET
            term_id = ?, class_name = ?, status = ?, days_attended = ?, days_in_session = ?,
            promoted_to = ?, vacation_date = ?, next_term_begins = ?, remarks = ?,
            deleted_at = NULL, updated_at = CURRENT_TIMESTAMP
          WHERE id = ?
        `).run(termId, className, status, daysAttended, daysInSession, promotedTo,
          vacationDate, nextTermBegins, remarks, editingSheet.id);
        result = { id: editingSheet.id };
      } else {
        result = db.prepare(`
          INSERT INTO academic_record_sheets
            (student_id, term_id, class_name, status, days_attended, days_in_session,
             promoted_to, vacation_date, next_term_begins, remarks, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
          ON CONFLICT (student_id, term_id) DO UPDATE SET
            class_name = excluded.class_name, status = excluded.status,
            days_attended = excluded.days_attended, days_in_session = excluded.days_in_session,
            promoted_to = excluded.promoted_to, vacation_date = excluded.vacation_date,
            next_term_begins = excluded.next_term_begins, remarks = excluded.remarks,
            deleted_at = NULL, updated_at = CURRENT_TIMESTAMP
          RETURNING id
        `).get(studentId, termId, className, status, daysAttended, daysInSession,
          promotedTo, vacationDate, nextTermBegins, remarks);
      }
      const sheetId = Number(result.id);

      if (!Array.isArray(entry.subjects) || !entry.subjects.length || entry.subjects.length > 100) {
        fail('Each academic report must include at least one subject and no more than 100 subjects.');
      }
      const keptSubjectIds = [];
      const seenSubjectNames = new Set();
      for (const item of entry.subjects) {
        const subjectName = requiredText(item.subjectName, 'Subject name', 100);
        const subjectKey = subjectName.toLocaleLowerCase();
        if (seenSubjectNames.has(subjectKey)) fail('An academic subject is listed more than once.');
        seenSubjectNames.add(subjectKey);
        const subjectId = ensureAcademicSubject(db, subjectName, className);
        keptSubjectIds.push(subjectId);
        let score;
        let maxScore;
        let classScore = null;
        let examScore = null;
        if (item.legacy === true) {
          score = Number(item.score);
          maxScore = Number(item.maxScore);
          if (!Number.isFinite(score) || !Number.isFinite(maxScore)
            || maxScore <= 0 || score < 0 || score > maxScore) {
            fail(`Enter a score between zero and the maximum for ${subjectName}.`);
          }
        } else {
          classScore = item.classScore === '' || item.classScore == null ? 0 : Number(item.classScore);
          examScore = item.examScore === '' || item.examScore == null ? 0 : Number(item.examScore);
          if (!Number.isFinite(classScore) || !Number.isFinite(examScore)
            || classScore < 0 || classScore > 50 || examScore < 0 || examScore > 50) {
            fail(`${subjectName}: class and exam scores must each be between 0 and 50.`);
          }
          score = classScore + examScore;
          maxScore = 100;
        }
        db.prepare(`
          INSERT INTO academic_records
            (student_id, term_id, subject_id, score, max_score, class_score, exam_score, remarks, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, '', CURRENT_TIMESTAMP)
          ON CONFLICT (student_id, term_id, subject_id) DO UPDATE SET
            score = excluded.score, max_score = excluded.max_score,
            class_score = excluded.class_score, exam_score = excluded.exam_score,
            updated_at = CURRENT_TIMESTAMP
        `).run(studentId, termId, subjectId, score, maxScore, classScore, examScore);
      }

      if (keptSubjectIds.length) {
        const placeholders = keptSubjectIds.map(() => '?').join(', ');
        db.prepare(`
          DELETE FROM academic_records
          WHERE student_id = ? AND term_id = ? AND subject_id NOT IN (${placeholders})
        `).run(studentId, termId, ...keptSubjectIds);
      } else {
        db.prepare('DELETE FROM academic_records WHERE student_id = ? AND term_id = ?').run(studentId, termId);
      }
    }
    return { termId, saved: studentIds.length };
  });
  return save();
}

function importTutorExamScores(db, input = {}) {
  const className = requiredText(input.className, 'Class', 80);
  const schoolYear = requiredText(input.schoolYear, 'School year', 20);
  const term = requiredText(input.term, 'Term', 80);
  if (!listSchoolClasses(db).some((name) => name.toLocaleLowerCase() === className.toLocaleLowerCase())) {
    fail('Choose a class configured in the school.');
  }
  const books = db.prepare(`
    SELECT * FROM tutor_books
    WHERE book_type = 'exam'
      AND lower(trim(school_year)) = lower(trim(?))
      AND lower(trim(term)) = lower(trim(?))
      AND lower(trim(class_name)) = lower(trim(?))
  `).all(schoolYear, term, className);
  if (books.length > 1) fail(`More than one exam book matches ${className}, ${term}, ${schoolYear}.`);
  if (!books.length) return { bookFound: false, unmatchedStudentCount: 0, scores: [] };

  const eligibleStudents = new Set(db.prepare(`
    SELECT id FROM students
    WHERE lower(class_name) = lower(?) AND status = 'Active' AND deleted_at IS NULL
  `).all(className).map((student) => student.id));
  const rows = db.prepare(`
    SELECT r.student_id, r.subject_id, r.component, r.score, r.max_score,
      sub.name AS subject_name, sub.class_level
    FROM tutor_scores r
    JOIN subjects sub ON sub.id = r.subject_id
    WHERE r.book_id = ?
    ORDER BY r.student_id, r.subject_id
  `).all(books[0].id);
  const unmatchedStudents = new Set();
  const scores = [];
  for (const row of rows) {
    if (!eligibleStudents.has(row.student_id)) {
      unmatchedStudents.add(row.student_id);
      continue;
    }
    if (row.class_level && row.class_level.toLocaleLowerCase() !== className.toLocaleLowerCase()) continue;
    if (row.component !== 'Examination' || Number(row.max_score) !== 100
      || !Number.isFinite(Number(row.score)) || Number(row.score) < 0 || Number(row.score) > 100) {
      fail(`Exam marks for ${row.subject_name} contain an invalid raw score.`);
    }
    scores.push({
      studentId: row.student_id,
      subjectId: row.subject_id,
      subjectName: row.subject_name,
      score: Number(row.score)
    });
  }
  return { bookFound: true, unmatchedStudentCount: unmatchedStudents.size, scores };
}

function saveExamRecordSheets(db, input = {}) {
  const className = requiredText(input.className, 'Class', 80);
  const schoolYear = requiredText(input.schoolYear, 'School year', 20);
  const termName = requiredText(input.term, 'Term', 80);
  const status = input.status === 'published' ? 'published' : input.status === 'draft' || !input.status
    ? 'draft' : fail('Exam record status is invalid.');
  const daysInSession = input.daysInSession === '' || input.daysInSession == null ? 0 : Number(input.daysInSession);
  if (!Number.isInteger(daysInSession) || daysInSession < 0 || daysInSession > 366) {
    fail('Days in session must be a whole number between zero and 366.');
  }
  if (!Array.isArray(input.students) || !input.students.length || input.students.length > 500) {
    fail('Select at least one student; an exam entry cannot exceed 500 students.');
  }
  const studentIds = input.students.map((entry) => positiveId(entry.studentId, 'Student'));
  if (new Set(studentIds).size !== studentIds.length) fail('A student is listed more than once.');
  const vacationDate = dateValue(input.vacationDate, 'Vacation date');
  const nextTermBegins = dateValue(input.nextTermBegins, 'Next term date');

  const save = db.transaction(() => {
    const termId = ensureAcademicTerm(db, termName, schoolYear);
    const activeClass = db.prepare("SELECT 1 FROM students WHERE class_name = ? COLLATE NOCASE LIMIT 1").get(className);
    if (!listSchoolClasses(db).some((item) => item.toLowerCase() === className.toLowerCase()) && !activeClass) {
      fail('Select a class configured in the school setup.');
    }
    const editingSheet = input.id ? db.prepare('SELECT * FROM exam_record_sheets WHERE id = ?')
      .get(positiveId(input.id, 'Exam record')) : null;
    if (input.id && !editingSheet) fail('Exam record was not found.');
    if (editingSheet && (input.students.length !== 1
      || Number(input.students[0].studentId) !== editingSheet.student_id)) {
      fail('An existing exam report can only be edited for its original student.');
    }

    for (const entry of input.students) {
      const studentId = positiveId(entry.studentId, 'Student');
      const daysAttended = entry.daysAttended === '' || entry.daysAttended == null ? 0 : Number(entry.daysAttended);
      if (!Number.isInteger(daysAttended) || daysAttended < 0 || daysAttended > daysInSession) {
        fail('Days attended must be a whole number between zero and days in session.');
      }
      const promotedTo = optionalText(entry.promotedTo, 'Promoted to', 80);
      const remarks = optionalText(entry.remarks, 'Remarks', 1000);
      const student = db.prepare('SELECT id, class_name, status FROM students WHERE id = ? AND deleted_at IS NULL')
        .get(studentId);
      if (!student) fail('One or more selected students are no longer available.');
      if (!editingSheet && student.status !== 'Active') fail('Only active students may be added to new exam reports.');
      if (!editingSheet && student.class_name.toLowerCase() !== className.toLowerCase()) {
        fail('Each selected student must belong to the chosen class.');
      }
      const currentSheet = db.prepare(`
        SELECT id FROM exam_record_sheets WHERE student_id = ? AND term_id = ?
      `).get(studentId, termId);
      if (currentSheet && (!editingSheet || currentSheet.id !== editingSheet.id) && !input.overwriteExisting) {
        fail('An exam report already exists for a selected student and term. Confirm overwrite or edit the existing report.');
      }
      if (editingSheet) {
        const conflictingSheet = db.prepare(`
          SELECT id FROM exam_record_sheets WHERE student_id = ? AND term_id = ? AND id != ?
        `).get(studentId, termId, editingSheet.id);
        if (conflictingSheet) fail('This student already has an exam report for the selected term.');
        if (editingSheet.term_id !== termId) {
          db.prepare('DELETE FROM exam_records WHERE student_id = ? AND term_id = ?').run(studentId, termId);
          db.prepare('UPDATE exam_records SET term_id = ? WHERE student_id = ? AND term_id = ?')
            .run(termId, studentId, editingSheet.term_id);
        }
        db.prepare(`
          UPDATE exam_record_sheets SET
            term_id = ?, class_name = ?, status = ?, days_attended = ?, days_in_session = ?,
            promoted_to = ?, vacation_date = ?, next_term_begins = ?, remarks = ?,
            deleted_at = NULL, updated_at = CURRENT_TIMESTAMP
          WHERE id = ?
        `).run(termId, className, status, daysAttended, daysInSession, promotedTo,
          vacationDate, nextTermBegins, remarks, editingSheet.id);
      } else {
        db.prepare(`
          INSERT INTO exam_record_sheets
            (student_id, term_id, class_name, status, days_attended, days_in_session,
             promoted_to, vacation_date, next_term_begins, remarks, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
          ON CONFLICT (student_id, term_id) DO UPDATE SET
            class_name = excluded.class_name, status = excluded.status,
            days_attended = excluded.days_attended, days_in_session = excluded.days_in_session,
            promoted_to = excluded.promoted_to, vacation_date = excluded.vacation_date,
            next_term_begins = excluded.next_term_begins, remarks = excluded.remarks,
            deleted_at = NULL, updated_at = CURRENT_TIMESTAMP
        `).run(studentId, termId, className, status, daysAttended, daysInSession,
          promotedTo, vacationDate, nextTermBegins, remarks);
      }

      if (!Array.isArray(entry.subjects) || !entry.subjects.length || entry.subjects.length > 100) {
        fail('Each exam report must include at least one subject and no more than 100 subjects.');
      }
      const seenSubjectNames = new Set();
      const subjects = entry.subjects.map((item) => {
        const subjectName = requiredText(item.subjectName, 'Subject name', 100);
        const subjectKey = subjectName.toLocaleLowerCase();
        if (seenSubjectNames.has(subjectKey)) fail('An exam subject is listed more than once.');
        seenSubjectNames.add(subjectKey);
        const score = item.score === '' || item.score == null ? null : Number(item.score);
        if (score !== null && (!Number.isFinite(score) || score < 0 || score > 100)) {
          fail(`${subjectName}: raw exam marks must be between 0 and 100.`);
        }
        return { subjectName, score };
      });
      if (!subjects.some((subject) => subject.score !== null)) {
        fail('Enter at least one raw exam mark per student.');
      }

      db.prepare('DELETE FROM exam_records WHERE student_id = ? AND term_id = ?').run(studentId, termId);
      for (const subject of subjects) {
        if (subject.score === null) continue;
        const subjectId = ensureAcademicSubject(db, subject.subjectName, className);
        db.prepare(`
          INSERT INTO exam_records (student_id, term_id, subject_id, score, max_score, updated_at)
          VALUES (?, ?, ?, ?, 100, CURRENT_TIMESTAMP)
        `).run(studentId, termId, subjectId, subject.score);
      }
    }
    return { termId, saved: studentIds.length };
  });
  return save();
}

function setAcademicRecordStatus(db, input = {}) {
  const id = positiveId(input.id, 'Academic record');
  const status = input.status;
  if (!['draft', 'published'].includes(status)) fail('Academic record status is invalid.');
  const result = db.prepare(`
    UPDATE academic_record_sheets SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?
  `).run(status, id);
  if (result.changes === 0) fail('Academic record was not found.');
  return { id, status };
}

function setAcademicRecordDeleted(db, input = {}) {
  const id = positiveId(input.id, 'Academic record');
  const deleted = Boolean(input.deleted);
  const result = db.prepare(`
    UPDATE academic_record_sheets SET deleted_at = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?
  `).run(deleted ? new Date().toISOString() : null, id);
  if (result.changes === 0) fail('Academic record was not found.');
  return { id, deleted };
}

function setExamRecordStatus(db, input = {}) {
  const id = positiveId(input.id, 'Exam record');
  const status = input.status;
  if (!['draft', 'published'].includes(status)) fail('Exam record status is invalid.');
  const result = db.prepare(`
    UPDATE exam_record_sheets SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?
  `).run(status, id);
  if (result.changes === 0) fail('Exam record was not found.');
  return { id, status };
}

function setExamRecordDeleted(db, input = {}) {
  const id = positiveId(input.id, 'Exam record');
  const deleted = Boolean(input.deleted);
  const result = db.prepare(`
    UPDATE exam_record_sheets SET deleted_at = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?
  `).run(deleted ? new Date().toISOString() : null, id);
  if (result.changes === 0) fail('Exam record was not found.');
  return { id, deleted };
}

function saveMockRecords(db, input = {}) {
  const className = requiredText(input.className, 'Class', 80);
  if (!/^(jhs\s*[1-3]|b[7-9]|basic\s*[7-9])$/i.test(className)) {
    fail('Mock results are only available for JHS classes.');
  }
  const academicYear = requiredText(input.academicYear, 'School year', 20);
  const term = requiredText(input.term, 'Term', 80);
  const mockNumber = input.mockNumber === '' || input.mockNumber == null ? null : Number(input.mockNumber);
  const customName = optionalText(input.customName, 'Custom mock name', 80);
  if (mockNumber !== null && (!Number.isInteger(mockNumber) || mockNumber < 1 || mockNumber > 20)) {
    fail('Mock number must be between 1 and 20.');
  }
  if (mockNumber === null && !customName) fail('Choose a mock number or enter a custom mock name.');
  if (!Array.isArray(input.students) || !input.students.length || input.students.length > 500) {
    fail('Select at least one student; a mock cannot exceed 500 students.');
  }
  const mockKey = mockNumber === null ? `custom:${customName.toLocaleLowerCase()}` : `number:${mockNumber}`;
  const published = input.published === true || input.published === 'true' || input.published === 'on' ? 1 : 0;
  const remarks = optionalText(input.remarks, 'Remarks', 1000);
  const studentIds = input.students.map((entry) => positiveId(entry.studentId, 'Student'));
  if (new Set(studentIds).size !== studentIds.length) fail('A student is listed more than once.');

  const save = db.transaction(() => {
    const editingMock = input.id ? db.prepare('SELECT * FROM mock_records WHERE id = ?')
      .get(positiveId(input.id, 'Mock record')) : null;
    if (input.id && !editingMock) fail('Mock record was not found.');
    if (editingMock && input.students.length !== 1) {
      fail('An existing mock result can only be edited for its original student.');
    }
    for (const entry of input.students) {
      const studentId = positiveId(entry.studentId, 'Student');
      if (editingMock && studentId !== editingMock.student_id) {
        fail('An existing mock result can only be edited for its original student.');
      }
      const student = db.prepare('SELECT class_name, status FROM students WHERE id = ? AND deleted_at IS NULL').get(studentId);
      if (!student) {
        fail('One or more selected students are no longer available.');
      }
      if (!editingMock && student.status !== 'Active') {
        fail('Only active students may be added to new mock results.');
      }
      if (!editingMock && student.class_name.toLowerCase() !== className.toLowerCase()) {
        fail('Each selected student must belong to the chosen JHS class.');
      }
      if (!Array.isArray(entry.subjects) || !entry.subjects.length || entry.subjects.length > 100) {
        fail('Each mock result must include at least one subject.');
      }
      const names = new Set();
      const subjects = entry.subjects.map((item) => {
        const subjectName = requiredText(item.subjectName, 'Subject name', 100);
        if (names.has(subjectName.toLocaleLowerCase())) fail('A mock subject is listed more than once.');
        names.add(subjectName.toLocaleLowerCase());
        const score = item.score === '' || item.score == null ? null : Number(item.score);
        if (score !== null && (!Number.isFinite(score) || score < 0 || score > 100)) {
          fail(`${subjectName}: a mock mark must be between 0 and 100.`);
        }
        return { subjectName, score };
      });
      if (!subjects.some((subject) => subject.score !== null)) fail('Enter at least one subject mark per student.');
      const totalScore = subjects.reduce((sum, subject) => sum + (subject.score ?? 0), 0);
      const averageScore = subjects.length ? Math.round((totalScore / subjects.length) * 100) / 100 : 0;
      const studentRemarks = optionalText(entry.remarks, 'Remarks', 1000);
      const conflictingMock = db.prepare(`
        SELECT id FROM mock_records
        WHERE student_id = ? AND class_name = ? AND academic_year = ? AND term = ? AND mock_key = ?
      `).get(studentId, className, academicYear, term, mockKey);
      if (conflictingMock && (!editingMock || conflictingMock.id !== editingMock.id) && !input.overwriteExisting) {
        fail('A mock result already exists for a selected student and mock. Confirm overwrite or edit the existing result.');
      }
      if (editingMock) {
        const conflictingEdit = db.prepare(`
          SELECT id FROM mock_records
          WHERE student_id = ? AND class_name = ? AND academic_year = ? AND term = ? AND mock_key = ? AND id != ?
        `).get(studentId, className, academicYear, term, mockKey, editingMock.id);
        if (conflictingEdit) fail('This student already has a result for the selected mock.');
        db.prepare(`
          UPDATE mock_records SET class_name = ?, academic_year = ?, term = ?, mock_number = ?,
            custom_name = ?, mock_key = ?, subjects_json = ?, total_score = ?, average_score = ?,
            published = ?, remarks = ?, deleted_at = NULL, updated_at = CURRENT_TIMESTAMP
          WHERE id = ?
        `).run(className, academicYear, term, mockNumber, customName, mockKey,
          JSON.stringify(subjects), totalScore, averageScore, published, studentRemarks || remarks, editingMock.id);
      } else {
        db.prepare(`
          INSERT INTO mock_records
            (student_id, class_name, academic_year, term, mock_number, custom_name, mock_key,
             subjects_json, total_score, average_score, published, remarks, deleted_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, CURRENT_TIMESTAMP)
          ON CONFLICT (student_id, class_name, academic_year, term, mock_key) DO UPDATE SET
            mock_number = excluded.mock_number, custom_name = excluded.custom_name,
            subjects_json = excluded.subjects_json, total_score = excluded.total_score,
            average_score = excluded.average_score, published = excluded.published,
            remarks = excluded.remarks, deleted_at = NULL, updated_at = CURRENT_TIMESTAMP
        `).run(studentId, className, academicYear, term, mockNumber, customName, mockKey,
          JSON.stringify(subjects), totalScore, averageScore, published, studentRemarks || remarks);
      }
    }
    return { saved: studentIds.length, mockKey };
  });
  return save();
}

function setMockRecordStatus(db, input = {}) {
  const id = positiveId(input.id, 'Mock record');
  const published = input.published === true || input.published === 'true';
  const result = db.prepare(`
    UPDATE mock_records SET published = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?
  `).run(Number(published), id);
  if (result.changes === 0) fail('Mock record was not found.');
  return { id, published };
}

function setMockRecordDeleted(db, input = {}) {
  const id = positiveId(input.id, 'Mock record');
  const deleted = Boolean(input.deleted);
  const result = db.prepare(`
    UPDATE mock_records SET deleted_at = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?
  `).run(deleted ? new Date().toISOString() : null, id);
  if (result.changes === 0) fail('Mock record was not found.');
  return { id, deleted };
}

function getTutorPortal(db, actor) {
  const schoolClasses = listSchoolClasses(db);
  const availableClasses = schoolClasses.filter((name) => canUseTutorClass(actor, name));
  const canUseSubjectSomewhere = (subject) => actor.role === 'super_admin'
    || schoolClasses.some((className) => canUseTutorClass(actor, className)
      && canUseTutorSubject(actor, className, subject.code)
      && (!subject.class_level || subject.class_level.toLocaleLowerCase() === className.toLocaleLowerCase()));
  const bookRows = db.prepare(`
    SELECT b.*, COUNT(DISTINCT s.id) AS student_count
    FROM tutor_books b
    LEFT JOIN students s ON s.class_name = b.class_name AND s.status = 'Active' AND s.deleted_at IS NULL
    GROUP BY b.id
    ORDER BY b.created_at DESC, b.id DESC
  `).all().filter((book) => canUseTutorClass(actor, book.class_name));
  const scoreCounts = db.prepare(`
    SELECT r.book_id, sub.code AS subject_code, COUNT(*) AS score_count
    FROM tutor_scores r
    JOIN subjects sub ON sub.id = r.subject_id
    GROUP BY r.book_id, sub.code
  `).all();
  const books = bookRows.map((book) => ({
    ...book,
    score_count: scoreCounts
      .filter((row) => row.book_id === book.id && canUseTutorSubject(actor, book.class_name, row.subject_code))
      .reduce((count, row) => count + row.score_count, 0)
  }));
  const teacherCount = actor.role === 'super_admin'
    ? db.prepare("SELECT role, account_type, permissions FROM users WHERE active = 1").all()
      .filter((user) => user.account_type === 'teacher'
        || (user.role === 'staff' && JSON.parse(user.permissions || '[]').includes('tutors'))).length
    : null;
  return {
    classes: availableClasses,
    students: db.prepare("SELECT * FROM students WHERE status = 'Active' AND deleted_at IS NULL ORDER BY class_name, last_name, first_name").all()
      .filter((student) => canUseTutorClass(actor, student.class_name)),
    subjects: db.prepare('SELECT * FROM subjects ORDER BY name COLLATE NOCASE').all().filter(canUseSubjectSomewhere),
    teacherCount,
    books
  };
}

function validateAssignments(db, input = {}, actor) {
  const validClasses = listSchoolClasses(db);
  const validSubjects = db.prepare('SELECT code, class_level FROM subjects').all();
  const classSubjects = (className, codes) => {
    if (!Array.isArray(codes)) fail('Assigned subjects must be a list for each class.');
    const uniqueCodes = [...new Set(codes)];
    if (uniqueCodes.some((code) => typeof code !== 'string'
      || !validSubjects.some((subject) => subject.code === code
        && (!subject.class_level || subject.class_level.toLocaleLowerCase() === className.toLocaleLowerCase())))) {
      fail(`One or more assigned subjects are invalid for ${className}.`);
    }
    return uniqueCodes;
  };
  let teachingAssignments;
  if (input.teachingAssignments !== undefined) {
    if (!input.teachingAssignments || typeof input.teachingAssignments !== 'object'
      || Array.isArray(input.teachingAssignments)) {
      fail('Class and subject assignments must be grouped by class.');
    }
    teachingAssignments = Object.fromEntries(Object.entries(input.teachingAssignments).map(([className, codes]) => {
      if (typeof className !== 'string' || !validClasses.includes(className)) {
        fail('One or more assigned classes are invalid.');
      }
      return [className, classSubjects(className, codes)];
    }));
  } else {
    const classes = input.classes === undefined ? [] : input.classes;
    const subjects = input.subjects === undefined ? [] : input.subjects;
    if (!Array.isArray(classes) || !Array.isArray(subjects)) {
      fail('Class and subject assignments must be lists.');
    }
    if (subjects.some((code) => typeof code !== 'string'
      || !validSubjects.some((subject) => subject.code === code))) {
      fail('One or more assigned subjects are invalid.');
    }
    const uniqueClasses = [...new Set(classes)];
    if (uniqueClasses.some((name) => typeof name !== 'string' || !validClasses.includes(name))) {
      fail('One or more assigned classes are invalid.');
    }
    teachingAssignments = Object.fromEntries(uniqueClasses.map((className) => [
      className,
      classSubjects(className, subjects.filter((code) => validSubjects.some((subject) =>
        subject.code === code
        && (!subject.class_level || subject.class_level.toLocaleLowerCase() === className.toLocaleLowerCase()))))
    ]));
  }

  if (actor?.role !== 'super_admin') {
    for (const [className, codes] of Object.entries(teachingAssignments)) {
      if (!canUseTutorClass(actor, className)
        || codes.some((code) => !canUseTutorSubject(actor, className, code))) {
        fail('You cannot assign tutor access beyond your own class and subject assignments.');
      }
    }
  }
  const classes = Object.keys(teachingAssignments);
  const subjects = [...new Set(Object.values(teachingAssignments).flat())];
  return { classes, subjects, teachingAssignments };
}

function createTutorBook(db, actor, input = {}) {
  const bookType = input.bookType;
  if (!['assessment', 'exam', 'mock'].includes(bookType)) fail('Book type is invalid.');
  if (actor.role !== 'super_admin') fail('Only the Super Admin can create tutor books.');
  const schoolYear = requiredText(input.schoolYear, 'Academic year', 20);
  const term = requiredText(input.term, 'Term', 50);
  const mockNumber = bookType === 'mock' ? requiredText(input.mockNumber, 'Mock number', 40) : '';
  const className = requiredText(input.className, 'Class', 80);
  if (!listSchoolClasses(db).includes(className)) fail('Choose a class used by this school.');
  const id = Number(db.prepare(`
    INSERT INTO tutor_books (book_type, school_year, term, mock_number, class_name, created_by)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(bookType, schoolYear, term, mockNumber, className, actor.id).lastInsertRowid);
  return db.prepare('SELECT * FROM tutor_books WHERE id = ?').get(id);
}

function setTutorBookStatus(db, actor, input = {}) {
  const id = positiveId(input.id, 'Book');
  if (!['Open', 'Closed', 'Archived'].includes(input.status)) fail('Book status is invalid.');
  if (actor.role !== 'super_admin') fail('Only the Super Admin can change tutor book status.');
  const book = db.prepare('SELECT class_name FROM tutor_books WHERE id = ?').get(id);
  if (!book) fail('Book was not found.');
  const result = db.prepare(`
    UPDATE tutor_books SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?
  `).run(input.status, id);
  if (!result.changes) fail('Book was not found.');
  return db.prepare('SELECT * FROM tutor_books WHERE id = ?').get(id);
}

function getTutorBook(db, idValue, actor) {
  const id = positiveId(idValue, 'Book');
  const book = db.prepare('SELECT * FROM tutor_books WHERE id = ?').get(id);
  if (!book) fail('Book was not found.');
  if (!canUseTutorClass(actor, book.class_name)) {
    fail('You are not assigned to this class.');
  }
  const students = db.prepare(`
    SELECT id, student_no, first_name, last_name, other_names, class_name
    FROM students WHERE class_name = ? AND status = 'Active' AND deleted_at IS NULL
    ORDER BY last_name COLLATE NOCASE, first_name COLLATE NOCASE
  `).all(book.class_name);
  const scores = db.prepare(`
    SELECT r.*, s.student_no, s.first_name, s.last_name, sub.name AS subject_name, sub.code AS subject_code
    FROM tutor_scores r
    JOIN students s ON s.id = r.student_id
    JOIN subjects sub ON sub.id = r.subject_id
    WHERE r.book_id = ?
    ORDER BY s.last_name COLLATE NOCASE, s.first_name COLLATE NOCASE, sub.name COLLATE NOCASE, r.component
  `).all(id);
  const subjects = db.prepare('SELECT * FROM subjects ORDER BY name COLLATE NOCASE').all()
    .filter((subject) => (!subject.class_level
      || subject.class_level.toLocaleLowerCase() === book.class_name.toLocaleLowerCase())
      && canUseTutorSubject(actor, book.class_name, subject.code));
  const subjectCodes = new Set(subjects.map((subject) => subject.code));
  return { book, students, subjects, scores: scores.filter((score) => subjectCodes.has(score.subject_code)) };
}

function saveTutorScore(db, actor, input = {}) {
  const bookId = positiveId(input.bookId, 'Book');
  const studentId = positiveId(input.studentId, 'Student');
  const subjectId = positiveId(input.subjectId, 'Subject');
  const book = db.prepare('SELECT * FROM tutor_books WHERE id = ?').get(bookId);
  if (!book || !canEditTutorBook(actor, book)) fail('This tutor book cannot be updated.');
  if (!canUseTutorClass(actor, book.class_name)) {
    fail('You are not assigned to this class.');
  }
  const student = db.prepare(`
    SELECT id FROM students WHERE id = ? AND class_name = ? AND status = 'Active' AND deleted_at IS NULL
  `).get(studentId, book.class_name);
  if (!student) fail('Choose an active student from this book’s class.');
  const subject = db.prepare('SELECT id, code, class_level FROM subjects WHERE id = ?').get(subjectId);
  if (!subject) fail('Subject was not found.');
  if (subject.class_level && subject.class_level.toLocaleLowerCase() !== book.class_name.toLocaleLowerCase()) {
    fail('Choose a subject assigned to this class.');
  }
  if (!canUseTutorSubject(actor, book.class_name, subject.code)) {
    fail('You are not assigned to this subject.');
  }
  const components = book.book_type === 'assessment'
    ? { 'CAT 1': 30, 'CAT 2': 30, 'Group work': 20, 'Project work': 20 }
    : { [book.book_type === 'exam' ? 'Examination' : 'Mock']: 100 };
  const component = requiredText(input.component, 'Assessment component', 40);
  if (!Object.hasOwn(components, component)) fail('Assessment component is not valid for this book.');
  const score = Number(input.score);
  const maxScore = Number(input.maxScore);
  if (maxScore !== components[component]
    || !Number.isFinite(score) || score < 0 || score > maxScore) {
    fail('Score must be between zero and the maximum score.');
  }
  const id = Number(db.prepare(`
    INSERT INTO tutor_scores (book_id, student_id, subject_id, component, score, max_score)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT (book_id, student_id, subject_id, component) DO UPDATE SET
      score = excluded.score, max_score = excluded.max_score, updated_at = CURRENT_TIMESTAMP
    RETURNING id
  `).get(bookId, studentId, subjectId, component, score, maxScore).id);
  return db.prepare('SELECT * FROM tutor_scores WHERE id = ?').get(id);
}

function saveTutorScores(db, actor, input = {}) {
  if (!Array.isArray(input.scores) || input.scores.length === 0 || input.scores.length > 5000
    || input.scores.some((score) => !score || typeof score !== 'object' || Array.isArray(score))) {
    fail('Enter between 1 and 5000 marks per save.');
  }
  const keys = new Set();
  const save = db.transaction(() => {
    let saved = 0;
    let cleared = 0;
    for (const score of input.scores) {
      const key = `${score.studentId}:${score.subjectId}:${score.component}`;
      if (keys.has(key)) fail('A student mark was included more than once.');
      keys.add(key);
      if (score.score !== null && score.score !== '') {
        saveTutorScore(db, actor, { ...score, bookId: input.bookId });
        saved += 1;
        continue;
      }

      const bookId = positiveId(input.bookId, 'Book');
      const studentId = positiveId(score.studentId, 'Student');
      const subjectId = positiveId(score.subjectId, 'Subject');
      const book = db.prepare('SELECT * FROM tutor_books WHERE id = ?').get(bookId);
      if (!book || !canEditTutorBook(actor, book)) fail('This tutor book cannot be updated.');
      if (!canUseTutorClass(actor, book.class_name)) {
        fail('You are not assigned to this class.');
      }
      const student = db.prepare(`
        SELECT id FROM students WHERE id = ? AND class_name = ? AND status = 'Active' AND deleted_at IS NULL
      `).get(studentId, book.class_name);
      if (!student) fail('Choose an active student from this book’s class.');
      const subject = db.prepare('SELECT code, class_level FROM subjects WHERE id = ?').get(subjectId);
      if (!subject) fail('Subject was not found.');
      if (subject.class_level && subject.class_level.toLocaleLowerCase() !== book.class_name.toLocaleLowerCase()) {
        fail('Choose a subject assigned to this class.');
      }
      if (!canUseTutorSubject(actor, book.class_name, subject.code)) {
        fail('You are not assigned to this subject.');
      }
      const components = book.book_type === 'assessment'
        ? ['CAT 1', 'CAT 2', 'Group work', 'Project work']
        : [book.book_type === 'exam' ? 'Examination' : 'Mock'];
      const component = requiredText(score.component, 'Assessment component', 40);
      if (!components.includes(component)) fail('Assessment component is not valid for this book.');
      cleared += db.prepare('DELETE FROM tutor_scores WHERE book_id = ? AND student_id = ? AND subject_id = ? AND component = ?')
        .run(bookId, studentId, subjectId, component).changes;
    }
    return { saved, cleared };
  });
  return save();
}

function getFinance(db) {
  const invoices = db.prepare(`
    SELECT i.id, i.student_id, i.term_id, i.description, i.amount_cents, i.created_at,
      s.student_no, s.first_name, s.last_name, t.name AS term_name, t.school_year,
      COALESCE(SUM(p.amount_cents), 0) AS paid_cents
    FROM fee_invoices i
    JOIN students s ON s.id = i.student_id
    LEFT JOIN academic_terms t ON t.id = i.term_id
    LEFT JOIN payments p ON p.invoice_id = i.id
    GROUP BY i.id
    ORDER BY i.created_at DESC, i.id DESC
  `).all().map((invoice) => ({
    ...invoice,
    amount: invoice.amount_cents / 100,
    paid: invoice.paid_cents / 100,
    balance: (invoice.amount_cents - invoice.paid_cents) / 100
  }));
  const payments = db.prepare(`
    SELECT p.*, i.description, s.student_no, s.first_name, s.last_name
    FROM payments p
    JOIN fee_invoices i ON i.id = p.invoice_id
    JOIN students s ON s.id = i.student_id
    ORDER BY p.paid_at DESC, p.id DESC
  `).all().map((payment) => ({ ...payment, amount: payment.amount_cents / 100 }));
  return {
    students: listStudents(db).filter((student) => student.status === 'Active' && !student.deleted_at),
    terms: db.prepare('SELECT * FROM academic_terms ORDER BY school_year DESC, id DESC').all(),
    invoices,
    payments,
    schoolProfile: getFinanceSchoolProfile(db),
    totals: {
      invoiced: invoices.reduce((sum, invoice) => sum + invoice.amount, 0),
      paid: invoices.reduce((sum, invoice) => sum + invoice.paid, 0),
      outstanding: invoices.reduce((sum, invoice) => sum + invoice.balance, 0)
    }
  };
}

function getFinanceSchoolProfile(db) {
  const profile = getSchoolProfile(db);
  return {
    schoolName: profile.schoolName,
    motto: profile.motto,
    schoolCode: profile.schoolCode,
    physicalAddress: profile.physicalAddress,
    digitalAddress: profile.digitalAddress,
    townCity: profile.townCity,
    region: profile.region,
    primaryPhone: profile.primaryPhone,
    secondaryPhone: profile.secondaryPhone,
    whatsappNumber: profile.whatsappNumber,
    officialEmail: profile.officialEmail,
    website: profile.website,
    headmasterName: profile.headmasterName,
    useHeadmasterSignature: profile.useHeadmasterSignature,
    headmasterSignature: profile.useHeadmasterSignature ? profile.headmasterSignature : null,
    bursarName: profile.bursarName,
    officialStamp: profile.officialStamp,
    bankAccountName: profile.bankAccountName,
    bankName: profile.bankName,
    bankBranch: profile.bankBranch,
    bankAccountNumber: profile.bankAccountNumber,
    momoNumber: profile.momoNumber,
    merchantId: profile.merchantId
  };
}

function moneyToCents(value, label) {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount <= 0 || amount > 100000000) fail(`${label} must be a positive amount.`);
  const cents = Math.round(amount * 100);
  if (cents < 1) fail(`${label} must be at least GHS 0.01.`);
  return cents;
}

function createInvoice(db, input = {}) {
  const studentId = positiveId(input.studentId, 'Student');
  if (!db.prepare('SELECT id FROM students WHERE id = ? AND status = ?').get(studentId, 'Active')) {
    fail('Active student was not found.');
  }
  const termId = input.termId ? positiveId(input.termId, 'Term') : null;
  const description = requiredText(input.description, 'Fee description', 160);
  const amountCents = moneyToCents(input.amount, 'Invoice amount');
  const id = Number(db.prepare(`
    INSERT INTO fee_invoices (student_id, term_id, description, amount_cents)
    VALUES (?, ?, ?, ?)
  `).run(studentId, termId, description, amountCents).lastInsertRowid);
  return db.prepare('SELECT * FROM fee_invoices WHERE id = ?').get(id);
}

function recordPayment(db, input = {}) {
  const invoiceId = positiveId(input.invoiceId, 'Invoice');
  const amountCents = moneyToCents(input.amount, 'Payment amount');
  const method = requiredText(input.method || 'Cash', 'Payment method', 40);
  const reference = optionalText(input.reference, 'Payment reference', 100);
  const paidAt = optionalText(input.paidAt, 'Payment date', 10);
  if (paidAt && !/^\d{4}-\d{2}-\d{2}$/.test(paidAt)) fail('Payment date is invalid.');
  const record = db.transaction(() => {
    const invoice = db.prepare('SELECT amount_cents FROM fee_invoices WHERE id = ?').get(invoiceId);
    if (!invoice) fail('Invoice was not found.');
    const paidCents = db.prepare('SELECT COALESCE(SUM(amount_cents), 0) AS cents FROM payments WHERE invoice_id = ?')
      .get(invoiceId).cents;
    if (amountCents > invoice.amount_cents - paidCents) fail('Payment cannot be more than the remaining balance.');
    const id = Number(db.prepare(`
      INSERT INTO payments (invoice_id, amount_cents, method, reference, paid_at)
      VALUES (?, ?, ?, ?, COALESCE(?, CURRENT_TIMESTAMP))
    `).run(invoiceId, amountCents, method, reference, paidAt || null).lastInsertRowid);
    const receiptNo = `9AS-${new Date().getFullYear()}-${String(id).padStart(6, '0')}`;
    db.prepare('UPDATE payments SET receipt_no = ? WHERE id = ?').run(receiptNo, id);
    return db.prepare('SELECT * FROM payments WHERE id = ?').get(id);
  });
  return record();
}

function listUsers(db) {
  return db.prepare('SELECT * FROM users ORDER BY created_at, id').all().map((row) => publicUser(parseUser(row)));
}

function getAdministratorData(db) {
  return {
    users: listUsers(db),
    classes: listSchoolClasses(db),
    subjects: db.prepare('SELECT id, name, code, class_level FROM subjects ORDER BY name COLLATE NOCASE').all(),
    schoolProfile: getSchoolProfile(db)
  };
}

function permissionList(input, actor) {
  if (!Array.isArray(input)) fail('Choose valid portal permissions.');
  const selected = [...new Set(input)];
  if (selected.some((portal) => !PORTALS.includes(portal))) fail('One or more portal permissions are invalid.');
  if (actor.role !== 'super_admin' && selected.some((portal) => !actor.permissions.includes(portal))) {
    fail('You cannot assign permissions you do not have.');
  }
  return selected;
}

function createUser(db, actor, input = {}) {
  const accountType = input.accountType ?? (input.role === 'administrator'
    ? 'department_admin' : input.role || 'staff');
  if (!['super_admin', 'department_admin', 'staff', 'teacher'].includes(accountType)) {
    fail('Account type is invalid.');
  }
  if (actor.role !== 'super_admin' && ['super_admin', 'department_admin'].includes(accountType)) {
    fail('Only the super administrator can create this account type.');
  }
  const name = personName(input.name, 'Name');
  const email = emailValue(input.email);
  const password = passwordValue(input.password);
  const role = accountType === 'super_admin' ? 'super_admin'
    : accountType === 'department_admin' ? 'administrator' : 'staff';
  const permissions = accountType === 'super_admin'
    ? [...PORTALS] : permissionList(input.permissions, actor);
  if (accountType === 'teacher' && !permissions.includes('tutors')) {
    if (actor.role !== 'super_admin' && !actor.permissions.includes('tutors')) {
      fail('You cannot assign permissions you do not have.');
    }
    permissions.push('tutors');
  }
  const assignmentInput = input.teachingAssignments === undefined
    ? { classes: input.assignedClasses, subjects: input.assignedSubjects }
    : { teachingAssignments: input.teachingAssignments };
  const assignments = validateAssignments(db, accountType === 'super_admin'
    ? { teachingAssignments: allTeachingAssignments(db) } : assignmentInput, actor);
  if (role !== 'super_admin' && permissions.includes('tutors')
    && (!assignments.classes.length || !assignments.subjects.length)) {
    fail('Tutor access requires at least one assigned class and subject.');
  }
  const department = ['staff', 'department_admin'].includes(accountType)
    ? optionalText(input.department, 'Department', 80)
    : '';
  if (input.accountType !== undefined && ['staff', 'department_admin'].includes(accountType)) {
    if (!department) fail('Choose a department for this account.');
    if (!['admission', 'academic', 'finance'].includes(department)) fail('Department is invalid.');
  }
  const credentials = hashPassword(password);
  const id = Number(db.prepare(`
    INSERT INTO users (
      name, email, password_hash, password_salt, role, account_type, permissions, department,
      assigned_classes, assigned_subjects, teaching_assignments
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    name,
    email,
    credentials.hash,
    credentials.salt,
    role,
    accountType,
    JSON.stringify(permissions),
    department,
    JSON.stringify(assignments.classes),
    JSON.stringify(assignments.subjects),
    JSON.stringify(assignments.teachingAssignments)
  ).lastInsertRowid);
  return publicUser(getUserById(db, id));
}

function updateUser(db, actor, input = {}) {
  const id = positiveId(input.id, 'User');
  const target = getUserById(db, id);
  if (!target) fail('User was not found.');
  if (id === actor.id) fail('You cannot change your own account access.');
  if (target.role === 'super_admin') fail('Super administrator accounts cannot be changed here.');
  if (actor.role !== 'super_admin' && target.role === 'administrator') {
    fail('Only the super administrator can change administrator accounts.');
  }
  if (input.active !== undefined && typeof input.active !== 'boolean') {
    fail('Account status is invalid.');
  }
  const permissions = input.permissions === undefined
    ? target.permissions
    : permissionList(input.permissions, actor);
  const assignments = input.teachingAssignments === undefined
    && input.assignedClasses === undefined && input.assignedSubjects === undefined
    ? {
      classes: target.assignedClasses,
      subjects: target.assignedSubjects,
      teachingAssignments: target.teachingAssignments
    }
    : validateAssignments(db, input.teachingAssignments === undefined
      ? {
        classes: input.assignedClasses ?? target.assignedClasses,
        subjects: input.assignedSubjects ?? target.assignedSubjects
      }
      : { teachingAssignments: input.teachingAssignments }, actor);
  if (target.role !== 'super_admin' && permissions.includes('tutors')
    && (!assignments.classes.length || !assignments.subjects.length)) {
    fail('Tutor access requires at least one assigned class and subject.');
  }
  const active = input.active === undefined ? Number(target.active) : Number(input.active !== false);
  const department = input.department === undefined
    ? target.department
    : optionalText(input.department, 'Department', 80);
  db.prepare(`
    UPDATE users SET permissions = ?, active = ?, assigned_classes = ?, assigned_subjects = ?,
      teaching_assignments = ?, department = ?
    WHERE id = ?
  `).run(
    JSON.stringify(permissions),
    active,
    JSON.stringify(assignments.classes),
    JSON.stringify(assignments.subjects),
    JSON.stringify(assignments.teachingAssignments),
    department,
    id
  );
  return publicUser(getUserById(db, id));
}

function updateSchoolName(db, input = {}) {
  const schoolName = requiredText(input.schoolName, 'School name', 160);
  db.transaction(() => {
    db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('school_name', ?)").run(schoolName);
    db.prepare('UPDATE school_profile SET school_name = ?, updated_at = CURRENT_TIMESTAMP WHERE id = 1')
      .run(schoolName);
  })();
  return { schoolName };
}

module.exports = {
  AppError,
  PORTALS,
  authenticate,
  changeOwnPassword,
  createInitialAdmin,
  createInvoice,
  createUser,
  getAcademics,
  importTutorExamScores,
  importTutorScoresForAcademicRecord,
  getAdministratorData,
  getBootstrapStatus,
  getDashboard,
  saveExamRecordSheets,
  setExamRecordStatus,
  setExamRecordDeleted,
  saveAcademicRecordSheets,
  setAcademicRecordStatus,
  setAcademicRecordDeleted,
  saveMockRecords,
  setMockRecordStatus,
  setMockRecordDeleted,
  getAdmissionReport,
  getFinance,
  getSchoolBranding,
  getSchoolProfile,
  getSchoolSetupData,
  getStudentQueryExportData,
  getStudentQueryResults,
  getStudentStatistics,
  getTutorBook,
  getTutorPortal,
  getUserById,
  listAdmissionsAudit,
  listSystemAudit,
  listActiveStudents,
  listArchivedStudents,
  listStudents,
  listStudentSavedQueries,
  countArchivedStudents,
  listUsers,
  publicUser,
  recordPayment,
  saveAcademicRecord,
  saveSchoolProfile,
  importStudents,
  recordAdmissionAudit,
  recordSystemAudit,
  saveSchoolClass,
  saveStudent,
  saveStudentQuery,
  saveSubject,
  saveTerm,
  saveTutorScore,
  saveTutorScores,
  setSchoolLogos,
  setStudentDeleted,
  setStudentStatus,
  deleteStudentQuery,
  setTutorBookStatus,
  createTutorBook,
  updateSchoolName,
  updateUser
};
