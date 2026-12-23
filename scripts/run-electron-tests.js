const { spawnSync } = require('node:child_process');
const electron = require('electron');

const result = spawnSync(electron, ['--test'], {
  stdio: 'inherit',
  env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }
});

if (result.error) {
  console.error('Unable to start Electron test runner:', result.error);
  process.exitCode = 1;
} else if (result.signal) {
  console.error(`Electron test runner stopped by ${result.signal}.`);
  process.exitCode = 1;
} else {
  process.exitCode = result.status ?? 1;
}
