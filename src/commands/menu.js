import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import readline from 'node:readline/promises';
import tty from 'node:tty';
import { supportsColor } from '../utils/terminal.js';

export async function menuCommand(projects, selectPath = false) {
  if (!projects.length) {
    const message = 'Geen projecten opgeslagen. Gebruik: projecten add';
    console.error(message);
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
      try { selected = await rawMenu(projects, selectPath, ttyInput); }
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
    selected = await rawMenu(projects, selectPath, process.stdin);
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

  if (selectPath) process.stdout.write(selected.path + '\0');
  else console.log(selected.path);
  return selected.path;
}

async function numberedMenu(projects, selectPath) {
  const output = selectPath ? process.stderr : process.stdout;
  output.write('\r\nPROJECTEN\r\n');
  projects.forEach((project, index) => output.write(`${index + 1}. ${truncate(`${project.name}  ${project.path}`, (output.columns || 80) - 4)}\r\n`));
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

function rawMenu(projects, selectPath, input = process.stdin) {
  return new Promise((resolve, reject) => {
    const output = selectPath ? process.stderr : process.stdout;
    const color = supportsColor(output);
    const paint = (code, text) => color ? `\x1b[${code}m${text}\x1b[0m` : text;
    let index = 0;
    let finished = false;

    const cleanup = () => {
      if (finished) return;
      finished = true;
      if (input.isRaw) input.setRawMode(false);
      input.removeListener('data', onData);
      input.pause();
      output.write('\x1b[?25h\r\n');
    };

    const render = () => {
      const width = Math.max(34, Math.min(88, (output.columns || process.stdout.columns || 80) - 2));
      const inner = width - 4;
      const border = (text) => paint('2;36', text);
      const top = `╭${'─'.repeat(width - 2)}╮`;
      const bottom = `╰${'─'.repeat(width - 2)}╯`;
      const row = (text) => `${border('│')} ${padVisible(text, inner, color)} ${border('│')}`;
      const lines = [
        '\x1b[2J\x1b[H',
        paint('2;36', top),
        row(`${paint('1;38;5;81', 'PROJECTEN')} ${paint('2', '·')} ${paint('2', 'PROJECTLAUNCHER')}`),
        row(paint('2', 'Selecteer een project om verder te gaan')),
        paint('2;36', `├${'─'.repeat(width - 2)}┤`)
      ];
      projects.forEach((project, i) => {
        const selected = i === index;
        const marker = selected ? paint('1;38;5;42', ' ❯ ') : '   ';
        const name = sanitizeTerminal(project.name);
        const projectPath = sanitizeTerminal(project.path);
        const nameWidth = Math.max(10, Math.min(inner - 4, Math.floor(inner * 0.42)));
        const pathWidth = Math.max(8, inner - nameWidth - 4);
        const label = `${truncate(name, nameWidth)}  ${paint('2', truncate(projectPath, pathWidth))}`;
        lines.push(`${border('│')} ${marker}${padVisible(label, inner - 3, color)} ${border('│')}`);
      });
      lines.push(
        paint('2;36', `├${'─'.repeat(width - 2)}┤`),
        row(`${paint('1;37', '↑/↓')} navigeren   ${paint('1;37', 'Enter')} openen   ${paint('1;37', 'Esc')} sluiten`),
        row(paint('2', `${projects.length} ${projects.length === 1 ? 'project' : 'projecten'} beschikbaar`)),
        paint('2;36', bottom)
      );
      output.write(lines.join('\r\n'));
    };

    let escapeBuffer = '';
    const onData = (data) => {
      const chunk = data.toString('utf8');
      escapeBuffer += chunk;

      const arrow = escapeBuffer.match(/\x1b(?:\[|O)([AB])/);
      if (arrow) {
        escapeBuffer = '';
        if (arrow[1] === 'A') index = (index - 1 + projects.length) % projects.length;
        else index = (index + 1) % projects.length;
        render();
        return;
      }

      if (escapeBuffer.startsWith('\x1b[')) {
        if (escapeBuffer.length < 3) return;
        escapeBuffer = '';
      }

      if (chunk.includes('\x1b') || chunk.includes('\x03') || chunk.includes('\x04')) {
        cleanup();
        resolve(null);
        return;
      }
      if (chunk.includes('\r') || chunk.includes('\n')) {
        cleanup();
        resolve(projects[index]);
        return;
      }
    };

    if (input.setRawMode) input.setRawMode(true);
    input.on('data', onData);
    output.write('\x1b[?25l');
    render();
    input.resume();
  });
}

function truncate(value, width) {
  const clean = sanitizeTerminal(value);
  const chars = Array.from(clean);
  if (chars.length <= width) return clean;
  return `${chars.slice(0, Math.max(1, width - 1)).join('')}…`;
}

function sanitizeTerminal(value) {
  return String(value).replace(/[\u0000-\u001f\u007f\u001b]/g, ' ');
}

function padVisible(value, width, color) {
  const visible = color ? value.replace(/\x1b\[[0-9;]*m/g, '') : value;
  const length = Array.from(visible).length;
  return `${value}${' '.repeat(Math.max(0, width - length))}`;
}
