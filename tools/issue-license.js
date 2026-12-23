const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { canonicalize } = require('../src/licensing');

const DAY_MS = 24 * 60 * 60 * 1000;

function main() {
  const [requestPath, outputPath] = process.argv.slice(2);
  if (!requestPath || !outputPath) {
    throw new Error('Usage: node tools/issue-license.js <activation-request.json> <license.json>');
  }

  const request = JSON.parse(fs.readFileSync(path.resolve(requestPath), 'utf8'));
  if (request.schemaVersion !== 1
    || typeof request.schoolName !== 'string' || !request.schoolName.trim()
    || !/^[a-f0-9]{64}$/.test(request.machineFingerprint || '')
    || typeof request.requestId !== 'string'
    || !/^\d+\.\d+\.\d+$/.test(request.appVersion || '')
    || !Number.isFinite(Date.parse(request.requestedAt))) {
    throw new Error('The activation request is invalid.');
  }

  const privateKeyPath = process.env.NINEAS_LICENSE_PRIVATE_KEY
    || path.join(os.homedir(), '.local', 'share', '9as-license', '9as-license-private.pem');
  const privateKey = fs.readFileSync(privateKeyPath, 'utf8');
  const issuedAt = new Date();
  const payload = {
    schemaVersion: 1,
    licenseId: crypto.randomUUID(),
    schoolName: request.schoolName.trim(),
    machineFingerprint: request.machineFingerprint,
    issuedAt: issuedAt.toISOString(),
    expiresAt: new Date(issuedAt.getTime() + 365 * DAY_MS).toISOString()
  };
  const signature = crypto.sign(null, Buffer.from(canonicalize(payload)), privateKey).toString('base64');
  const output = path.resolve(outputPath);
  fs.writeFileSync(output, `${JSON.stringify({ payload, signature }, null, 2)}\n`, {
    flag: 'wx',
    mode: 0o600
  });
  console.log(`Issued one-year license for ${payload.schoolName} to ${output}`);
}

try {
  main();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
