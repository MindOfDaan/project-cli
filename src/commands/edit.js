import { select, input, confirm } from '@inquirer/prompts';
import { validateDirectory } from '../utils/paths.js';
import { formatStatus } from '../utils/terminal.js';

export async function editCommand(store, projects) {
  if (!projects.length) throw new Error('Geen projecten om te bewerken.');
  const id = await select({ message: 'Selecteer een project:', choices: projects.map((project) => ({ name: `${project.name} — ${project.path}`, value: project.id })) });
  const project = projects.find((item) => item.id === id);
  const field = await select({ message: 'Wat wil je wijzigen?', choices: [
    { name: 'Naam', value: 'name' }, { name: 'Pad', value: 'path' }, { name: 'Beschrijving', value: 'description' }, { name: 'Categorie', value: 'category' }
  ] });
  let value;
  if (field === 'path') {
    while (!value) { const entered = await input({ message: 'Nieuw projectpad:', default: project.path }); try { value = await validateDirectory(entered); } catch (error) { console.error(formatStatus(error.message, 'error')); } }
  } else if (field === 'description') value = (await input({ message: 'Beschrijving:', default: project.description || '' })).trim();
  else if (field === 'category') value = (await input({ message: 'Categorie:', default: project.category || '' })).trim();
  else value = (await input({ message: 'Nieuwe naam:', default: project.name, validate: (item) => item.trim() ? true : 'Naam is verplicht.' })).trim();
  if (!await confirm({ message: 'Wijziging opslaan?', default: true })) throw new Error('Afgebroken.');
  await store.update(id, { [field]: value });
  console.error(formatStatus('Project bijgewerkt.', 'success'));
}
