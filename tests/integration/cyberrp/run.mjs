// Headless integration test of the cyberrp core and its SDK.
// Builds the core and the probes, starts MariaDB + a CyberMP server
// (docker-compose.yml), follows the logs until every probe check passed,
// then tears everything down. Exit code 0 = pass. `--no-build` skips the build.
import { spawn, spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..', '..');
const compose = ['compose', '-f', join(here, 'docker-compose.yml')];
const EXPECTED = ['migrations', 'extension', 'step', 'keys', 'stale', 'replayed', 'refused'];
const TIMEOUT_MS = 90_000;
const shell = process.platform === 'win32';

function run(cmd, args) {
  const r = spawnSync(cmd, args, { cwd: root, stdio: 'inherit', shell });
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(' ')} exited with ${r.status}`);
}

function down() {
  spawnSync('docker', [...compose, 'down', '-v', '--remove-orphans'], { cwd: root, stdio: 'inherit' });
}

if (!process.argv.includes('--no-build')) {
  run('pnpm', ['--filter', '@cyberrp/server', '--filter', '@cyberrp-it/*', 'build']);
}

down(); // leftovers of an interrupted run
const passed = new Set();
const failures = [];
const up = spawn('docker', [...compose, 'up', '--abort-on-container-exit'], { cwd: root });

const result = await new Promise((resolve) => {
  const timer = setTimeout(() => resolve('timeout'), TIMEOUT_MS);
  const finish = (r) => {
    clearTimeout(timer);
    resolve(r);
  };
  let buffer = '';
  const onData = (chunk) => {
    process.stdout.write(chunk);
    buffer += chunk.toString();
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      const ok = /PROBE ok (\w+)/.exec(line);
      if (ok) passed.add(ok[1]);
      const ko = /PROBE fail (\w+)/.exec(line);
      if (ko) failures.push(line.trim());
      if (/CyberRP: startup aborted/.test(line)) failures.push(line.trim());
    }
    if (failures.length) return finish('fail');
    if (EXPECTED.every((c) => passed.has(c))) finish('pass');
  };
  up.stdout.on('data', onData);
  up.stderr.on('data', onData);
  up.on('exit', () => finish('exited'));
});

up.kill();
down();

const missing = EXPECTED.filter((c) => !passed.has(c));
console.log('\n--- cyberrp integration ---');
console.log(`passed: ${[...passed].join(', ') || 'none'}`);
if (failures.length) console.log(`failures:\n  ${failures.join('\n  ')}`);
if (missing.length) console.log(`missing: ${missing.join(', ')} (${result})`);
const success = result === 'pass' && failures.length === 0;
console.log(success ? 'RESULT: PASS' : 'RESULT: FAIL');
process.exit(success ? 0 : 1);
