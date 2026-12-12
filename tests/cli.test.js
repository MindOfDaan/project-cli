import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const exec = promisify(execFile);
const cli = path.resolve('bin/projecten.js');

test('list werkt niet-interactief', async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'projecten-cli-')); t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const env = { ...process.env, XDG_CONFIG_HOME: dir };
  const { stdout } = await exec(process.execPath, [cli, 'list'], { env });
  assert.match(stdout, /Geen projecten/);
});

test('open --select-path geeft alleen een NUL-afgescheiden absoluut pad terug', async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'projecten-open-')); t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const projectDir = path.join(dir, 'project met spaties'); await fs.mkdir(projectDir);
  const configDir = path.join(dir, 'config'); await fs.mkdir(configDir);
  await fs.mkdir(path.join(configDir, 'projecten'));
  await fs.writeFile(path.join(configDir, 'projecten', 'projects.json'), JSON.stringify({ version: 1, projects: [{ id: '1', name: 'Mijn App', path: projectDir }] }));
  const env = { ...process.env, XDG_CONFIG_HOME: configDir };
  const { stdout } = await exec(process.execPath, [cli, 'open', 'Mijn App', '--select-path'], { env });
  assert.equal(stdout, `${projectDir}\0`);
});

test('open weigert gedeeltelijke en niet-bestaande directorykeuzes', async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'projecten-open-invalid-')); t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const missing = path.join(dir, 'missende map');
  const configDir = path.join(dir, 'config'); await fs.mkdir(path.join(configDir, 'projecten'), { recursive: true });
  await fs.writeFile(path.join(configDir, 'projecten', 'projects.json'), JSON.stringify({ version: 1, projects: [{ id: '1', name: 'Een', path: missing }] }));
  const env = { ...process.env, XDG_CONFIG_HOME: configDir };
  await assert.rejects(exec(process.execPath, [cli, 'open', 'Een', '--select-path'], { env }), /bestaat niet meer/);
});

test('map voegt de huidige directory automatisch toe', async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'projecten-map-')); t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const projectDir = path.join(dir, 'test-project'); await fs.mkdir(projectDir);
  const configDir = path.join(dir, 'config');
  const env = { ...process.env, XDG_CONFIG_HOME: configDir };
  await exec(process.execPath, [cli, 'map'], { env, cwd: projectDir });
  await exec(process.execPath, [cli, 'map'], { env, cwd: projectDir }).then(
    () => assert.fail('dubbele directory zou moeten worden geweigerd'),
    (error) => assert.match(error.stderr, /al geregistreerd/)
  );
  const raw = await fs.readFile(path.join(configDir, 'projecten', 'projects.json'), 'utf8');
  const config = JSON.parse(raw);
  assert.equal(config.projects.length, 1);
  assert.equal(config.projects[0].name, 'test-project');
  assert.equal(config.projects[0].path, projectDir);
});

test('open zonder projectnaam wordt geweigerd', async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'projecten-open-empty-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const env = { ...process.env, XDG_CONFIG_HOME: dir };
  await assert.rejects(exec(process.execPath, [cli, 'open'], { env }), /Gebruik: projecten open/);
});

test('favoriet, openen en recent gebruiken projectmetadata', async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'projecten-recent-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const projectDir = path.join(dir, 'Mijn project');
  const configHome = path.join(dir, 'config');
  await fs.mkdir(projectDir);
  await fs.mkdir(path.join(configHome, 'projecten'), { recursive: true });
  const configPath = path.join(configHome, 'projecten', 'projects.json');
  await fs.writeFile(configPath, JSON.stringify({
    version: 1,
    projects: [{ id: 'one', name: 'Mijn project', path: projectDir }]
  }));
  const env = { ...process.env, XDG_CONFIG_HOME: configHome };

  const favorite = await exec(process.execPath, [cli, 'favorite', 'Mijn project'], { env });
  assert.match(favorite.stdout, /toegevoegd aan favorieten/);
  const opened = await exec(process.execPath, [cli, 'open', 'Mijn project', '--select-path'], { env });
  assert.equal(opened.stdout, `${projectDir}\0`);
  const recent = await exec(process.execPath, [cli, 'recent'], { env });
  assert.match(recent.stdout, /Mijn project.*★/);
  assert.match(recent.stdout, new RegExp(projectDir.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));

  const saved = JSON.parse(await fs.readFile(configPath, 'utf8')).projects[0];
  assert.equal(saved.favorite, true);
  assert.ok(saved.lastOpenedAt);
});

test('doctor controleert de configuratie zonder interactieve terminal', async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'projecten-doctor-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const env = { ...process.env, XDG_CONFIG_HOME: dir, SHELL: '/usr/bin/fish' };
  const { stdout } = await exec(process.execPath, [cli, 'doctor'], { env });
  assert.match(stdout, /Configuratie is leesbaar/);
  assert.match(stdout, /Shellintegratie niet gecontroleerd/);
  assert.match(stdout, /Controle afgerond met waarschuwingen/);
});

test('doctor herkent een ontbrekende en een geïnstalleerde Bash-integratie', async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'projecten-doctor-shell-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const home = path.join(dir, 'home');
  await fs.mkdir(home);
  const env = { ...process.env, HOME: home, XDG_CONFIG_HOME: path.join(dir, 'config'), SHELL: '/bin/bash' };
  await assert.rejects(
    exec(process.execPath, [cli, 'doctor'], { env }),
    (error) => error.code === 1 && /projecten install/.test(error.stdout)
  );
  await fs.writeFile(path.join(home, '.bashrc'), '# >>> projecten shell integration >>>\n. /project/shell/bash.sh\n# <<< projecten shell integration <<<\n');
  const { stdout } = await exec(process.execPath, [cli, 'doctor'], { env });
  assert.match(stdout, /Shellintegratie voor bash is geïnstalleerd/);
  assert.match(stdout, /Alles ziet er goed uit/);
});

test('menu weigert gebruik zonder interactieve terminal', async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'projecten-menu-nontty-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const env = { ...process.env, XDG_CONFIG_HOME: dir };
  await assert.rejects(exec(process.execPath, [cli, 'menu'], { env }), /interactieve terminal/);
});
