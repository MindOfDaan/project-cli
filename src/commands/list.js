export function listCommand(projects) {
  if (!projects.length) { console.log('Geen projecten opgeslagen. Gebruik: projecten add'); return; }
  for (const project of projects) {
    const description = project.description ? ` — ${project.description}` : '';
    const category = project.category ? ` [${project.category}]` : '';
    console.log(`${safeText(project.name)}${safeText(category)}${safeText(description)}\n  ${safeText(project.path)}`);
  }
}

function safeText(value) { return value.replace(/[\u0000-\u001f\u007f]/g, ' '); }
