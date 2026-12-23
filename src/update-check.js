const fs = require('node:fs');
const path = require('node:path');

const MANIFEST_URL = 'https://nineace.web.app/updates/latest.json';
const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_MANIFEST_BYTES = 16 * 1024;
const UPDATE_ORIGIN = 'https://nineace.web.app';

function compareVersions(left, right) {
  const parse = (version) => {
    if (typeof version !== 'string' || !/^\d+\.\d+\.\d+$/.test(version)) {
      throw new Error('Update manifest contains an invalid version.');
    }
    return version.split('.').map(Number);
  };
  const a = parse(left);
  const b = parse(right);
  for (let index = 0; index < 3; index += 1) {
    if (a[index] !== b[index]) return a[index] - b[index];
  }
  return 0;
}

function validateManifest(manifest) {
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
    throw new Error('Update manifest has an invalid format.');
  }
  const { version, downloadUrl } = manifest;
  compareVersions(version, version);
  let url;
  try {
    url = new URL(downloadUrl);
  } catch {
    throw new Error('Update manifest contains an invalid download URL.');
  }
  if (url.origin !== UPDATE_ORIGIN || url.protocol !== 'https:'
    || url.search || url.hash
    || url.pathname !== `/updates/9as-${version}-setup.exe`) {
    throw new Error('Update download must be a versioned installer hosted on nineace.web.app.');
  }
  if (manifest.releaseNotes !== undefined
    && (typeof manifest.releaseNotes !== 'string' || manifest.releaseNotes.length > 1000)) {
    throw new Error('Update manifest contains invalid release notes.');
  }
  return {
    version,
    downloadUrl: url.href,
    releaseNotes: manifest.releaseNotes || ''
  };
}

function writeState(statePath, state) {
  fs.mkdirSync(path.dirname(statePath), { recursive: true, mode: 0o700 });
  const temporaryPath = `${statePath}.${process.pid}.tmp`;
  fs.writeFileSync(temporaryPath, `${JSON.stringify(state)}\n`, { mode: 0o600 });
  fs.renameSync(temporaryPath, statePath);
}

async function checkForUpdate({
  statePath,
  currentVersion,
  fetchImpl = globalThis.fetch,
  now = () => new Date()
}) {
  if (!statePath) throw new Error('An update-state path is required.');
  compareVersions(currentVersion, currentVersion);
  const currentTime = now();
  let lastCheckAt = 0;
  try {
    const savedState = JSON.parse(fs.readFileSync(statePath, 'utf8'));
    lastCheckAt = Date.parse(savedState.lastCheckAt);
    if (!Number.isFinite(lastCheckAt)) throw new Error('Stored update-check time is invalid.');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  if (currentTime.getTime() - lastCheckAt < DAY_MS) return { checked: false, update: null };

  writeState(statePath, { lastCheckAt: currentTime.toISOString() });
  if (typeof fetchImpl !== 'function') throw new Error('This runtime does not support secure update checks.');
  const response = await fetchImpl(MANIFEST_URL, {
    headers: { accept: 'application/json' },
    redirect: 'error',
    signal: AbortSignal.timeout(8000)
  });
  if (!response.ok) throw new Error(`Update server returned HTTP ${response.status}.`);
  const contentLength = Number(response.headers.get('content-length') || 0);
  if (contentLength > MAX_MANIFEST_BYTES) throw new Error('Update manifest is too large.');
  const text = await response.text();
  if (Buffer.byteLength(text, 'utf8') > MAX_MANIFEST_BYTES) throw new Error('Update manifest is too large.');
  const update = validateManifest(JSON.parse(text));
  return {
    checked: true,
    update: compareVersions(update.version, currentVersion) > 0 ? update : null
  };
}

module.exports = {
  MANIFEST_URL,
  UPDATE_ORIGIN,
  checkForUpdate,
  compareVersions,
  validateManifest
};
