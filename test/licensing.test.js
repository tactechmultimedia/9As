const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {
  DAY_MS,
  canonicalize,
  createLicenseService,
  fingerprintWindowsMachineGuid,
  machineFingerprint,
  parseWindowsMachineGuid
} = require('../src/licensing');
const { checkForUpdate, validateManifest } = require('../src/update-check');

function temporaryDirectory() {
  return fs.mkdtempSync(path.join(os.tmpdir(), '9as-license-test-'));
}

test('Windows machine fingerprint is normalized and independent of network adapters', () => {
  const machineGuid = '01234567-89ab-cdef-0123-456789abcdef';
  assert.equal(parseWindowsMachineGuid([
    'HKEY_LOCAL_MACHINE\\SOFTWARE\\Microsoft\\Cryptography',
    `    MachineGuid    REG_SZ    ${machineGuid}`
  ].join('\n')), machineGuid);
  assert.throws(() => parseWindowsMachineGuid('registry value missing'), /MachineGuid was not found/);
  assert.equal(
    fingerprintWindowsMachineGuid('01234567-89AB-CDEF-0123-456789ABCDEF'),
    fingerprintWindowsMachineGuid('01234567-89ab-cdef-0123-456789abcdef')
  );
  assert.notEqual(
    fingerprintWindowsMachineGuid('01234567-89ab-cdef-0123-456789abcdef'),
    fingerprintWindowsMachineGuid('11234567-89ab-cdef-0123-456789abcdef')
  );
});

test('machine fingerprint resolves to a SHA-256 identifier', () => {
  assert.match(machineFingerprint(), /^[a-f0-9]{64}$/);
});

function signedLicense(privateKey, fingerprint, issuedAt, expiresAt) {
  const payload = {
    schemaVersion: 1,
    licenseId: crypto.randomUUID(),
    schoolName: 'Sample School',
    machineFingerprint: fingerprint,
    issuedAt: issuedAt.toISOString(),
    expiresAt: expiresAt.toISOString()
  };
  return {
    payload,
    signature: crypto.sign(null, Buffer.from(canonicalize(payload)), privateKey).toString('base64')
  };
}

test('trial becomes read-only after 14 days while a valid annual license enables writing', () => {
  const directory = temporaryDirectory();
  const keys = crypto.generateKeyPairSync('ed25519');
  let currentTime = new Date('2026-01-01T00:00:00.000Z');
  const service = createLicenseService({
    statePath: path.join(directory, 'license-state.json'),
    publicKey: keys.publicKey,
    fingerprint: 'a'.repeat(64),
    now: () => currentTime
  });

  assert.equal(service.getStatus().status, 'trial');
  currentTime = new Date(currentTime.getTime() + 14 * DAY_MS);
  assert.equal(service.getStatus().canWrite, false);

  const license = signedLicense(keys.privateKey, 'a'.repeat(64), currentTime, new Date(currentTime.getTime() + 365 * DAY_MS));
  assert.equal(service.installLicense(license).status, 'active');
  fs.rmSync(directory, { recursive: true, force: true });
});

test('renewal grace lasts 14 days and licenses are bound to their machine', () => {
  const directory = temporaryDirectory();
  const keys = crypto.generateKeyPairSync('ed25519');
  const expiry = new Date('2026-06-01T00:00:00.000Z');
  let currentTime = new Date(expiry.getTime() + 13 * DAY_MS);
  const service = createLicenseService({
    statePath: path.join(directory, 'license-state.json'),
    publicKey: keys.publicKey,
    fingerprint: 'b'.repeat(64),
    now: () => currentTime
  });
  const license = signedLicense(keys.privateKey, 'b'.repeat(64), new Date(expiry.getTime() - 365 * DAY_MS), expiry);
  service.installLicense(license);
  assert.equal(service.getStatus().status, 'grace');

  currentTime = new Date(expiry.getTime() + 15 * DAY_MS);
  assert.equal(service.getStatus().canWrite, false);
  assert.throws(() => service.installLicense(signedLicense(
    keys.privateKey, 'c'.repeat(64), currentTime, new Date(currentTime.getTime() + 365 * DAY_MS)
  )), /not valid for this computer/);
  fs.rmSync(directory, { recursive: true, force: true });
});

test('activation requests contain only school and device identifiers', () => {
  const directory = temporaryDirectory();
  const keys = crypto.generateKeyPairSync('ed25519');
  const service = createLicenseService({
    statePath: path.join(directory, 'license-state.json'),
    publicKey: keys.publicKey,
    fingerprint: 'd'.repeat(64),
    now: () => new Date('2026-01-01T00:00:00.000Z')
  });

  assert.deepEqual(Object.keys(service.createActivationRequest({
    schoolName: 'Sample School',
    appVersion: '1.0.1'
  })).sort(), ['appVersion', 'machineFingerprint', 'requestId', 'requestedAt', 'schemaVersion', 'schoolName'].sort());
  fs.rmSync(directory, { recursive: true, force: true });
});

test('offline issuer creates a signed annual license accepted by the app', () => {
  const directory = temporaryDirectory();
  const keys = crypto.generateKeyPairSync('ed25519');
  const fingerprint = '9'.repeat(64);
  const requestPath = path.join(directory, 'request.json');
  const privateKeyPath = path.join(directory, 'issuer-private.pem');
  const licensePath = path.join(directory, 'license.json');
  fs.writeFileSync(requestPath, JSON.stringify({
    schemaVersion: 1,
    requestId: crypto.randomUUID(),
    schoolName: 'Sample School',
    appVersion: '1.0.1',
    machineFingerprint: fingerprint,
    requestedAt: new Date().toISOString()
  }));
  fs.writeFileSync(privateKeyPath, keys.privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 });

  const issued = spawnSync(process.execPath, [
    path.join(__dirname, '..', 'tools', 'issue-license.js'),
    requestPath,
    licensePath
  ], {
    encoding: 'utf8',
    env: { ...process.env, NINEAS_LICENSE_PRIVATE_KEY: privateKeyPath }
  });
  assert.equal(issued.status, 0, issued.stderr);

  const service = createLicenseService({
    statePath: path.join(directory, 'license-state.json'),
    publicKey: keys.publicKey,
    fingerprint
  });
  assert.equal(service.installLicense(fs.readFileSync(licensePath, 'utf8')).status, 'active');
  fs.rmSync(directory, { recursive: true, force: true });
});

test('tampered license state becomes read-only but can be repaired by importing a valid license', () => {
  const directory = temporaryDirectory();
  const statePath = path.join(directory, 'license-state.json');
  const keys = crypto.generateKeyPairSync('ed25519');
  const service = createLicenseService({
    statePath,
    publicKey: keys.publicKey,
    fingerprint: 'e'.repeat(64),
    now: () => new Date('2026-01-01T00:00:00.000Z')
  });
  service.getStatus();
  fs.writeFileSync(statePath, '{"format":"tampered"}');
  assert.equal(service.getStatus().status, 'invalid');

  const license = signedLicense(
    keys.privateKey,
    'e'.repeat(64),
    new Date('2026-01-01T00:00:00.000Z'),
    new Date('2027-01-01T00:00:00.000Z')
  );
  assert.equal(service.installLicense(license).status, 'active');
  fs.rmSync(directory, { recursive: true, force: true });
});

test('existing licenses remain valid after identity migration when the legacy fingerprint still matches', () => {
  const directory = temporaryDirectory();
  const statePath = path.join(directory, 'license-state.json');
  const keys = crypto.generateKeyPairSync('ed25519');
  const now = new Date('2026-01-01T00:00:00.000Z');
  const oldFingerprint = 'a'.repeat(64);
  const upgradedFingerprint = 'b'.repeat(64);
  const oldService = createLicenseService({
    statePath,
    publicKey: keys.publicKey,
    fingerprint: oldFingerprint,
    now: () => now
  });
  const license = signedLicense(keys.privateKey, oldFingerprint, now, new Date('2027-01-01T00:00:00.000Z'));
  assert.equal(oldService.installLicense(license).status, 'active');

  const upgradedService = createLicenseService({
    statePath,
    publicKey: keys.publicKey,
    fingerprint: upgradedFingerprint,
    legacyFingerprint: oldFingerprint,
    now: () => now
  });
  assert.equal(upgradedService.getStatus().status, 'active');
  fs.rmSync(directory, { recursive: true, force: true });
});

test('clock rollback switches the license to read-only mode', () => {
  const directory = temporaryDirectory();
  const keys = crypto.generateKeyPairSync('ed25519');
  let currentTime = new Date('2026-01-10T00:00:00.000Z');
  const service = createLicenseService({
    statePath: path.join(directory, 'license-state.json'),
    publicKey: keys.publicKey,
    fingerprint: 'f'.repeat(64),
    now: () => currentTime
  });
  assert.equal(service.getStatus().status, 'trial');
  currentTime = new Date(currentTime.getTime() + 2 * DAY_MS);
  service.getStatus();
  currentTime = new Date('2026-01-01T00:00:00.000Z');
  assert.equal(service.getStatus().status, 'clock_rollback');
  fs.rmSync(directory, { recursive: true, force: true });
});

test('update manifest only allows a versioned installer on the official HTTPS host', () => {
  assert.deepEqual(validateManifest({
    version: '1.0.2',
    downloadUrl: 'https://nineace.web.app/updates/9as-1.0.2-setup.exe'
  }), {
    version: '1.0.2',
    downloadUrl: 'https://nineace.web.app/updates/9as-1.0.2-setup.exe',
    releaseNotes: ''
  });
  assert.throws(() => validateManifest({
    version: '1.0.2',
    downloadUrl: 'https://attacker.example/installer.exe'
  }), /nineace\.web\.app/);
});

test('update checks are throttled to once per 24 hours', async () => {
  const directory = temporaryDirectory();
  const statePath = path.join(directory, 'update-state.json');
  let fetchCount = 0;
  const options = {
    statePath,
    currentVersion: '1.0.1',
    now: () => new Date('2026-01-01T00:00:00.000Z'),
    fetchImpl: async () => {
      fetchCount += 1;
      return {
        ok: true,
        headers: { get: () => null },
        text: async () => JSON.stringify({
          version: '1.0.2',
          downloadUrl: 'https://nineace.web.app/updates/9as-1.0.2-setup.exe'
        })
      };
    }
  };

  assert.equal((await checkForUpdate(options)).update.version, '1.0.2');
  assert.deepEqual(await checkForUpdate(options), { checked: false, update: null });
  assert.equal(fetchCount, 1);
  fs.rmSync(directory, { recursive: true, force: true });
});
