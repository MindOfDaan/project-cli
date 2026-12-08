import { ProjectStore } from './services/project-store.js';
import { addCommand } from './commands/add.js';
import { menuCommand } from './commands/menu.js';
import { listCommand } from './commands/list.js';
import { removeCommand } from './commands/remove.js';
import { editCommand } from './commands/edit.js';
import { searchCommand } from './commands/search.js';
import { installCommand, uninstallCommand } from './commands/install.js';

export async function run(argv, rootDir) {
  const selectPath = argv.includes('--select-path');
  const listMenuLines = argv.includes('--list-menu-lines');
  const args = argv.filter((arg) => arg !== '--select-path' && arg !== '--list-menu-lines');
  const command = args[0];
  const store = new ProjectStore();

  if (command === 'help' || command === '--help' || command === '-h') { printHelp(); return 0; }
  if (command === 'version' || command === '--version') { console.log('projecten 1.0.0'); return 0; }
  if (command === 'install') { await installCommand(rootDir); return 0; }
  if (command === 'uninstall') { await uninstallCommand(rootDir); return 0; }

  const config = await store.load();
  const projects = config.projects;
  if (listMenuLines) {
    for (const project of projects) process.stdout.write(`${project.name}\t${project.path}\n`);
    return 0;
  }
  if (!command) { await menuCommand(projects, selectPath); return 0; }
  if (command === 'add') { await addCommand(store); return 0; }
  if (command === 'map') {
    const fs = await import('node:fs/promises');
    const path = await import('node:path');
    const projectPath = await fs.realpath(process.cwd());
    const stat = await fs.stat(projectPath);
    if (!stat.isDirectory()) throw new Error(`Pad is geen directory: ${projectPath}`);
    const name = path.basename(projectPath);
    if (projects.some((item) => item.path === projectPath)) {
      throw new Error(`Deze directory is al geregistreerd: ${projectPath}`);
    }
    if (projects.some((item) => item.name.toLowerCase() === name.toLowerCase())) {
      throw new Error(`Deze projectnaam bestaat al: ${name}`);
    }
    await store.add({ name, path: projectPath, description: '', category: '' });
    console.error(`✓ Project '${name}' toegevoegd: ${projectPath}`);
    return 0;
  }
  if (command === 'list') { listCommand(projects); return 0; }
  if (command === 'search') { searchCommand(projects, args.slice(1).join(' ')); return 0; }
  if (command === 'remove') { await removeCommand(store, projects); return 0; }
  if (command === 'edit') { await editCommand(store, projects); return 0; }
  if (command === 'open') {
    const term = args.slice(1).join(' ').trim().toLowerCase();
    const exact = projects.find((item) => item.name.toLowerCase() === term);
    const matches = exact ? [exact] : projects.filter((item) =>
      item.name.toLowerCase().includes(term) ||
      item.path.toLowerCase().includes(term)
    );
    if (!term || matches.length === 0) throw new Error(`Project niet gevonden: ${args.slice(1).join(' ')}`);
    if (matches.length > 1) throw new Error(`Meerdere projecten gevonden voor '${args.slice(1).join(' ')}'. Gebruik een volledigere naam.`);
    const project = matches[0];
    try {
      const stat = await (await import('node:fs/promises')).stat(project.path);
      if (!stat.isDirectory()) throw new Error();
    } catch {
      throw new Error(`Opgeslagen directory bestaat niet meer: ${project.path}`);
    }
    if (selectPath) process.stdout.write(project.path + '\n'); else console.log(project.path);
    return 0;
  }
  throw new Error(`Onbekend commando: ${command}`);
}

function printHelp() {
  console.log(`Projecten — centrale project launcher

Gebruik:
  projecten             Interactief projectmenu
  projecten add         Project toevoegen
  projecten map         Huidige directory als project toevoegen
  projecten list        Alle projecten tonen
  projecten remove      Projectregistratie verwijderen
  projecten edit        Projectmetadata wijzigen
  projecten search <term> Projecten zoeken
  projecten open <naam> Project direct openen
  projecten install     Shellintegratie installeren
  projecten uninstall   Shellintegratie verwijderen
  projecten help        Deze hulp tonen
  projecten version     Versie tonen

Shellintegratie wijzigt de huidige directory; gebruik de installatiecommissie.`);
}
