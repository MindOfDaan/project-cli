import fs from 'node:fs/promises';
import { getConfigPath } from '../config/defaults.js';
import { detectShell, getShellIntegrationStatus } from '../services/shell-integration.js';

export async function doctorCommand(rootDir, store, env = process.env) {
  let failed = false;
  let warnings = 0;
  const report = (status, message, fail = false) => {
    console.log(`${status} ${message}`);
    if (fail) failed = true;
    if (status === '!') warnings += 1;
  };

  const [major] = process.versions.node.split('.').map(Number);
  report(major >= 20 ? '✓' : '✗', `Node.js ${process.versions.node}${major >= 20 ? '' : ' — versie 20 of hoger is vereist'}`, major < 20);

  const configPath = getConfigPath(env);
  let projects;
  try {
    const config = await store.load();
    projects = config.projects;
    await fs.access(configPath);
    report('✓', `Configuratie is leesbaar (${configPath})`);
    report('✓', `${projects.length} ${projects.length === 1 ? 'project' : 'projecten'} geregistreerd`);
  } catch (error) {
    report('✗', `Configuratie controleren: ${error.message}`, true);
  }

  if (projects) {
    for (const project of projects) {
      try {
        const stat = await fs.stat(project.path);
        if (!stat.isDirectory()) throw new Error('pad is geen map');
      } catch {
        report('!', `Projectmap ontbreekt of is niet toegankelijk: ${project.name} (${project.path})`, true);
      }
    }
  }

  const shell = detectShell(env);
  if (!shell) {
    report('!', 'Shellintegratie niet gecontroleerd: alleen Bash en Zsh worden ondersteund.');
  } else {
    try {
      const integration = await getShellIntegrationStatus(shell, rootDir, env);
      if (!integration.scriptExists) {
        report('✗', `Shellscript ontbreekt: ${integration.scriptPath}`, true);
      } else if (!integration.configured) {
        report('!', `Shellintegratie voor ${shell} staat niet in ${integration.configFile}. Voer 'projecten install' uit.`, true);
      } else {
        report('✓', `Shellintegratie voor ${shell} is geïnstalleerd (${integration.configFile})`);
      }
    } catch (error) {
      report('✗', `Shellintegratie controleren: ${error.message}`, true);
    }
  }

  if (failed) console.log('\nEr zijn aandachtspunten gevonden. Los deze op en voer daarna opnieuw `projecten doctor` uit.');
  else if (warnings) console.log('\nControle afgerond met waarschuwingen.');
  else console.log('\nAlles ziet er goed uit.');
  return failed ? 1 : 0;
}
