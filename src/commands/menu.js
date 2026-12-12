import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import readline from 'node:readline/promises';
import tty from 'node:tty';
import { supportsColor } from '../utils/terminal.js';

export async function menuCommand(projects, selectPath = false, store = null, pathOutput = process.stdout) {
  if (!projects.length) {
    console.error('Geen projecten opgeslagen. Gebruik: projecten add');
    return null;
  }

  if (!process.stdin.isTTY && !selectPath) {
    throw new Error('Het interactieve menu vereist een terminal (TTY).');
  }

  let selected;
  if (selectPath) {
    let ttyInput;
    let ttyFd;
    if (process.stdin.isTTY && typeof process.stdin.setRawMode === 'function') ttyInput = process.stdin;
    else try {
      ttyFd = fsSync.openSync('/dev/tty', 'r');
      ttyInput = new tty.ReadStream(ttyFd, { autoClose: false });
    } catch {}
    if (ttyInput && typeof ttyInput.setRawMode === 'function') {
      try { selected = await rawMenu(projects, ttyInput, store); }
      finally {
        if (ttyInput !== process.stdin) {
          ttyInput.destroy();
          if (ttyFd !== undefined) fsSync.closeSync(ttyFd);
        }
      }
    } else {
      if (ttyFd !== undefined) fsSync.closeSync(ttyFd);
      selected = await numberedMenu(projects, selectPath);
    }
  } else if (process.stdin.isTTY && typeof process.stdin.setRawMode === 'function') {
    selected = await rawMenu(projects, process.stdin, store);
  } else {
    selected = await numberedMenu(projects, selectPath);
  }
  if (!selected) return null;

  try {
    const stat = await fs.stat(selected.path);
    if (!stat.isDirectory()) throw new Error();
  } catch {
    throw new Error(`Opgeslagen directory bestaat niet meer: ${selected.path}\nGebruik 'projecten remove' om de registratie te verwijderen of 'projecten edit' om het pad aan te passen.`);
  }

  if (store) await store.recordOpened(selected.id);
  if (selectPath) pathOutput.write(selected.path + '\0');
  else console.log(selected.path);
  return selected.path;
}

async function numberedMenu(projects, selectPath) {
  const output = selectPath ? process.stderr : process.stdout;
  output.write('\r\nPROJECTEN\r\n');
  projects.forEach((project, index) => {
    const details = [project.category, project.description].filter(Boolean).join(' · ');
    output.write(`${index + 1}. ${truncate(`${project.favorite ? '★ ' : ''}${project.name}  ${project.path}`, (output.columns || 80) - 4)}\r\n`);
    if (details) output.write(`   ${truncate(details, (output.columns || 80) - 4)}\r\n`);
  });
  const rl = readline.createInterface({ input: process.stdin, output });
  try {
    const answer = (await rl.question('Kies nummer of typ projectnaam (Esc/Ctrl+C om af te sluiten): ')).trim();
    if (!answer) return null;
    const number = Number(answer);
    if (Number.isInteger(number) && number >= 1 && number <= projects.length) return projects[number - 1];
    const exact = projects.find((project) => project.name.toLowerCase() === answer.toLowerCase());
    if (exact) return exact;
    const matches = projects.filter((project) => project.name.toLowerCase().includes(answer.toLowerCase()));
    return matches.length === 1 ? matches[0] : null;
  } finally {
    rl.close();
  }
}

function rawMenu(projects, input = process.stdin, store = null) {
  return new Promise((resolve, reject) => {
    const output = process.stderr;
    const color = supportsColor(output);
    const paint = (code, text) => color ? `\x1b[${code}m${text}\x1b[0m` : text;
    let index = 0;
    let query = '';
    let finished = false;

    const cleanup = () => {
      if (finished) return;
      finished = true;
      if (input.isRaw) input.setRawMode(false);
      input.removeListener('data', onData);
      input.pause();
      output.write('\x1b[?25h\r\n');
    };

    const matchingProjects = () => orderedProjects(projects).filter((project) => {
      if (!query) return true;
      return [project.name, project.path, project.description, project.category]
        .some((value) => String(value || '').toLocaleLowerCase().includes(query.toLocaleLowerCase()));
    });

    const render = () => {
      const matches = matchingProjects();
      index = matches.length ? Math.min(index, matches.length - 1) : 0;
      const width = Math.max(42, Math.min(108, (output.columns || process.stdout.columns || 80) - 2));
      const inner = width - 4;
      const border = (text) => paint('2;36', text);
      const row = (text) => `${border('│')} ${padVisible(text, inner, color)} ${border('│')}`;
      const rule = `├${'─'.repeat(width - 2)}┤`;
      const favoriteCount = projects.filter((project) => project.favorite).length;
      const recentCount = projects.filter((project) => project.lastOpenedAt).length;
      const narrow = width < 74;
      const lines = [
        '\x1b[2J\x1b[H',
        paint('2;36', `╭${'─'.repeat(width - 2)}╮`),
        row(`${paint('1;36', '◆')} ${paint('1;37', 'PROJECTEN')} ${paint('2', '· WORKSPACE LAUNCHER')}`),
        row(paint('2', 'Jouw projecten, direct binnen handbereik')),
        paint('2;36', rule),
        row(`${paint('1;36', `${projects.length} PROJECTEN`)}   ${paint('1;33', `★ ${favoriteCount} FAVORIETEN`)}   ${paint('2', `◷ ${recentCount} RECENT`)}`),
        row(truncate(query ? `⌕ Filter: ${sanitizeTerminal(query)}` : narrow ? '⌕ Typ om te filteren' : '⌕ Typ om te zoeken op naam, pad, categorie of beschrijving', inner)),
        paint('2;36', rule),
        row(paint('1;36', query ? `${matches.length} RESULTATEN` : 'JOUW PROJECTEN'))
      ];

      if (!matches.length) {
        lines.push(row(paint('2', truncate('Geen projecten gevonden. Pas je zoekterm aan.', inner))));
      } else {
        const terminalRows = output.rows || process.stdout.rows || 24;
        const visibleCount = Math.max(1, terminalRows - 16);
        const start = Math.max(0, Math.min(index - visibleCount + 1, matches.length - visibleCount));
        const visible = matches.slice(start, start + visibleCount);
        if (start > 0) lines.push(row(paint('2', `↑ ${start} eerdere projecten`)));
        visible.forEach((project, visibleIndex) => {
          const projectIndex = start + visibleIndex;
          const selected = projectIndex === index;
          const marker = selected ? paint('1;32', '❯') : ' ';
          const favorite = project.favorite ? `${paint('1;33', '★')} ` : '';
          const name = sanitizeTerminal(project.name);
          const projectPath = sanitizeTerminal(project.path);
          const prefixWidth = project.favorite ? 4 : 2;
          const nameWidth = Math.max(8, Math.min(inner - prefixWidth - 6, Math.floor(inner * 0.32)));
          const pathWidth = Math.max(4, inner - nameWidth - prefixWidth - 2);
          const label = `${marker} ${favorite}${truncate(name, nameWidth)}  ${paint('2', truncate(projectPath, pathWidth))}`;
          lines.push(`${border('│')} ${padVisible(selected ? paint('1;37', label) : label, inner, color)} ${border('│')}`);
        });
        if (start + visible.length < matches.length) lines.push(row(paint('2', `↓ ${matches.length - start - visible.length} meer projecten`)));
      }

      lines.push(
        paint('2;36', rule)
      );
      const selectedProject = matches[index];
      if (selectedProject) {
        const metadata = [selectedProject.category && `[${selectedProject.category}]`, selectedProject.description, selectedProject.lastOpenedAt && `recent ${relativeDate(selectedProject.lastOpenedAt)}`]
          .filter(Boolean).join(' · ');
        lines.push(
          row(paint('1;36', `GESELECTEERD  ${truncate(sanitizeTerminal(selectedProject.name), inner)}`)),
          row(paint('2', truncate(sanitizeTerminal(selectedProject.path), inner))),
          row(paint('2', truncate(metadata || 'Geen extra projectinformatie', inner)))
        );
      } else {
        lines.push(row(paint('2', 'Selecteer een project of pas de zoekterm aan.')));
      }
      lines.push(
        paint('2;36', rule),
        row(narrow
          ? '↑↓ nav  Enter open  Esc dicht  * fav'
          : `${paint('1;37', '↑/↓')} navigeren   ${paint('1;37', 'Enter')} openen   ${paint('1;37', 'Esc')} sluiten   ${paint('1;37', '*')} favoriet`),
        paint('2;36', `╰${'─'.repeat(width - 2)}╯`)
      );
      output.write(lines.join('\r\n'));
    };

    const onData = async (data) => {
      const chunk = data.toString('utf8');
      const arrow = chunk.match(/^\x1b(?:\[|O)([AB])$/);
      if (arrow) {
        const matches = matchingProjects();
        if (matches.length) index = arrow[1] === 'A' ? (index - 1 + matches.length) % matches.length : (index + 1) % matches.length;
        render();
        return;
      }
      for (const character of Array.from(chunk)) {
        if (character === '\x1b' || character === '\x03' || character === '\x04') {
          cleanup();
          resolve(null);
          return;
        }
        if (character === '\r' || character === '\n') {
          const matches = matchingProjects();
          cleanup();
          resolve(matches[index] || null);
          return;
        }
        if (character === '\x7f' || character === '\b') {
          query = Array.from(query).slice(0, -1).join('');
          index = 0;
          render();
          continue;
        }
        if (character === '*' && store) {
          const matches = matchingProjects();
          const selected = matches[index];
          if (selected) {
            try {
              const updated = await store.update(selected.id, { favorite: !selected.favorite });
              Object.assign(selected, updated);
              index = matchingProjects().findIndex((project) => project.id === selected.id);
              if (index < 0) index = 0;
            } catch (error) {
              cleanup();
              reject(error);
              return;
            }
          }
          render();
          continue;
        }
        if (!/[\u0000-\u001f\u007f]/.test(character)) {
          query += character;
          index = 0;
          render();
        }
      }
    };

    if (input.setRawMode) input.setRawMode(true);
    input.on('data', onData);
    output.write('\x1b[?25l');
    render();
    input.resume();
  });
}

function orderedProjects(projects) {
  return [...projects].sort((left, right) => {
    if (Boolean(left.favorite) !== Boolean(right.favorite)) return left.favorite ? -1 : 1;
    const leftRecent = Date.parse(left.lastOpenedAt || '') || 0;
    const rightRecent = Date.parse(right.lastOpenedAt || '') || 0;
    return rightRecent - leftRecent || left.name.localeCompare(right.name);
  });
}

function relativeDate(value) {
  const time = Date.parse(value);
  if (!time) return 'nooit';
  const minutes = Math.max(0, Math.floor((Date.now() - time) / 60000));
  if (minutes < 1) return 'zojuist';
  if (minutes < 60) return `${minutes} min geleden`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} uur geleden`;
  const days = Math.floor(hours / 24);
  return days === 1 ? 'gisteren' : `${days} dagen geleden`;
}

function truncate(value, width) {
  const clean = sanitizeTerminal(value);
  const chars = Array.from(clean);
  if (chars.length <= width) return clean;
  return `${chars.slice(0, Math.max(1, width - 1)).join('')}…`;
}

function sanitizeTerminal(value) {
  return String(value || '').replace(/[\u0000-\u001f\u007f\u001b]/g, ' ');
}

function padVisible(value, width, color) {
  const visible = color ? value.replace(/\x1b\[[0-9;]*m/g, '') : value;
  const length = Array.from(visible).length;
  return `${value}${' '.repeat(Math.max(0, width - length))}`;
}
