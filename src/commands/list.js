export function listCommand(projects) {
  if (!projects.length) { console.log('Geen projecten opgeslagen. Gebruik: projecten add'); return; }
  for (const project of projects) {
    const description = project.description ? ` — ${project.description}` : '';
    const category = project.category ? ` [${project.category}]` : '';
    console.log(`${project.name}${category}${description}\n  ${project.path}`);
  }
}
