import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile, spawnSync } from 'node:child_process';
import { promisify } from 'node:util';
import { installShellIntegration, uninstallShellIntegration, detectShell } from '../src/services/shell-integration.js';

const exec = promisify(execFile);

test('shellintegratie is idempotent, gequote, geback-upt en wordt verwijderd', async (t) => {
  const home = await fs.mkdtemp(path.join(os.tmpdir(), 'projecten-home-'));
  t.after(() => fs.rm(home, { recursive: true, force: true }));
  const originalHome = process.env.HOME;
  process.env.HOME = home;
  t.after(() => { process.env.HOME = originalHome; });
  const rc = path.join(home, '.bashrc');
  await fs.writeFile(rc, 'export TEST_KEEP=yes\n', { mode: 0o600 });
  const root = path.join(home, "Projecten ' veilig");
  await fs.mkdir(root);
  await installShellIntegration('bash', root);
  await installShellIntegration('bash', root);
  const content = await fs.readFile(rc, 'utf8');
  assert.equal((content.match(/projecten shell integration/g) || []).length, 2);
  assert.match(content, /'\\''/);
  assert.match(content, /export TEST_KEEP=yes/);
  assert.equal((await fs.stat(rc)).mode & 0o777, 0o600);
  assert.equal((await fs.readdir(home)).filter((name) => name.includes('.projecten.bak-')).length, 2);
  await uninstallShellIntegration('bash');
  const cleaned = await fs.readFile(rc, 'utf8');
  assert.doesNotMatch(cleaned, /projecten shell integration/);
  assert.match(cleaned, /export TEST_KEEP=yes/);
});

test('detecteert geen onbekende shell als Bash', () => {
  assert.equal(detectShell({ SHELL: '/usr/bin/fish' }), null);
});

test('Bash-menu en open wijzigen alleen na selectie de huidige directory', async (t) => {
  const base = await fs.mkdtemp(path.join(os.tmpdir(), 'projecten-shell-'));
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  const cwd = path.join(base, 'cwd');
  const project = path.join(base, 'project met spaties');
  const configHome = path.join(base, 'config');
  const bin = path.resolve('bin/projecten.js');
  const binDir = path.join(base, 'bin');
  await Promise.all([fs.mkdir(cwd), fs.mkdir(project), fs.mkdir(path.join(configHome, 'projecten'), { recursive: true }), fs.mkdir(binDir)]);
  const command = path.join(binDir, 'projecten');
  await fs.writeFile(command, `#!/bin/sh\nif [ "$1" = "open" ]; then printf '%s\\0' "${project}"; else printf '%s\\0' "${project}"; fi\n`);
  await fs.chmod(command, 0o755);
  const script = await fs.readFile(new URL('../shell/bash.sh', import.meta.url), 'utf8');
  const env = { ...process.env, XDG_CONFIG_HOME: configHome, PATH: `${binDir}:${process.env.PATH}`, TEST_CWD: cwd };
  const run = (call) => exec('bash', ['-c', `${script}\ncd "$TEST_CWD"\n${call}\nprintf '%s\\n' "$PWD"`], { cwd, env });
  const menu = await run('projecten');
  assert.equal(menu.stdout.trim().split('\n').at(-1), project);
  const direct = await run('projecten open mijn');
  assert.equal(direct.stdout.trim().split('\n').at(-1), project);
  await fs.writeFile(command, '#!/bin/sh\nexit 1\n');
  await fs.chmod(command, 0o755);
  const cancelled = await exec('bash', ['-c', `${script}\ncd "$TEST_CWD"\nprojecten open ontbreekt || true\nprintf '%s\\n' "$PWD"`], { cwd, env });
  assert.equal(cancelled.stdout.trim().split('\n').at(-1), cwd);
});

test('TTY-menu verwerkt Enter en sluit af met geselecteerd pad', async (t) => {
  const base = await fs.mkdtemp(path.join(os.tmpdir(), 'projecten-pty-'));
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  const project = path.join(base, 'project');
  const configHome = path.join(base, 'config');
  await fs.mkdir(project);
  await fs.mkdir(path.join(configHome, 'projecten'), { recursive: true });
  await fs.writeFile(path.join(configHome, 'projecten', 'projects.json'), JSON.stringify({
    version: 1,
    projects: [{ id: 'one', name: 'Test', path: project }]
  }));
  const bin = path.resolve('bin/projecten.js');
  const command = `env XDG_CONFIG_HOME=${JSON.stringify(configHome)} node ${JSON.stringify(bin)} --select-path`;
  const result = spawnSync('script', ['-qec', command, '/dev/null'], { input: '\r', encoding: 'utf8', timeout: 5000 });
  assert.equal(result.status, 0, result.stderr || result.error?.message);
  const rendered = result.stdout.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '');
  assert.match(rendered, /╭─+╮/);
  assert.match(rendered, /↑\/↓ navigeren\s+Enter openen\s+Esc sluiten/);
  assert.match(rendered, /❯ Test/);
  const cardLines = rendered.split(/\r?\n/).filter((line) => /^│/.test(line));
  const visibleWidths = cardLines.map((line) => Array.from(line).length);
  assert.ok(visibleWidths.every((lineWidth) => lineWidth === visibleWidths[0]), `kaartregels verschillen in breedte: ${visibleWidths.join(', ')}`);
  if (/\x1b\[/.test(result.stdout)) {
    assert.match(result.stdout, /\x1b\[2;36m│\x1b\[0m.*\x1b\[2;36m│\x1b\[0m/);
  }
  assert.ok(result.stdout.includes(`${project}\0`));
});

test('shellscripts behouden subcommands en gebruiken NUL-output voor paden', async () => {
  const bash = await fs.readFile(new URL('../shell/bash.sh', import.meta.url), 'utf8');
  const zsh = await fs.readFile(new URL('../shell/zsh.sh', import.meta.url), 'utf8');
  assert.match(bash, /add\|map\|list\|remove\|edit\|search\|help[\s\S]*update/);
  assert.match(bash, /read -r -d '' target/);
  assert.match(zsh, /read -r -d '' target/);
  assert.match(bash, /builtin cd -- "\$target"/);
  assert.match(zsh, /builtin cd -- "\$target"/);
});
