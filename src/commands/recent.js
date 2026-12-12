export function recentCommand(projects, limit = 10) {
  const recent = projects
    .filter((project) => project.lastOpenedAt)
    .sort((left, right) => right.lastOpenedAt.localeCompare(left.lastOpenedAt))
    .slice(0, limit);

  if (!recent.length) {
    console.log('Nog geen recent geopende projecten.');
    return;
  }

  for (const project of recent) {
    const date = new Date(project.lastOpenedAt);
    const when = Number.isNaN(date.getTime()) ? project.lastOpenedAt : date.toLocaleString();
    console.log(`${safeText(project.name)}${project.favorite ? '  ★' : ''} — ${when}\n  ${safeText(project.path)}`);
  }
}

function safeText(value) {
  return String(value || '').replace(/[\u0000-\u001f\u007f]/g, ' ');
}
