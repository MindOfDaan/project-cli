import { input, confirm, select } from '@inquirer/prompts';
import { validateDirectory } from '../utils/paths.js';
import { formatStatus } from '../utils/terminal.js';

export async function addCommand(store) {
  const config = await store.load();
  const name = (await input({ message: 'Projectnaam:', validate: (value) => value.trim() ? true : 'Naam is verplicht.' })).trim();
  if (config.projects.some((item) => item.name.toLowerCase() === name.toLowerCase())) {
    const proceed = await confirm({ message: 'Deze projectnaam bestaat al. Toch een andere registratie toevoegen?', default: false });
    if (!proceed) throw new Error('Afgebroken. Kies een andere naam.');
  }

  const defaultPath = process.cwd();
  let projectPath;
  while (!projectPath) {
    const entered = await input({ message: 'Projectpad:', default: defaultPath });
    try { projectPath = await validateDirectory(entered); } catch (error) { console.error(formatStatus(error.message, 'error')); }
  }
  if (config.projects.some((item) => item.path === projectPath)) throw new Error('Dit pad is al geregistreerd.');

  const description = (await input({ message: 'Beschrijving (optioneel):' })).trim();
  const category = await select({ message: 'Categorie (optioneel):', choices: [
    { name: 'Overig', value: 'Overig' }, { name: 'Web', value: 'Web' }, { name: 'Dashboard', value: 'Dashboard' },
    { name: 'Game', value: 'Game' }, { name: 'Tools', value: 'Tools' }, { name: '(geen)', value: '' }
  ] });

  console.error('\nProject controleren:');
  console.error(`  Naam:        ${name}`);
  console.error(`  Pad:         ${projectPath}`);
  console.error(`  Beschrijving:${description ? ` ${description}` : ' -'}`);
  console.error(`  Categorie:   ${category || '-'}`);
  const approved = await confirm({ message: 'Project toevoegen?', default: true });
  if (!approved) throw new Error('Afgebroken.');
  await store.add({ name, path: projectPath, description, category });
  console.error(formatStatus('Project succesvol toegevoegd!', 'success'));
}
