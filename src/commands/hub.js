import path from 'node:path';
import { confirm, input } from '@inquirer/prompts';
import { addCommand } from './add.js';
import { editCommand } from './edit.js';
import { listCommand } from './list.js';
import { menuCommand } from './menu.js';
import { recentCommand } from './recent.js';
import { removeCommand } from './remove.js';
import { searchCommand } from './search.js';
import { installCommand, uninstallCommand } from './install.js';
import { doctorCommand } from './doctor.js';
import { validateDirectory } from '../utils/paths.js';
import { checkForUpdate, readInstalledVersion, updateFromGitHub } from '../services/update.js';
import { chooseTerminalItem } from '../utils/terminal-menu.js';

const choices = [
  { label: 'Project openen', description: 'Zoek of filter je projecten en ga naar de geselecteerde map.', icon: '↗', value: 'open' },
  { label: 'Project toevoegen', description: 'Registreer een project met naam, pad, categorie en beschrijving.', icon: '+', value: 'add' },
  { label: 'Huidige map toevoegen', description: 'Voeg de directory waar je nu staat direct toe.', icon: '⌂', value: 'map' },
  { label: 'Projecten zoeken', description: 'Zoek op naam, pad, categorie of beschrijving.', icon: '⌕', value: 'search' },
  { label: 'Alle projecten tonen', description: 'Bekijk je volledige projectoverzicht.', icon: '▤', value: 'list' },
  { label: 'Recent geopende projecten', description: 'Ga verder met projecten die je onlangs hebt gebruikt.', icon: '◷', value: 'recent' },
  { label: 'Favoriet aan/uit zetten', description: 'Zet projecten bovenaan je keuzemenu.', icon: '★', accent: '33', value: 'favorite' },
  { label: 'Project bewerken', description: 'Wijzig naam, map, categorie of beschrijving.', icon: '✎', value: 'edit' },
  { label: 'Projectregistratie verwijderen', description: 'Verwijder alleen de registratie; de projectmap blijft staan.', icon: '−', accent: '31', value: 'remove' },
  { label: 'Installatie controleren', description: 'Controleer Node.js, configuratie, projectmappen en shellintegratie.', icon: '✓', accent: '32', value: 'doctor' },
  { label: 'Shellintegratie installeren', description: 'Zorg dat project openen je huidige terminaldirectory wijzigt.', icon: '⇧', value: 'install' },
  { label: 'Shellintegratie verwijderen', description: 'Verwijder alleen de door Projecten toegevoegde integratie.', icon: '⇩', value: 'uninstall' },
  { label: 'Controleren op updates', description: 'Controleer de vertrouwde GitHub-repository op een nieuwe versie.', icon: '↻', value: 'update' },
  { label: 'Versie en help', description: 'Bekijk de geïnstalleerde versie en alle beschikbare commando’s.', icon: '?', value: 'info' },
  { label: 'Afsluiten', description: 'Sluit dit menu zonder iets te wijzigen.', icon: '×', value: 'exit' }
];

export async function hubCommand(rootDir, store, pathOutput = process.stdout) {
  if (!process.stdin.isTTY) throw new Error('Het hoofdmenu vereist een interactieve terminal (TTY).');

  while (true) {
    const { projects } = await store.load();
    const favorites = projects.filter((project) => project.favorite).length;
    const recent = projects.filter((project) => project.lastOpenedAt).length;
    const action = await chooseTerminalItem({
      title: 'Hoofdmenu',
      subtitle: 'Jouw projecten en beheeracties, overzichtelijk op één plek.',
      stats: `${projects.length} projecten   ·   ${favorites} favorieten   ·   ${recent} recent gebruikt`,
      items: choices
    });
    if (action === null || action === 'exit') return 0;

    try {
      if (action === 'open') {
        const selected = await menuCommand(projects, true, store, pathOutput);
        if (selected) return 0;
      } else if (action === 'add') {
        await addCommand(store);
      } else if (action === 'map') {
        await mapCurrentDirectory(store, projects);
      } else if (action === 'search') {
        const term = (await input({ message: 'Zoekterm:' })).trim();
        searchCommand(projects, term);
      } else if (action === 'list') {
        listCommand(projects);
      } else if (action === 'recent') {
        recentCommand(projects);
      } else if (action === 'favorite') {
        await toggleFavorite(store, projects);
      } else if (action === 'edit') {
        await editCommand(store, projects);
      } else if (action === 'remove') {
        await removeCommand(store, projects);
      } else if (action === 'doctor') {
        await doctorCommand(rootDir, store);
      } else if (action === 'install') {
        await installCommand(rootDir);
      } else if (action === 'uninstall') {
        await uninstallCommand(rootDir);
      } else if (action === 'update') {
        await runUpdate(rootDir);
      } else if (action === 'info') {
        const version = await readInstalledVersion(rootDir);
        console.log(`Projecten ${version}

Beschikbare commando's:
  projecten menu                 Dit hoofdmenu
  projecten                     Snel project kiezen
  projecten add | map           Project toevoegen
  projecten favorite <naam>     Favoriet aan/uit zetten
  projecten recent              Recent geopende projecten
  projecten list | search       Projecten bekijken of zoeken
  projecten edit | remove       Projecten beheren
  projecten open <naam>         Project direct openen
  projecten doctor              Installatie controleren
  projecten install | uninstall Shellintegratie beheren
  projecten update              Controleren op updates`);
      }
    } catch (error) {
      if (error?.name === 'ExitPromptError') return 0;
      console.error(`✗ ${error?.message || error}`);
    }
    console.log('');
  }
}

async function mapCurrentDirectory(store, projects) {
  const projectPath = await validateDirectory(process.cwd());
  const name = path.basename(projectPath);
  if (projects.some((project) => project.path === projectPath)) {
    throw new Error(`Deze directory is al geregistreerd: ${projectPath}`);
  }
  if (projects.some((project) => project.name.toLocaleLowerCase() === name.toLocaleLowerCase())) {
    throw new Error(`Deze projectnaam bestaat al: ${name}`);
  }
  await store.add({ name, path: projectPath, description: '', category: '' });
  console.log(`✓ Project '${name}' toegevoegd: ${projectPath}`);
}

async function toggleFavorite(store, projects) {
  if (!projects.length) throw new Error('Geen projecten opgeslagen. Gebruik eerst Project toevoegen.');
  const id = await chooseTerminalItem({
    title: 'Favorieten beheren',
    subtitle: 'Markeer projecten die je snel bij de hand wilt hebben.',
    stats: `${projects.filter((project) => project.favorite).length} favorieten`,
    items: projects.map((project) => ({
      label: project.name,
      description: project.path,
      icon: project.favorite ? '★' : '○',
      accent: project.favorite ? '33' : '2',
      keywords: `${project.category || ''} ${project.description || ''}`,
      value: project.id
    }))
  });
  if (!id) return;
  const project = projects.find((item) => item.id === id);
  const favorite = !project.favorite;
  await store.update(id, { favorite });
  console.log(`Project '${project.name}' ${favorite ? 'toegevoegd aan' : 'verwijderd uit'} favorieten.`);
}

async function runUpdate(rootDir) {
  const currentVersion = await readInstalledVersion(rootDir);
  const update = await checkForUpdate(currentVersion);
  if (!update.updateAvailable) {
    console.log(`Je gebruikt al de nieuwste versie (${currentVersion}).`);
    return;
  }
  console.log(`Update beschikbaar: ${currentVersion} → ${update.latestVersion}`);
  await updateFromGitHub(rootDir, {
    confirmUpdate: () => confirm({ message: 'Nu downloaden en installeren?', default: false })
  });
}
