import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { installShellIntegration, uninstallShellIntegration } from '../src/services/shell-integration.js';

test('shellintegratie is idempotent en wordt verwijderd', async (t) => {
  const home = await fs.mkdtemp(path.join(os.tmpdir(), 'projecten-home-'));
  t.after(() => fs.rm(home, { recursive: true, force: true }));
  const originalHome = process.env.HOME;
  process.env.HOME = home;
  t.after(() => { process.env.HOME = originalHome; });
  const rc = path.join(home, '.bashrc');
  await fs.writeFile(rc, 'export TEST_KEEP=yes\n');
  await installShellIntegration('bash', '/srv/apps/project-cli');
  await installShellIntegration('bash', '/srv/apps/project-cli');
  const content = await fs.readFile(rc, 'utf8');
  assert.equal((content.match(/projecten shell integration/g) || []).length, 2);
  assert.match(content, /export TEST_KEEP=yes/);
  await uninstallShellIntegration('bash');
  const cleaned = await fs.readFile(rc, 'utf8');
  assert.doesNotMatch(cleaned, /projecten shell integration/);
  assert.match(cleaned, /export TEST_KEEP=yes/);
});

test('bashfunctie stuurt subcommands niet naar cd', async () => {
  const bash = await fs.readFile(new URL('../shell/bash.sh', import.meta.url), 'utf8');
  assert.match(bash, /add\|map\|list\|remove\|edit\|search\|open\|help/);
  assert.match(bash, /command projecten "\$@"/);
  assert.match(bash, /--list-menu-lines/);
  assert.match(bash, /builtin cd -- "\$\{paths\[\$selected_index\]\}"/);
  assert.match(bash, /select choice in/);
  assert.doesNotMatch(bash, /target_file=.*mktemp/);
});
