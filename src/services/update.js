import fs from 'node:fs/promises';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { getConfigPath } from '../config/defaults.js';

const execFileAsync = promisify(execFile);
const REPOSITORY = 'MindOfDaan/project-cli';
const VERSION_URL = `https://raw.githubusercontent.com/${REPOSITORY}/master/package.json`;
const REQUEST_TIMEOUT_MS = 1200;
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

export function compareVersions(left, right) {
  const a = left.split('.').map(Number);
  const b = right.split('.').map(Number);
  for (let index = 0; index < Math.max(a.length, b.length); index += 1) {
    const difference = (a[index] || 0) - (b[index] || 0);
    if (difference) return Math.sign(difference);
  }
  return 0;
}

export async function getLatestVersion({ fetchImpl = fetch, timeout = REQUEST_TIMEOUT_MS } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetchImpl(VERSION_URL, {
      headers: { accept: 'application/vnd.github+json' },
      signal: controller.signal
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const manifest = await response.json();
    if (!manifest || typeof manifest.version !== 'string' || !/^\d+\.\d+\.\d+$/.test(manifest.version)) {
      throw new Error('Ongeldig versienummer ontvangen.');
    }
    return manifest.version;
  } finally {
    clearTimeout(timer);
  }
}

export async function checkForUpdate(currentVersion, options) {
  const latestVersion = await getLatestVersion(options);
  return {
    currentVersion,
    latestVersion,
    updateAvailable: compareVersions(latestVersion, currentVersion) > 0
  };
}

export async function checkForUpdateCached(currentVersion, { now = Date.now(), ...options } = {}) {
  const cachePath = path.join(path.dirname(getConfigPath()), 'update-check.json');
  try {
    const cache = JSON.parse(await fs.readFile(cachePath, 'utf8'));
    if (now - cache.checkedAt < CACHE_TTL_MS && typeof cache.latestVersion === 'string') {
      return {
        currentVersion,
        latestVersion: cache.latestVersion,
        updateAvailable: compareVersions(cache.latestVersion, currentVersion) > 0
      };
    }
  } catch {}

  const result = await checkForUpdate(currentVersion, options);
  await fs.mkdir(path.dirname(cachePath), { recursive: true });
  const temporary = `${cachePath}.tmp-${process.pid}`;
  await fs.writeFile(temporary, JSON.stringify({ checkedAt: now, latestVersion: result.latestVersion }), { mode: 0o600 });
  await fs.rename(temporary, cachePath);
  return result;
}

export async function updateFromGitHub(rootDir, {
  confirmUpdate,
  output = console.error,
  expectedRemote = `https://github.com/${REPOSITORY}.git`
} = {}) {
  const status = await execFileAsync('git', ['status', '--porcelain'], { cwd: rootDir });
  if (status.stdout.trim()) {
    throw new Error('Update afgebroken: er zijn lokale wijzigingen. Bewaar of commit die eerst.');
  }
  const branch = await execFileAsync('git', ['branch', '--show-current'], { cwd: rootDir });
  if (branch.stdout.trim() !== 'master') throw new Error('Update afgebroken: checkout de master-branch voordat je bijwerkt.');
  const remote = await execFileAsync('git', ['remote', 'get-url', 'origin'], { cwd: rootDir });
  if (normalizeRemote(remote.stdout) !== normalizeRemote(expectedRemote)) {
    throw new Error(`Update afgebroken: origin is niet de vertrouwde repository ${REPOSITORY}.`);
  }

  const confirmation = confirmUpdate || (async () => false);
  if (!await confirmation()) {
    output('Update afgebroken.');
    return false;
  }

  await execFileAsync('git', ['pull', '--ff-only', 'origin', 'master'], { cwd: rootDir });
  await execFileAsync('npm', ['install'], { cwd: rootDir });
  output('Projecten is bijgewerkt. Start de CLI opnieuw om de nieuwe versie te gebruiken.');
  return true;
}

function normalizeRemote(value) {
  return value.trim().replace(/^git@github\.com:/, 'https://github.com/').replace(/\.git$/, '').replace(/\/$/, '').toLowerCase();
}

export async function readInstalledVersion(rootDir) {
  const manifest = JSON.parse(await fs.readFile(path.join(rootDir, 'package.json'), 'utf8'));
  if (typeof manifest.version !== 'string') throw new Error('package.json bevat geen versienummer.');
  return manifest.version;
}
