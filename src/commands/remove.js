import { select, confirm } from '@inquirer/prompts';
import { formatStatus } from '../utils/terminal.js';

export async function removeCommand(store, projects) {
  if (!projects.length) throw new Error('Geen projecten om te verwijderen.');
  const id = await select({ message: 'Selecteer projectregistratie om te verwijderen:', choices: projects.map((project) => ({ name: `${project.name} — ${project.path}`, value: project.id })) });
  const project = projects.find((item) => item.id === id);
  const approved = await confirm({ message: `Registratie '${project.name}' verwijderen? De projectmap blijft behouden.`, default: false });
  if (!approved) throw new Error('Afgebroken.');
  await store.remove(id);
  console.error(formatStatus('Projectregistratie verwijderd.', 'success'));
}
