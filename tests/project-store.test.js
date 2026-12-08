import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { ProjectStore } from '../src/services/project-store.js';

async function fixture(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'projecten-test-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  return { dir, projectDir: path.join(dir, 'project with spaces'), config: path.join(dir, 'projects.json') };
}

test('maakt configuratie aan en voegt project toe', async (t) => {
  const f = await fixture(t); await fs.mkdir(f.projectDir);
  const store = new ProjectStore(f.config);
  const loaded = await store.load(); assert.equal(loaded.projects.length, 0);
  await store.add({ name: 'Test', path: f.projectDir, description: 'Demo', category: 'Tools' });
  const reloaded = await store.load(); assert.equal(reloaded.projects.length, 1);
  assert.equal(reloaded.projects[0].path, f.projectDir);
  assert.ok(reloaded.projects[0].id);
});

test('weigert dubbel pad, bewerkt en verwijdert', async (t) => {
  const f = await fixture(t); await fs.mkdir(f.projectDir);
  const store = new ProjectStore(f.config);
  const project = await store.add({ name: 'Een', path: f.projectDir });
  await assert.rejects(store.add({ name: 'Twee', path: f.projectDir }), /al geregistreerd/);
  await store.update(project.id, { name: 'Gewijzigd' });
  assert.equal((await store.load()).projects[0].name, 'Gewijzigd');
  await store.remove(project.id);
  assert.equal((await store.load()).projects.length, 0);
  assert.equal((await fs.stat(f.projectDir)).isDirectory(), true);
});

test('beschadigde JSON geeft fout en overschrijft niet', async (t) => {
  const f = await fixture(t); await fs.mkdir(path.dirname(f.config), { recursive: true });
  await fs.writeFile(f.config, '{broken');
  const store = new ProjectStore(f.config);
  await assert.rejects(store.load(), /ongeldig/);
  assert.equal(await fs.readFile(f.config, 'utf8'), '{broken');
});

test('ongeldige projectvelden en relatieve paden worden geweigerd', async (t) => {
  const f = await fixture(t);
  await fs.mkdir(path.dirname(f.config), { recursive: true });
  await fs.writeFile(f.config, JSON.stringify({
    version: 1,
    projects: [{ id: '1', name: 'Test', path: 'relatief/pad' }]
  }));
  await assert.rejects(new ProjectStore(f.config).load(), /absoluut/);
});
