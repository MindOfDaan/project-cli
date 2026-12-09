import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { compareVersions, checkForUpdate, checkForUpdateCached, updateFromGitHub } from '../src/services/update.js';

const exec = promisify(execFile);

test('vergelijkt semver-versies numeriek', () => {
  assert.equal(compareVersions('1.10.0', '1.9.9'), 1);
  assert.equal(compareVersions('1.2.0', '1.2'), 0);
  assert.equal(compareVersions('1.1.9', '1.2.0'), -1);
});

test('haalt een geldige nieuwste versie op en detecteert updates', async () => {
  const result = await checkForUpdate('1.0.0', {
    fetchImpl: async () => ({ ok: true, json: async () => ({ version: '1.1.0' }) })
  });
  assert.deepEqual(result, { currentVersion: '1.0.0', latestVersion: '1.1.0', updateAvailable: true });
  await assert.rejects(checkForUpdate('1.0.0', {
    fetchImpl: async () => ({ ok: true, json: async () => ({ version: 'latest' }) })
  }), /Ongeldig versienummer/);
});

test('cached check gebruikt een geldige cache zonder netwerkverzoek', async (t) => {
  const configHome = await fs.mkdtemp(path.join(os.tmpdir(), 'projecten-update-cache-'));
  t.after(() => fs.rm(configHome, { recursive: true, force: true }));
  const original = process.env.XDG_CONFIG_HOME;
  process.env.XDG_CONFIG_HOME = configHome;
  t.after(() => { if (original === undefined) delete process.env.XDG_CONFIG_HOME; else process.env.XDG_CONFIG_HOME = original; });
  let requests = 0;
  const options = { fetchImpl: async () => { requests += 1; return { ok: true, json: async () => ({ version: '2.0.0' }) }; } };
  await checkForUpdateCached('1.0.0', { now: 100000, ...options });
  await checkForUpdateCached('1.0.0', { now: 100001, ...options });
  assert.equal(requests, 1);
});

test('weigert updates van checkouts met lokale wijzigingen en respecteert annuleren', async (t) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'projecten-update-git-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  await exec('git', ['init', '-b', 'master'], { cwd: root });
  await exec('git', ['config', 'user.email', 'test@example.invalid'], { cwd: root });
  await exec('git', ['config', 'user.name', 'Test'], { cwd: root });
  await exec('git', ['remote', 'add', 'origin', 'https://github.com/MindOfDaan/project-cli.git'], { cwd: root });
  await fs.writeFile(path.join(root, 'file.txt'), 'original\n');
  await exec('git', ['add', 'file.txt'], { cwd: root });
  await exec('git', ['commit', '-m', 'initial'], { cwd: root });
  await fs.writeFile(path.join(root, 'file.txt'), 'local change\n');
  await assert.rejects(updateFromGitHub(root, { confirmUpdate: async () => true }), /lokale wijzigingen/);
  await fs.writeFile(path.join(root, 'file.txt'), 'original\n');
  const messages = [];
  assert.equal(await updateFromGitHub(root, { confirmUpdate: async () => false, output: (message) => messages.push(message) }), false);
  assert.deepEqual(messages, ['Update afgebroken.']);
});

test('update kan een fast-forward uitvoeren en dependencies herstellen', async (t) => {
  const base = await fs.mkdtemp(path.join(os.tmpdir(), 'projecten-update-fast-forward-'));
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  const remote = path.join(base, 'remote.git');
  const seed = path.join(base, 'seed');
  const checkout = path.join(base, 'checkout');
  await fs.mkdir(seed); await fs.mkdir(checkout);
  await exec('git', ['init', '--bare', '-b', 'master', remote]);
  for (const repo of [seed, checkout]) {
    await exec('git', ['init', '-b', 'master'], { cwd: repo });
  await exec('git', ['config', 'user.email', 'test@example.invalid'], { cwd: repo });
  await exec('git', ['config', 'user.name', 'Test'], { cwd: repo });
  }
  await fs.writeFile(path.join(seed, 'package.json'), JSON.stringify({ name: 'update-test', version: '1.0.0' }));
  await fs.writeFile(path.join(seed, 'release.txt'), 'v1\n');
  await exec('git', ['add', '.'], { cwd: seed });
  await exec('git', ['commit', '-m', 'v1'], { cwd: seed });
  await exec('git', ['remote', 'add', 'origin', remote], { cwd: seed });
  await exec('git', ['push', '-u', 'origin', 'master'], { cwd: seed });
  await exec('git', ['remote', 'add', 'origin', remote], { cwd: checkout });
  await exec('git', ['config', 'user.email', 'test@example.invalid'], { cwd: checkout });
  await exec('git', ['config', 'user.name', 'Test'], { cwd: checkout });
  await exec('git', ['fetch', 'origin'], { cwd: checkout });
  await exec('git', ['reset', '--hard', 'origin/master'], { cwd: checkout });
  await fs.writeFile(path.join(seed, 'release.txt'), 'v2\n');
  await exec('git', ['commit', '-am', 'v2'], { cwd: seed });
  await exec('git', ['push', 'origin', 'master'], { cwd: seed });
  const nodeBin = process.execPath;
  const npmPath = process.env.npm_execpath;
  if (!npmPath) return t.skip('npm_execpath ontbreekt');
  const npmShimDir = path.join(base, 'bin'); await fs.mkdir(npmShimDir);
  const npmShim = path.join(npmShimDir, 'npm');
  await fs.writeFile(npmShim, `#!/bin/sh\nexec "${nodeBin}" "${npmPath}" "$@"\n`);
  await fs.chmod(npmShim, 0o755);
  const originalPath = process.env.PATH;
  process.env.PATH = `${npmShimDir}:${originalPath}`;
  t.after(() => { process.env.PATH = originalPath; });
  assert.equal(await updateFromGitHub(checkout, { confirmUpdate: async () => true, output: () => {}, expectedRemote: remote }), true);
  assert.equal(await fs.readFile(path.join(checkout, 'release.txt'), 'utf8'), 'v2\n');
});
