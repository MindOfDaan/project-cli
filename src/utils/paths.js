import path from 'node:path';
import fs from 'node:fs/promises';

export function normalizeProjectPath(value, cwd = process.cwd()) {
  if (!value || typeof value !== 'string') throw new Error('Voer een geldig projectpad in.');
  if (/[\u0000-\u001f\u007f]/.test(value)) throw new Error('Projectpaden mogen geen control-tekens bevatten.');
  const trimmed = value.trim();
  const expanded = trimmed.replace(/^~(?=$|[\\/])/, process.env.HOME || '');
  return path.resolve(cwd, expanded);
}

export async function validateDirectory(value, cwd = process.cwd()) {
  const absolute = normalizeProjectPath(value, cwd);
  let stat;
  try { stat = await fs.stat(absolute); } catch (error) {
    if (error.code === 'ENOENT') throw new Error(`Pad bestaat niet: ${absolute}`);
    throw error;
  }
  if (!stat.isDirectory()) throw new Error(`Pad is geen directory: ${absolute}`);
  return fs.realpath(absolute);
}
