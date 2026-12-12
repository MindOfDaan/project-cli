import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';

const markers = {
  start: '# >>> projecten shell integration >>>',
  end: '# <<< projecten shell integration <<<'
};

export async function getShellIntegrationStatus(shell, rootDir, env = process.env) {
  if (!['bash', 'zsh'].includes(shell)) return { supported: false };
  const home = env.HOME || env.USERPROFILE || os.homedir();
  const configFile = shell === 'zsh' ? path.join(home, '.zshrc') : path.join(home, '.bashrc');
  const scriptPath = path.join(rootDir, 'shell', `${shell}.sh`);
  let config = '';
  try { config = await fs.readFile(configFile, 'utf8'); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  let scriptExists = true;
  try { await fs.access(scriptPath); }
  catch { scriptExists = false; }
  return {
    supported: true,
    configFile,
    scriptPath,
    configured: config.includes(markers.start) && config.includes(markers.end),
    scriptExists
  };
}

export function detectShell(env = process.env) {
  const shell = path.basename(env.SHELL || '');
  if (shell === 'zsh') return 'zsh';
  if (shell === 'bash') return 'bash';
  return null;
}

export async function installShellIntegration(shell, rootDir, env = process.env) {
  const configFile = shell === 'zsh' ? path.join(os.homedir(), '.zshrc') : path.join(os.homedir(), '.bashrc');
  const scriptPath = path.join(rootDir, 'shell', `${shell}.sh`);
  const block = `${markers.start}\nif [ -f ${shellQuote(scriptPath)} ]; then\n  . ${shellQuote(scriptPath)}\nfi\n${markers.end}`;
  let content = '';
  try { content = await fs.readFile(configFile, 'utf8'); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  const regex = new RegExp(`${escapeRegex(markers.start)}[\\s\\S]*?${escapeRegex(markers.end)}\\n?`, 'g');
  content = content.replace(regex, '').trimEnd();
  content = content ? `${content}\n\n${block}\n` : `${block}\n`;
  await writeConfig(configFile, content);
  return configFile;
}

export async function uninstallShellIntegration(shell) {
  const configFile = shell === 'zsh' ? path.join(os.homedir(), '.zshrc') : path.join(os.homedir(), '.bashrc');
  let content;
  try { content = await fs.readFile(configFile, 'utf8'); } catch (error) { if (error.code === 'ENOENT') return configFile; throw error; }
  const regex = new RegExp(`${escapeRegex(markers.start)}[\\s\\S]*?${escapeRegex(markers.end)}\\n?`, 'g');
  await writeConfig(configFile, content.replace(regex, '').replace(/\n{3,}/g, '\n\n'));
  return configFile;
}

function escapeRegex(value) { return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

function shellQuote(value) { return `'${value.replace(/'/g, `'\\''`)}'`; }

async function writeConfig(configFile, content) {
  let mode = 0o644;
  try {
    const stat = await fs.stat(configFile);
    mode = stat.mode & 0o777;
    const backupPath = `${configFile}.projecten.bak-${Date.now()}-${process.pid}`;
    await fs.copyFile(configFile, backupPath, fs.constants.COPYFILE_EXCL);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  const temporary = `${configFile}.projecten.tmp-${process.pid}`;
  try {
    await fs.writeFile(temporary, content, { mode });
    await fs.rename(temporary, configFile);
  } catch (error) {
    await fs.rm(temporary, { force: true });
    throw error;
  }
}
