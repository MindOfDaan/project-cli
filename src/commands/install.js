import { confirm } from '@inquirer/prompts';
import fs from 'node:fs/promises';
import path from 'node:path';
import { detectShell, installShellIntegration } from '../services/shell-integration.js';

export async function installCommand(rootDir) {
  const major = Number(process.versions.node.split('.')[0]);
  if (major < 20) throw new Error(`Node.js 20 of hoger vereist; gevonden: ${process.versions.node}`);
  await fs.access(path.join(rootDir, 'node_modules', '@inquirer', 'prompts'));
  const shell = detectShell();
  const configFile = await installShellIntegration(shell, rootDir);
  console.error(`✓ Shellintegratie geïnstalleerd in ${configFile} (${shell}).`);
  console.error(`Laad opnieuw: source ${configFile}`);
}

export async function uninstallCommand(rootDir, env = process.env) {
  const shell = detectShell(env);
  const { uninstallShellIntegration } = await import('../services/shell-integration.js');
  const configFile = await uninstallShellIntegration(shell);
  console.error(`✓ Projecten-integratie verwijderd uit ${configFile}.`);
  console.error('Herstart je terminal of laad het shellconfiguratiebestand opnieuw.');
}
