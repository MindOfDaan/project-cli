import { ProjectStore } from './services/project-store.js';
import { addCommand } from './commands/add.js';
import { menuCommand } from './commands/menu.js';
import { listCommand } from './commands/list.js';
import { removeCommand } from './commands/remove.js';
import { editCommand } from './commands/edit.js';
import { searchCommand } from './commands/search.js';
import { installCommand, uninstallCommand } from './commands/install.js';
import { confirm } from '@inquirer/prompts';
import { checkForUpdate, checkForUpdateCached, readInstalledVersion, updateFromGitHub } from './services/update.js';
import { doctorCommand } from './commands/doctor.js';
import { recentCommand } from './commands/recent.js';
import { hubCommand } from './commands/hub.js';
import { writeSync } from 'node:fs';

export async function run(argv, rootDir) {
  const selectPathFd = argv.includes('--select-path-fd=3');
  const selectPath = argv.includes('--select-path') || selectPathFd;
  const args = argv.filter((arg) => arg !== '--select-path' && arg !== '--select-path-fd=3');
  const pathOutput = selectPathFd ? { write: (value) => writeSync(3, value) } : process.stdout;
  const command = args[0];
  const store = new ProjectStore();

  if (command === 'help' || command === '--help' || command === '-h') { printHelp(); return 0; }
  if (command === 'version' || command === '--version') {
    console.log(`projecten ${await readInstalledVersion(rootDir)}`);
    if (process.stdin.isTTY) await printUpdateNotice(rootDir);
    return 0;
  }
  if (command === 'install') { await installCommand(rootDir); return 0; }
  if (command === 'uninstall') { await uninstallCommand(rootDir); return 0; }
  if (command === 'doctor') return doctorCommand(rootDir, store);
  if (command === 'update') {
    const currentVersion = await readInstalledVersion(rootDir);
    let update;
    try { update = await checkForUpdate(currentVersion); }
    catch (error) { throw new Error(`Updatecontrole mislukt: ${error.message}`); }
    if (!update.updateAvailable) {
      console.error(`Je gebruikt al de nieuwste versie (${currentVersion}).`);
      return 0;
    }
    console.error(`Update beschikbaar: ${currentVersion} → ${update.latestVersion}`);
    await updateFromGitHub(rootDir, {
      confirmUpdate: () => confirm({ message: 'Nu downloaden en installeren?', default: false })
    });
    return 0;
  }

  if (process.stdin.isTTY) await printUpdateNotice(rootDir);

  const config = await store.load();
  const projects = config.projects;
  if (command === 'menu') return hubCommand(rootDir, store, pathOutput);
  if (!command) { await menuCommand(projects, selectPath, store, pathOutput); return 0; }
  if (command === 'add') { await addCommand(store); return 0; }
  if (command === 'favorite') { await favoriteCommand(store, projects, args.slice(1).join(' ')); return 0; }
  if (command === 'recent') { recentCommand(projects); return 0; }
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
    if (!term) throw new Error('Gebruik: projecten open <naam>');
    const exact = projects.find((item) => item.name.toLowerCase() === term);
    const matches = exact ? [exact] : projects.filter((item) =>
      item.name.toLowerCase().includes(term) ||
      item.path.toLowerCase().includes(term)
    );
    if (matches.length === 0) throw new Error(`Project niet gevonden: ${args.slice(1).join(' ')}`);
    if (matches.length > 1) throw new Error(`Meerdere projecten gevonden voor '${args.slice(1).join(' ')}'. Gebruik een volledigere naam.`);
    const project = matches[0];
    try {
      const stat = await (await import('node:fs/promises')).stat(project.path);
      if (!stat.isDirectory()) throw new Error();
    } catch {
      throw new Error(`Opgeslagen directory bestaat niet meer: ${project.path}`);
    }
    await store.recordOpened(project.id);
    if (selectPath) pathOutput.write(project.path + '\0'); else console.log(project.path);
    return 0;
  }
  throw new Error(`Onbekend commando: ${command}`);
}

async function favoriteCommand(store, projects, term) {
  const search = term.trim().toLocaleLowerCase();
  if (!search) throw new Error('Gebruik: projecten favorite <naam>');
  const exact = projects.find((project) => project.name.toLocaleLowerCase() === search);
  const matches = exact ? [exact] : projects.filter((project) =>
    project.name.toLocaleLowerCase().includes(search) || project.path.toLocaleLowerCase().includes(search)
  );
  if (!matches.length) throw new Error(`Project niet gevonden: ${term}`);
  if (matches.length > 1) throw new Error(`Meerdere projecten gevonden voor '${term}'. Gebruik een volledigere naam.`);
  const project = matches[0];
  const favorite = !project.favorite;
  await store.update(project.id, { favorite });
  console.log(`Project '${project.name}' ${favorite ? 'toegevoegd aan' : 'verwijderd uit'} favorieten.`);
}

async function printUpdateNotice(rootDir) {
  try {
    const currentVersion = await readInstalledVersion(rootDir);
    const update = await checkForUpdateCached(currentVersion);
    if (update.updateAvailable) {
      console.error(`\nUpdate beschikbaar: ${currentVersion} → ${update.latestVersion}. Voer 'projecten update' uit om bij te werken.\n`);
    }
  } catch {
    // Update checks are best-effort; network failures must not break CLI use.
  }
}

function printHelp() {
  console.log(`Projecten — centrale project launcher

Gebruik:
  projecten             Interactief projectmenu
  projecten menu         Hoofdmenu met alle functies
  projecten add         Project toevoegen
  projecten map         Huidige directory als project toevoegen
  projecten favorite <naam> Favoriet aan/uit zetten
  projecten recent      Recent geopende projecten tonen
  projecten list        Alle projecten tonen
  projecten remove      Projectregistratie verwijderen
  projecten edit        Projectmetadata wijzigen
  projecten search <term> Projecten zoeken
  projecten open <naam> Project direct openen
  projecten install     Shellintegratie installeren
  projecten uninstall   Shellintegratie verwijderen
  projecten doctor      Installatie en projectpaden controleren
  projecten update      Controleren en bijwerken vanaf GitHub
  projecten help        Deze hulp tonen
  projecten version     Versie tonen

Shellintegratie wijzigt de huidige directory; installeer de shellintegratie met 'projecten install'.`);
}
