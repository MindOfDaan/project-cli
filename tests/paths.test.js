import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { normalizeProjectPath, validateDirectory } from '../src/utils/paths.js';

test('absolute, relatieve en pad met spaties worden verwerkt', async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'projecten-path-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const withSpaces = path.join(dir, 'mijn project');
  await fs.mkdir(withSpaces);
  assert.equal(normalizeProjectPath(withSpaces), withSpaces);
  assert.equal(await validateDirectory('mijn project', dir), withSpaces);
});

test('niet-bestaand pad en bestand worden geweigerd', async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'projecten-invalid-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  await assert.rejects(validateDirectory(path.join(dir, 'mist'), dir), /bestaat niet/);
  const file = path.join(dir, 'bestand.txt'); await fs.writeFile(file, 'x');
  await assert.rejects(validateDirectory(file, dir), /geen directory/);
});

test('normaliseert symlinks naar het canonieke projectpad en weigert control-tekens', async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'projecten-realpath-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const actual = path.join(dir, 'actual');
  const link = path.join(dir, 'link');
  await fs.mkdir(actual);
  await fs.symlink(actual, link);
  assert.equal(await validateDirectory(link), actual);
  await assert.rejects(validateDirectory(`${actual}\n`), /control-tekens/);
});
