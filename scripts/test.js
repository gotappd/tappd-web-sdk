#!/usr/bin/env node
/**
 * Unit tests for the pure (DOM-free) modules, with Node's built-in test runner.
 * Compiles those modules to CommonJS in a temp folder, then runs test/*.test.js against it
 * (the folder is passed in TAPPD_TEST_BUILD). Nothing is written inside the package.
 */
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const pkgRoot = path.resolve(__dirname, '..');
const sources = ['src/iamPacing.ts', 'src/forms/rules.ts', 'src/popups/rules.ts', 'src/forms/inlineRules.ts', 'src/inbox/model.ts', 'src/inbox/inbox.ts'];
const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tappd-web-sdk-test-'));

let code = 0;
try {
  const tsc = require.resolve('typescript/bin/tsc', { paths: [pkgRoot] });
  execFileSync(process.execPath, [
    tsc, ...sources,
    '--outDir', outDir, '--rootDir', 'src',
    '--module', 'commonjs', '--target', 'ES2019', '--lib', 'ES2019,DOM',
    '--strict', '--skipLibCheck', '--moduleResolution', 'node', '--esModuleInterop',
  ], { cwd: pkgRoot, stdio: 'inherit' });

  const testDir = path.join(pkgRoot, 'test');
  const files = fs.readdirSync(testDir).filter((f) => f.endsWith('.test.js')).map((f) => path.join(testDir, f));
  execFileSync(process.execPath, ['--test', ...files], {
    cwd: pkgRoot,
    stdio: 'inherit',
    env: { ...process.env, TAPPD_TEST_BUILD: outDir },
  });
} catch (err) {
  code = typeof err.status === 'number' ? err.status : 1;
} finally {
  fs.rmSync(outDir, { recursive: true, force: true });
}
process.exit(code);
