import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile, spawn, spawnSync } from 'node:child_process';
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

test('projecten menu opent de gekozen map in de huidige Bash-shell', async (t) => {
  const base = await fs.mkdtemp(path.join(os.tmpdir(), 'projecten-hub-shell-'));
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  const cwd = path.join(base, 'cwd');
  const project = path.join(base, 'gekozen project');
  const home = path.join(base, 'home');
  const configHome = path.join(base, 'config');
  const binDir = path.join(base, 'bin');
  await Promise.all([
    fs.mkdir(cwd), fs.mkdir(project), fs.mkdir(home),
    fs.mkdir(path.join(configHome, 'projecten'), { recursive: true }), fs.mkdir(binDir)
  ]);
  await fs.writeFile(path.join(configHome, 'projecten', 'projects.json'), JSON.stringify({
    version: 1,
    projects: [{ id: 'one', name: 'Gekozen', path: project }]
  }));
  const bin = path.resolve('bin/projecten.js');
  const commandPath = path.join(binDir, 'projecten');
  const quote = (value) => `'${value.replace(/'/g, `'\\''`)}'`;
  await fs.writeFile(commandPath, `#!/bin/sh\nexec ${quote(process.execPath)} ${quote(bin)} "$@"\n`);
  await fs.chmod(commandPath, 0o755);
  const shellScript = path.resolve('shell/bash.sh');
  const bashCommand = `. ${quote(shellScript)}\ncd "$TEST_CWD"\nprojecten menu\nprintf 'FINAL_PWD=%s\\n' "$PWD"`;
  const command = `bash -c ${quote(bashCommand)}`;
  const env = {
    ...process.env,
    HOME: home,
    SHELL: '/bin/bash',
    XDG_CONFIG_HOME: configHome,
    PATH: `${binDir}:${process.env.PATH}`,
    TEST_CWD: cwd
  };
  const child = spawn('script', ['-qec', command, '/dev/null'], { env });
  let stdout = '';
  let stderr = '';
  child.stdout.setEncoding('utf8').on('data', (chunk) => { stdout += chunk; });
  child.stderr.setEncoding('utf8').on('data', (chunk) => { stderr += chunk; });
  const result = await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      child.kill('SIGKILL');
      reject(new Error(`PTY-menu time-out. stdout: ${stdout}\nstderr: ${stderr}`));
    }, 10000);
    child.on('error', reject);
    child.on('close', (status) => {
      clearTimeout(timeout);
      resolve({ status, stdout, stderr });
    });
    setTimeout(() => child.stdin.write('\r'), 300);
    setTimeout(() => child.stdin.write('\r'), 700);
  });
  assert.equal(result.status, 0, result.stdout || result.stderr);
  assert.match(result.stdout, /PROJECTEN WORKSPACE/);
  assert.match(result.stdout, /Project openen/);
  assert.match(result.stdout, new RegExp(`FINAL_PWD=${project.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`));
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
    projects: [{ id: 'one', name: 'Test', path: project, category: 'Tools', description: 'Mijn omschrijving' }]
  }));
  const bin = path.resolve('bin/projecten.js');
  const command = `env XDG_CONFIG_HOME=${JSON.stringify(configHome)} node ${JSON.stringify(bin)} --select-path`;
  const result = spawnSync('script', ['-qec', command, '/dev/null'], { input: '\r', encoding: 'utf8', timeout: 5000 });
  assert.equal(result.status, 0, result.stderr || result.error?.message);
  const rendered = result.stdout.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '');
  assert.match(rendered, /╭─+╮/);
  assert.match(rendered, /↑\/↓ navigeren\s+Enter openen\s+Esc sluiten/);
  assert.match(rendered, /❯ Test/);
  assert.match(rendered, /\[Tools\].*Mijn omschrijving/);
  const cardLines = rendered.split(/\r?\n/).filter((line) => /^│/.test(line));
  const visibleWidths = cardLines.map((line) => Array.from(line).length);
  assert.ok(visibleWidths.every((lineWidth) => lineWidth === visibleWidths[0]), `kaartregels verschillen in breedte: ${visibleWidths.join(', ')}`);
  if (/\x1b\[/.test(result.stdout)) {
    assert.match(result.stdout, /\x1b\[2;36m│\x1b\[0m.*\x1b\[2;36m│\x1b\[0m/);
  }
  assert.ok(result.stdout.includes(`${project}\0`));
});

test('TTY-menu kan een favoriet toggelen met de stertoets', async (t) => {
  const base = await fs.mkdtemp(path.join(os.tmpdir(), 'projecten-favorite-pty-'));
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  const project = path.join(base, 'project');
  const configHome = path.join(base, 'config');
  await fs.mkdir(project);
  await fs.mkdir(path.join(configHome, 'projecten'), { recursive: true });
  const configPath = path.join(configHome, 'projecten', 'projects.json');
  await fs.writeFile(configPath, JSON.stringify({
    version: 1,
    projects: [{ id: 'one', name: 'Test', path: project }]
  }));
  const bin = path.resolve('bin/projecten.js');
  const command = `env XDG_CONFIG_HOME=${JSON.stringify(configHome)} node ${JSON.stringify(bin)} --select-path`;
  const result = spawnSync('script', ['-qec', command, '/dev/null'], { input: '*\r', encoding: 'utf8', timeout: 5000 });
  assert.equal(result.status, 0, result.stderr || result.error?.message);
  assert.ok(result.stdout.includes(`${project}\0`));
  const config = JSON.parse(await fs.readFile(configPath, 'utf8'));
  assert.equal(config.projects[0].favorite, true);
  assert.ok(config.projects[0].lastOpenedAt);
});

test('TTY-menu filtert tijdens typen en opent de resterende match', async (t) => {
  const base = await fs.mkdtemp(path.join(os.tmpdir(), 'projecten-filter-'));
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  const firstPath = path.join(base, 'Alpha');
  const targetPath = path.join(base, 'Only Filter Match');
  const configHome = path.join(base, 'config');
  await Promise.all([fs.mkdir(firstPath), fs.mkdir(targetPath), fs.mkdir(path.join(configHome, 'projecten'), { recursive: true })]);
  await fs.writeFile(path.join(configHome, 'projecten', 'projects.json'), JSON.stringify({
    version: 1,
    projects: [
      { id: 'one', name: 'Alpha', path: firstPath },
      { id: 'two', name: 'Only Filter Match', path: targetPath }
    ]
  }));
  const bin = path.resolve('bin/projecten.js');
  const command = `env XDG_CONFIG_HOME=${JSON.stringify(configHome)} node ${JSON.stringify(bin)} --select-path`;
  const result = spawnSync('script', ['-qec', command, '/dev/null'], { input: 'Filter Match\r', encoding: 'utf8', timeout: 5000 });
  assert.equal(result.status, 0, result.stderr || result.error?.message);
  assert.ok(result.stdout.includes(`${targetPath}\0`), result.stdout);
  const config = JSON.parse(await fs.readFile(path.join(configHome, 'projecten', 'projects.json'), 'utf8'));
  assert.ok(config.projects.find((project) => project.id === 'two').lastOpenedAt);
  assert.equal(config.projects.find((project) => project.id === 'one').lastOpenedAt, undefined);
});

test('shellscripts behouden subcommands en gebruiken NUL-output voor paden', async () => {
  const bash = await fs.readFile(new URL('../shell/bash.sh', import.meta.url), 'utf8');
  const zsh = await fs.readFile(new URL('../shell/zsh.sh', import.meta.url), 'utf8');
  assert.match(bash, /add\|map\|favorite\|recent\|list\|remove\|edit\|search\|doctor[\s\S]*update/);
  assert.match(bash, /menu\)[\s\S]*--select-path-fd=3/);
  assert.match(zsh, /menu\)[\s\S]*--select-path-fd=3/);
  assert.match(bash, /read -r -d '' target/);
  assert.match(zsh, /read -r -d '' target/);
  assert.match(bash, /builtin cd -- "\$target"/);
  assert.match(zsh, /builtin cd -- "\$target"/);
});
