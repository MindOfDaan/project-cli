import { input, confirm, select } from '@inquirer/prompts';
import { validateDirectory } from '../utils/paths.js';
import { formatStatus } from '../utils/terminal.js';

export async function addCommand(store) {
  const config = await store.load();
  let name;
  while (!name) {
    const entered = (await input({ message: 'Projectnaam:', validate: (value) => value.trim() && !/[\u0000-\u001f\u007f]/.test(value) ? true : 'Vul een naam zonder control-tekens in.' })).trim();
    if (config.projects.some((item) => item.name.toLowerCase() === entered.toLowerCase())) {
      console.error(formatStatus('Deze projectnaam bestaat al. Kies een andere naam.', 'error'));
      continue;
    }
    name = entered;
  }

  const defaultPath = process.cwd();
  let projectPath;
  while (!projectPath) {
    const entered = await input({ message: 'Projectpad:', default: defaultPath });
    try {
      projectPath = await validateDirectory(entered);
      if (config.projects.some((item) => item.path === projectPath)) {
        projectPath = undefined;
        console.error(formatStatus('Dit pad is al geregistreerd. Voer een ander pad in.', 'error'));
      }
    } catch (error) { console.error(formatStatus(error.message, 'error')); }
  }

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
