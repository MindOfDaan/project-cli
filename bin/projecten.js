#!/usr/bin/env node
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { run } from '../src/cli.js';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

try {
  const status = await run(process.argv.slice(2), rootDir);
  process.exitCode = status || 0;
} catch (error) {
  if (error?.name === 'ExitPromptError') console.error('\nAfgebroken.');
  else console.error(`✗ ${error?.message || error}`);
  process.exitCode = 1;
}
