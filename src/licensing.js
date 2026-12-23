const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const DAY_MS = 24 * 60 * 60 * 1000;
const TRIAL_DAYS = 14;
const RENEWAL_GRACE_DAYS = 14;
const MAX_LICENSE_MS = 370 * DAY_MS;
const LICENSE_PUBLIC_KEY = fs.readFileSync(path.join(__dirname, 'license-public.pem'), 'utf8');

function canonicalize(value) {
  if (Array.isArray(value)) return `[${value.map(canonicalize).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonicalize(value[key])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

function fingerprintIdentity(identity) {
  return crypto.createHash('sha256').update(identity).digest('hex');
}

function legacyMachineFingerprint() {
  const macAddresses = Object.values(os.networkInterfaces()).flat()
    .filter((network) => network && !network.internal && network.mac !== '00:00:00:00:00:00')
    .map((network) => network.mac.toLowerCase())
    .sort();
  const identity = [process.platform, os.arch(), os.hostname(), ...macAddresses].join('|');
  return fingerprintIdentity(identity);
}

function fingerprintWindowsMachineGuid(machineGuid) {
  if (typeof machineGuid !== 'string'
    || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(machineGuid.trim())) {
    throw new Error('The Windows machine identifier is invalid.');
  }
  return fingerprintIdentity(`windows-machine-guid|${machineGuid.trim().toLowerCase()}`);
}

function parseWindowsMachineGuid(output) {
  const match = /\bMachineGuid\s+REG_SZ\s+([^\s]+)/i.exec(output);
  if (!match) throw new Error('Windows MachineGuid was not found.');
  return match[1];
}

function windowsMachineGuid() {
  let output;
  try {
    output = execFileSync('reg.exe', [
      'query',
      'HKLM\\SOFTWARE\\Microsoft\\Cryptography',
      '/v',
      'MachineGuid'
    ], { encoding: 'utf8', windowsHide: true });
  } catch (error) {
    throw new Error('Unable to read the stable Windows machine identifier.', { cause: error });
  }
  return parseWindowsMachineGuid(output);
}

function machineFingerprint() {
  return process.platform === 'win32'
    ? fingerprintWindowsMachineGuid(windowsMachineGuid())
    : legacyMachineFingerprint();
}

function parseEnvelope(value) {
  const envelope = typeof value === 'string' ? JSON.parse(value) : value;
  if (!envelope || typeof envelope !== 'object' || Array.isArray(envelope)
    || !envelope.payload || typeof envelope.payload !== 'object' || Array.isArray(envelope.payload)
    || typeof envelope.signature !== 'string') {
    throw new Error('The license file has an invalid format.');
  }
  return envelope;
}

function verifyLicense(value, { publicKey = LICENSE_PUBLIC_KEY, fingerprint, now = new Date() }) {
  const envelope = parseEnvelope(value);
  const payload = envelope.payload;
  if (payload.schemaVersion !== 1
    || typeof payload.licenseId !== 'string' || payload.licenseId.length < 8
    || typeof payload.schoolName !== 'string' || !payload.schoolName.trim()
    || !/^[a-f0-9]{64}$/.test(payload.machineFingerprint || '')
    || payload.machineFingerprint !== fingerprint) {
    throw new Error('This license is not valid for this computer or school.');
  }
  const issuedAt = Date.parse(payload.issuedAt);
  const expiresAt = Date.parse(payload.expiresAt);
  if (!Number.isFinite(issuedAt) || !Number.isFinite(expiresAt)
    || issuedAt > now.getTime() + 5 * 60 * 1000
    || expiresAt <= issuedAt || expiresAt - issuedAt > MAX_LICENSE_MS) {
    throw new Error('The license dates are invalid.');
  }
  const signature = Buffer.from(envelope.signature, 'base64');
  if (signature.length !== 64 || signature.toString('base64') !== envelope.signature
    || !crypto.verify(null, Buffer.from(canonicalize(payload)), publicKey, signature)) {
    throw new Error('The license signature is invalid.');
  }
  return { envelope, payload, issuedAt, expiresAt };
}

function verifyLicenseForFingerprints(value, options) {
  const { fingerprints, publicKey, now } = options;
  let verificationError;
  for (const fingerprint of fingerprints) {
    try {
      return verifyLicense(value, { publicKey, fingerprint, now });
    } catch (error) {
      verificationError = error;
    }
  }
  throw verificationError || new Error('The license could not be verified.');
}

function createLicenseService({
  statePath,
  publicKey = LICENSE_PUBLIC_KEY,
  fingerprint = machineFingerprint(),
  legacyFingerprint = process.platform === 'win32' ? legacyMachineFingerprint() : null,
  now = () => new Date(),
  encodeState = (state) => JSON.stringify({ format: 'plain-v1', state }),
  decodeState = (text) => {
    const saved = JSON.parse(text);
    if (saved?.format !== 'plain-v1' || !saved.state) throw new Error('Unsupported license-state format.');
    return saved.state;
  }
}) {
  if (!statePath) throw new Error('A license-state path is required.');

  function writeState(state) {
    fs.mkdirSync(path.dirname(statePath), { recursive: true, mode: 0o700 });
    const temporaryPath = `${statePath}.${process.pid}.tmp`;
    fs.writeFileSync(temporaryPath, `${encodeState(state)}\n`, { mode: 0o600 });
    fs.renameSync(temporaryPath, statePath);
  }

  function readState(currentTime) {
    let text;
    try {
      text = fs.readFileSync(statePath, 'utf8');
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      const state = {
        schemaVersion: 1,
        trialStartedAt: currentTime.toISOString(),
        lastSeenAt: currentTime.toISOString(),
        license: null
      };
      writeState(state);
      return state;
    }

    let state;
    try {
      state = decodeState(text);
    } catch {
      return null;
    }
    if (!state || state.schemaVersion !== 1
      || typeof state.trialStartedAt !== 'string'
      || typeof state.lastSeenAt !== 'string'
      || !(state.license === null || typeof state.license === 'object')) {
      return null;
    }
    return state;
  }

  function getStatus() {
    const currentTime = now();
    const state = readState(currentTime);
    if (!state) {
      return {
        status: 'invalid',
        canWrite: false,
        message: 'License data is invalid. Import a valid license to restore write access; school records remain available.'
      };
    }

    const lastSeenAt = Date.parse(state.lastSeenAt);
    if (!Number.isFinite(lastSeenAt)) {
      return { status: 'invalid', canWrite: false, message: 'License data is invalid. Import a valid license to restore write access; school records remain available.' };
    }
    if (currentTime.getTime() + DAY_MS < lastSeenAt) {
      return {
        status: 'clock_rollback',
        canWrite: false,
        message: 'The computer date moved backwards. Correct the date or contact Tac Tech support; school records remain available.'
      };
    }
    if (currentTime.getTime() - lastSeenAt >= 60 * 60 * 1000) {
      state.lastSeenAt = currentTime.toISOString();
      writeState(state);
    }

    if (state.license) {
      let verified;
      try {
        verified = verifyLicenseForFingerprints(state.license, {
          publicKey,
          fingerprints: [...new Set([fingerprint, legacyFingerprint].filter(Boolean))],
          now: currentTime
        });
      } catch {
        return {
          status: 'invalid',
          canWrite: false,
          message: 'The stored license is invalid. Import a valid license to restore write access; school records remain available.'
        };
      }
      const graceEndsAt = verified.expiresAt + RENEWAL_GRACE_DAYS * DAY_MS;
      if (currentTime.getTime() <= verified.expiresAt) {
        return {
          status: 'active',
          canWrite: true,
          expiresAt: new Date(verified.expiresAt).toISOString(),
          daysRemaining: Math.max(0, Math.ceil((verified.expiresAt - currentTime.getTime()) / DAY_MS)),
          message: 'License active.'
        };
      }
      if (currentTime.getTime() <= graceEndsAt) {
        return {
          status: 'grace',
          canWrite: true,
          expiresAt: new Date(verified.expiresAt).toISOString(),
          graceEndsAt: new Date(graceEndsAt).toISOString(),
          daysRemaining: Math.ceil((graceEndsAt - currentTime.getTime()) / DAY_MS),
          message: 'License expired. Renew within the grace period to continue editing.'
        };
      }
      return {
        status: 'expired',
        canWrite: false,
        expiresAt: new Date(verified.expiresAt).toISOString(),
        message: 'License and renewal grace period expired. School records remain available in read-only mode.'
      };
    }

    const trialStartedAt = Date.parse(state.trialStartedAt);
    if (!Number.isFinite(trialStartedAt) || trialStartedAt > currentTime.getTime() + 5 * 60 * 1000) {
      return { status: 'invalid', canWrite: false, message: 'Trial data is invalid. Import a valid license to restore write access; school records remain available.' };
    }
    const trialEndsAt = trialStartedAt + TRIAL_DAYS * DAY_MS;
    if (currentTime.getTime() < trialEndsAt) {
      return {
        status: 'trial',
        canWrite: true,
        trialEndsAt: new Date(trialEndsAt).toISOString(),
        daysRemaining: Math.ceil((trialEndsAt - currentTime.getTime()) / DAY_MS),
        message: 'Free trial active.'
      };
    }
    return {
      status: 'expired',
      canWrite: false,
      trialEndsAt: new Date(trialEndsAt).toISOString(),
      message: 'Free trial expired. Import a valid license to continue editing; school records remain available.'
    };
  }

  function createActivationRequest({ schoolName, appVersion }) {
    const normalizedSchoolName = String(schoolName || '').trim();
    if (!normalizedSchoolName || normalizedSchoolName.length > 160) {
      throw new Error('A valid school name is required to create an activation request.');
    }
    if (typeof appVersion !== 'string' || !/^\d+\.\d+\.\d+$/.test(appVersion)) {
      throw new Error('The application version is invalid.');
    }
    return {
      schemaVersion: 1,
      requestId: crypto.randomUUID(),
      schoolName: normalizedSchoolName,
      appVersion,
      machineFingerprint: fingerprint,
      requestedAt: now().toISOString()
    };
  }

  function installLicense(value) {
    const currentTime = now();
    const { envelope, payload } = verifyLicense(value, { publicKey, fingerprint, now: currentTime });
    const state = readState(currentTime);
    writeState({
      schemaVersion: 1,
      trialStartedAt: state?.trialStartedAt || currentTime.toISOString(),
      lastSeenAt: currentTime.toISOString(),
      license: { payload, signature: envelope.signature }
    });
    return getStatus();
  }

  return Object.freeze({ getStatus, createActivationRequest, installLicense });
}

module.exports = {
  DAY_MS,
  TRIAL_DAYS,
  RENEWAL_GRACE_DAYS,
  canonicalize,
  createLicenseService,
  fingerprintWindowsMachineGuid,
  machineFingerprint,
  parseWindowsMachineGuid,
  verifyLicense
};
