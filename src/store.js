const crypto = require('node:crypto');

const PORTALS = ['admissions', 'students', 'academics', 'finance', 'tutors', 'administrator'];
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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
  return {
    ...row,
    active: Boolean(row.active),
    permissions: JSON.parse(row.permissions),
    assignedClasses: JSON.parse(row.assigned_classes || '[]'),
    assignedSubjects: JSON.parse(row.assigned_subjects || '[]')
  };
}

function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    permissions: user.permissions,
    department: user.department,
    assignedClasses: user.assignedClasses,
    assignedSubjects: user.assignedSubjects,
    active: user.active
  };
}

function getUserById(db, id) {
  return parseUser(db.prepare('SELECT * FROM users WHERE id = ?').get(id));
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
    const result = db.prepare(`
      INSERT INTO users (name, email, password_hash, password_salt, role, permissions)
      VALUES (?, ?, ?, ?, 'super_admin', ?)
    `).run(name, email, credentials.hash, credentials.salt, JSON.stringify(PORTALS));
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
    metrics.pendingAdmissions = db.prepare("SELECT COUNT(*) AS count FROM admissions WHERE status = 'Pending'").get().count;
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

function listAdmissions(db) {
  return db.prepare('SELECT * FROM admissions ORDER BY created_at DESC, id DESC').all()
    .map((row) => ({ ...row, photo: imageDataUrl(row) }));
}

function admissionValues(input) {
  return {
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
    motherName: personName(input.motherName, "Mother's name", true),
    motherPhone: phoneValue(input.motherPhone, "Mother's phone"),
    motherResidence: optionalText(input.motherResidence, "Mother's residence", 500),
    fatherName: personName(input.fatherName, "Father's name", true),
    fatherPhone: phoneValue(input.fatherPhone, "Father's phone"),
    fatherResidence: optionalText(input.fatherResidence, "Father's residence", 500),
    parentEmail: optionalEmail(input.parentEmail, 'parent email'),
    address: optionalText(input.address, 'Address', 500),
    photo: validateImage(input.photo, 'Applicant photo'),
    photoCleared: Number(input.photoCleared === true || input.photoCleared === 'true')
  };
}

function saveAdmission(db, input = {}) {
  const values = admissionValues(input);
  if (input.id) {
    const id = positiveId(input.id, 'Application');
    const existing = db.prepare('SELECT status FROM admissions WHERE id = ?').get(id);
    if (!existing) fail('Admission application was not found.');
    if (existing.status === 'Accepted') fail('Edit this learner from the student register.');
    db.prepare(`
      UPDATE admissions SET first_name = @firstName, last_name = @lastName, other_names = @otherNames,
        gender = @gender, date_of_birth = @dateOfBirth, class_name = @className,
        guardian_name = @guardianName, guardian_phone = @guardianPhone, address = @address,
        school_year = @schoolYear, admission_date = @admissionDate,
        mother_name = @motherName, mother_phone = @motherPhone, mother_residence = @motherResidence,
        father_name = @fatherName, father_phone = @fatherPhone, father_residence = @fatherResidence,
        parent_email = @parentEmail,
        photo_mime_type = CASE WHEN @photoCleared THEN '' WHEN @photoData IS NOT NULL THEN @photoMimeType ELSE photo_mime_type END,
        photo_data = CASE WHEN @photoCleared THEN NULL WHEN @photoData IS NOT NULL THEN @photoData ELSE photo_data END,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = @id
    `).run({
      ...values,
      photoMimeType: values.photo?.mimeType || '',
      photoData: values.photo?.data || null,
      id
    });
    return db.prepare('SELECT * FROM admissions WHERE id = ?').get(id);
  }
  const save = db.transaction(() => {
    const result = db.prepare(`
      INSERT INTO admissions (
        application_no, first_name, last_name, other_names, gender, date_of_birth,
        class_name, guardian_name, guardian_phone, address, school_year, admission_date,
        mother_name, mother_phone, mother_residence, father_name, father_phone, father_residence,
        parent_email, photo_mime_type, photo_data
      ) VALUES ('PENDING', @firstName, @lastName, @otherNames, @gender, @dateOfBirth,
        @className, @guardianName, @guardianPhone, @address, @schoolYear, @admissionDate,
        @motherName, @motherPhone, @motherResidence, @fatherName, @fatherPhone, @fatherResidence,
        @parentEmail, @photoMimeType, @photoData)
    `).run({
      ...values,
      photoMimeType: values.photo?.mimeType || '',
      photoData: values.photo?.data || null
    });
    const id = Number(result.lastInsertRowid);
    const applicationNo = `ADM-${new Date().getFullYear()}-${String(id).padStart(5, '0')}`;
    db.prepare('UPDATE admissions SET application_no = ? WHERE id = ?').run(applicationNo, id);
    return id;
  });
  return db.prepare('SELECT * FROM admissions WHERE id = ?').get(save());
}

function setAdmissionStatus(db, input = {}) {
  const id = positiveId(input.id, 'Application');
  const status = input.status;
  if (!['Pending', 'Accepted', 'Rejected'].includes(status)) fail('Admission status is invalid.');
  const save = db.transaction(() => {
    const admission = db.prepare('SELECT * FROM admissions WHERE id = ?').get(id);
    if (!admission) fail('Admission application was not found.');
    db.prepare("UPDATE admissions SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?").run(status, id);
    let studentId = db.prepare('SELECT id FROM students WHERE admission_id = ?').get(id)?.id;
    if (status === 'Accepted' && !studentId) {
      const result = db.prepare(`
        INSERT INTO students (
          admission_id, student_no, first_name, last_name, other_names, gender, date_of_birth,
          class_name, guardian_name, guardian_phone, address, school_year, admission_date,
          mother_name, mother_phone, mother_residence, father_name, father_phone, father_residence,
          parent_email, photo_mime_type, photo_data
        ) VALUES (?, 'PENDING', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        admission.first_name,
        admission.last_name,
        admission.other_names,
        admission.gender,
        admission.date_of_birth,
        admission.class_name,
        admission.guardian_name,
        admission.guardian_phone,
        admission.address,
        admission.school_year,
        admission.admission_date,
        admission.mother_name,
        admission.mother_phone,
        admission.mother_residence,
        admission.father_name,
        admission.father_phone,
        admission.father_residence,
        admission.parent_email,
        admission.photo_mime_type,
        admission.photo_data
      );
      studentId = Number(result.lastInsertRowid);
      db.prepare('UPDATE students SET student_no = ? WHERE id = ?')
        .run(`9AS-${new Date().getFullYear()}-${String(studentId).padStart(5, '0')}`, studentId);
    }
    return { admission: db.prepare('SELECT * FROM admissions WHERE id = ?').get(id), studentId: studentId || null };
  });
  return save();
}

function listStudents(db) {
  return db.prepare('SELECT * FROM students ORDER BY deleted_at IS NOT NULL, last_name COLLATE NOCASE, first_name COLLATE NOCASE').all()
    .map((row) => ({ ...row, photo: imageDataUrl(row) }));
}

function listActiveStudents(db) {
  return db.prepare(`
    SELECT * FROM students WHERE deleted_at IS NULL
    ORDER BY last_name COLLATE NOCASE, first_name COLLATE NOCASE
  `).all().map((row) => ({ ...row, photo: imageDataUrl(row) }));
}

function listArchivedStudents(db) {
  return db.prepare(`
    SELECT * FROM students WHERE deleted_at IS NOT NULL
    ORDER BY deleted_at DESC, last_name COLLATE NOCASE, first_name COLLATE NOCASE
  `).all().map((row) => ({ ...row, photo: imageDataUrl(row) }));
}

function countArchivedStudents(db) {
  return db.prepare('SELECT COUNT(*) AS count FROM students WHERE deleted_at IS NOT NULL').get().count;
}

function studentValues(input) {
  const photo = input.photo ? validateImage(input.photo, 'Student photo') : null;
  const status = input.status === undefined ? null : input.status;
  if (status !== null && !['Active', 'Inactive'].includes(status)) fail('Student status is invalid.');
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
        status = COALESCE(@status, status),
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
    return db.prepare('SELECT * FROM students WHERE id = ?').get(id);
  }

  const create = db.transaction(() => {
    const result = db.prepare(`
      INSERT INTO students (
        student_no, first_name, last_name, other_names, gender, date_of_birth,
        class_name, school_year, admission_date, guardian_name, guardian_phone,
        mother_name, mother_phone, mother_residence, father_name, father_phone, father_residence,
        parent_email, address, photo_mime_type, photo_data
      ) VALUES ('PENDING', @firstName, @lastName, @otherNames, @gender, @dateOfBirth,
        @className, @schoolYear, @admissionDate, @guardianName, @guardianPhone,
        @motherName, @motherPhone, @motherResidence, @fatherName, @fatherPhone, @fatherResidence,
        @parentEmail, @address, @photoMimeType, @photoData)
    `).run({
      ...values,
      photoMimeType: values.photo?.mimeType || '',
      photoData: values.photo?.data || null
    });
    const id = Number(result.lastInsertRowid);
    const studentNo = values.studentNo || `9AS-${new Date().getFullYear()}-${String(id).padStart(5, '0')}`;
    db.prepare('UPDATE students SET student_no = ? WHERE id = ?').run(studentNo, id);
    return id;
  });
  return db.prepare('SELECT * FROM students WHERE id = ?').get(create());
}

function setStudentStatus(db, input = {}) {
  const id = positiveId(input.id, 'Student');
  if (!['Active', 'Inactive'].includes(input.status)) fail('Student status is invalid.');
  const result = db.prepare('UPDATE students SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
    .run(input.status, id);
  if (result.changes === 0) fail('Student was not found.');
  return db.prepare('SELECT * FROM students WHERE id = ?').get(id);
}

function setStudentDeleted(db, input = {}) {
  const id = positiveId(input.id, 'Student');
  if (typeof input.deleted !== 'boolean') fail('Student archive status is invalid.');
  const result = db.prepare(`
    UPDATE students SET deleted_at = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?
  `).run(input.deleted ? new Date().toISOString() : null, id);
  if (result.changes === 0) fail('Student was not found.');
  return db.prepare('SELECT * FROM students WHERE id = ?').get(id);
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
  return {
    students: listStudents(db).filter((student) => student.status === 'Active'),
    terms: db.prepare('SELECT * FROM academic_terms ORDER BY school_year DESC, id DESC').all(),
    subjects: db.prepare('SELECT * FROM subjects ORDER BY name COLLATE NOCASE').all(),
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

function getTutorPortal(db, actor) {
  const canUseClass = (name) => actor.role !== 'staff' || actor.assignedClasses.includes(name);
  const canUseSubject = (subject) => actor.role !== 'staff' || actor.assignedSubjects.includes(subject.code);
  return {
    classes: listSchoolClasses(db).filter(canUseClass),
    students: db.prepare("SELECT * FROM students WHERE status = 'Active' AND deleted_at IS NULL ORDER BY class_name, last_name, first_name").all()
      .filter((student) => canUseClass(student.class_name)),
    subjects: db.prepare('SELECT * FROM subjects ORDER BY name COLLATE NOCASE').all().filter(canUseSubject),
    books: db.prepare(`
      SELECT b.*, COUNT(DISTINCT s.id) AS student_count, COUNT(DISTINCT r.id) AS score_count
      FROM tutor_books b
      LEFT JOIN students s ON s.class_name = b.class_name AND s.status = 'Active' AND s.deleted_at IS NULL
      LEFT JOIN tutor_scores r ON r.book_id = b.id
      GROUP BY b.id
      ORDER BY b.created_at DESC, b.id DESC
    `).all().filter((book) => canUseClass(book.class_name))
  };
}

function validateAssignments(db, input = {}, actorRole) {
  const classes = input.classes === undefined ? [] : input.classes;
  const subjects = input.subjects === undefined ? [] : input.subjects;
  if (!Array.isArray(classes) || !Array.isArray(subjects)) fail('Class and subject assignments must be lists.');
  const validClasses = listSchoolClasses(db);
  const validSubjects = db.prepare('SELECT code FROM subjects').all().map((row) => row.code);
  const uniqueClasses = [...new Set(classes)];
  const uniqueSubjects = [...new Set(subjects)];
  if (uniqueClasses.some((name) => typeof name !== 'string' || !validClasses.includes(name))) {
    fail('One or more assigned classes are invalid.');
  }
  if (uniqueSubjects.some((code) => typeof code !== 'string' || !validSubjects.includes(code))) {
    fail('One or more assigned subjects are invalid.');
  }
  return { classes: uniqueClasses, subjects: uniqueSubjects };
}

function createTutorBook(db, actor, input = {}) {
  const bookType = input.bookType;
  if (!['assessment', 'exam', 'mock'].includes(bookType)) fail('Book type is invalid.');
  const schoolYear = requiredText(input.schoolYear, 'Academic year', 20);
  const term = requiredText(input.term, 'Term', 50);
  const mockNumber = bookType === 'mock' ? requiredText(input.mockNumber, 'Mock number', 40) : '';
  const className = requiredText(input.className, 'Class', 80);
  if (!listSchoolClasses(db).includes(className)) fail('Choose a class used by this school.');
  if (actor.role === 'staff' && !actor.assignedClasses.includes(className)) {
    fail('You are not assigned to this class.');
  }
  const id = Number(db.prepare(`
    INSERT INTO tutor_books (book_type, school_year, term, mock_number, class_name, created_by)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(bookType, schoolYear, term, mockNumber, className, actor.id).lastInsertRowid);
  return db.prepare('SELECT * FROM tutor_books WHERE id = ?').get(id);
}

function setTutorBookStatus(db, actor, input = {}) {
  const id = positiveId(input.id, 'Book');
  if (!['Open', 'Closed', 'Archived'].includes(input.status)) fail('Book status is invalid.');
  const book = db.prepare('SELECT class_name FROM tutor_books WHERE id = ?').get(id);
  if (!book) fail('Book was not found.');
  if (actor.role === 'staff' && !actor.assignedClasses.includes(book.class_name)) {
    fail('You are not assigned to this class.');
  }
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
  if (actor.role === 'staff' && !actor.assignedClasses.includes(book.class_name)) {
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
    .filter((subject) => actor.role !== 'staff' || actor.assignedSubjects.includes(subject.code));
  const subjectCodes = new Set(subjects.map((subject) => subject.code));
  return { book, students, subjects, scores: scores.filter((score) => subjectCodes.has(score.subject_code)) };
}

function saveTutorScore(db, actor, input = {}) {
  const bookId = positiveId(input.bookId, 'Book');
  const studentId = positiveId(input.studentId, 'Student');
  const subjectId = positiveId(input.subjectId, 'Subject');
  const book = db.prepare('SELECT * FROM tutor_books WHERE id = ?').get(bookId);
  if (!book || book.status !== 'Open') fail('Only open books can be updated.');
  if (actor.role === 'staff' && !actor.assignedClasses.includes(book.class_name)) {
    fail('You are not assigned to this class.');
  }
  const student = db.prepare(`
    SELECT id FROM students WHERE id = ? AND class_name = ? AND status = 'Active' AND deleted_at IS NULL
  `).get(studentId, book.class_name);
  if (!student) fail('Choose an active student from this book’s class.');
  const subject = db.prepare('SELECT id, code FROM subjects WHERE id = ?').get(subjectId);
  if (!subject) fail('Subject was not found.');
  if (actor.role === 'staff' && !actor.assignedSubjects.includes(subject.code)) {
    fail('You are not assigned to this subject.');
  }
  const components = book.book_type === 'assessment'
    ? ['CAT 1', 'CAT 2', 'Group work', 'Project work']
    : [book.book_type === 'exam' ? 'Examination' : 'Mock'];
  const component = requiredText(input.component, 'Assessment component', 40);
  if (!components.includes(component)) fail('Assessment component is not valid for this book.');
  const score = Number(input.score);
  const maxScore = Number(input.maxScore);
  if (!Number.isFinite(score) || !Number.isFinite(maxScore) || maxScore <= 0 || score < 0 || score > maxScore) {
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
  if (input.role !== undefined && !['staff', 'administrator'].includes(input.role)) {
    fail('Account type is invalid.');
  }
  if (actor.role !== 'super_admin' && input.role === 'administrator') {
    fail('Only the super administrator can create another administrator.');
  }
  const name = personName(input.name, 'Name');
  const email = emailValue(input.email);
  const password = passwordValue(input.password);
  const role = input.role === 'administrator' && actor.role === 'super_admin' ? 'administrator' : 'staff';
  const permissions = permissionList(input.permissions, actor);
  const assignments = validateAssignments(db, { classes: input.assignedClasses, subjects: input.assignedSubjects }, actor.role);
  if (role === 'staff' && permissions.includes('tutors')
    && (!assignments.classes.length || !assignments.subjects.length)) {
    fail('Tutor access requires at least one class and one subject assignment.');
  }
  const department = optionalText(input.department, 'Department', 80);
  const credentials = hashPassword(password);
  const id = Number(db.prepare(`
    INSERT INTO users (
      name, email, password_hash, password_salt, role, permissions, department, assigned_classes, assigned_subjects
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    name,
    email,
    credentials.hash,
    credentials.salt,
    role,
    JSON.stringify(permissions),
    department,
    JSON.stringify(assignments.classes),
    JSON.stringify(assignments.subjects)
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
  const assignments = input.assignedClasses === undefined && input.assignedSubjects === undefined
    ? { classes: target.assignedClasses, subjects: target.assignedSubjects }
    : validateAssignments(db, {
      classes: input.assignedClasses ?? target.assignedClasses,
      subjects: input.assignedSubjects ?? target.assignedSubjects
    }, actor.role);
  if (target.role === 'staff' && permissions.includes('tutors')
    && (!assignments.classes.length || !assignments.subjects.length)) {
    fail('Tutor access requires at least one class and one subject assignment.');
  }
  const active = input.active === undefined ? Number(target.active) : Number(input.active !== false);
  const department = input.department === undefined
    ? target.department
    : optionalText(input.department, 'Department', 80);
  db.prepare(`
    UPDATE users SET permissions = ?, active = ?, assigned_classes = ?, assigned_subjects = ?, department = ?
    WHERE id = ?
  `).run(
    JSON.stringify(permissions),
    active,
    JSON.stringify(assignments.classes),
    JSON.stringify(assignments.subjects),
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
  getAdministratorData,
  getBootstrapStatus,
  getDashboard,
  getAdmissionReport,
  getFinance,
  getSchoolBranding,
  getSchoolProfile,
  getSchoolSetupData,
  getTutorBook,
  getTutorPortal,
  getUserById,
  listAdmissions,
  listAdmissionsAudit,
  listActiveStudents,
  listArchivedStudents,
  listStudents,
  countArchivedStudents,
  listUsers,
  publicUser,
  recordPayment,
  saveAcademicRecord,
  saveAdmission,
  saveSchoolProfile,
  importStudents,
  recordAdmissionAudit,
  saveSchoolClass,
  saveStudent,
  saveSubject,
  saveTerm,
  saveTutorScore,
  setAdmissionStatus,
  setSchoolLogos,
  setStudentDeleted,
  setStudentStatus,
  setTutorBookStatus,
  createTutorBook,
  updateSchoolName,
  updateUser
};
