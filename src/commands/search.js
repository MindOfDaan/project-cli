export function searchCommand(projects, term) {
  const needle = term.trim().toLowerCase();
  if (!needle) throw new Error('Voer een zoekterm in.');
  const matches = projects.filter((project) => [project.name, project.path, project.description, project.category]
    .some((value) => String(value || '').toLowerCase().includes(needle)));
  if (!matches.length) { console.log('Geen projecten gevonden.'); return; }
  for (const project of matches) console.log(`${project.name}\n  ${project.path}`);
}
