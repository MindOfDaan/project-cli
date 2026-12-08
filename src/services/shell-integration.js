import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';

const markers = {
  start: '# >>> projecten shell integration >>>',
  end: '# <<< projecten shell integration <<<'
};

export function detectShell(env = process.env) {
  const shell = path.basename(env.SHELL || '');
  if (shell === 'zsh') return 'zsh';
  if (shell === 'bash') return 'bash';
  return 'bash';
}

export async function installShellIntegration(shell, rootDir, env = process.env) {
  const configFile = shell === 'zsh' ? path.join(os.homedir(), '.zshrc') : path.join(os.homedir(), '.bashrc');
  const scriptPath = path.join(rootDir, 'shell', `${shell}.sh`);
  const block = `${markers.start}\nif [ -f "${scriptPath}" ]; then\n  . "${scriptPath}"\nfi\n${markers.end}`;
  let content = '';
  try { content = await fs.readFile(configFile, 'utf8'); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  const regex = new RegExp(`${escapeRegex(markers.start)}[\\s\\S]*?${escapeRegex(markers.end)}\\n?`, 'g');
  content = content.replace(regex, '').trimEnd();
  content = content ? `${content}\n\n${block}\n` : `${block}\n`;
  await fs.writeFile(configFile, content, { mode: 0o644 });
  return configFile;
}

export async function uninstallShellIntegration(shell) {
  const configFile = shell === 'zsh' ? path.join(os.homedir(), '.zshrc') : path.join(os.homedir(), '.bashrc');
  let content;
  try { content = await fs.readFile(configFile, 'utf8'); } catch (error) { if (error.code === 'ENOENT') return configFile; throw error; }
  const regex = new RegExp(`${escapeRegex(markers.start)}[\\s\\S]*?${escapeRegex(markers.end)}\\n?`, 'g');
  await fs.writeFile(configFile, content.replace(regex, '').replace(/\n{3,}/g, '\n\n'), { mode: 0o644 });
  return configFile;
}

function escapeRegex(value) { return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
