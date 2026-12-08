import fs from 'node:fs/promises';
import readline from 'node:readline/promises';
import tty from 'node:tty';

export async function menuCommand(projects, selectPath = false) {
  if (!projects.length) {
    const message = 'Geen projecten opgeslagen. Gebruik: projecten add';
    if (selectPath) console.error(message); else console.log(message);
    return null;
  }

  if (!process.stdin.isTTY && !selectPath) {
    throw new Error('Het interactieve menu vereist een terminal (TTY).');
  }

  let selected;
  if (selectPath) {
    let ttyInput;
    try { ttyInput = tty.ReadStream(fs.openSync('/dev/tty', 'r')); } catch {}
    if (ttyInput && typeof ttyInput.setRawMode === 'function') {
      selected = await rawMenu(projects, selectPath, ttyInput);
      ttyInput.close();
    } else {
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
    throw new Error(`Opgeslagen directory bestaat niet meer: ${selected.path}\nGebruik 'projecten remove' of 'projecten edit'.`);
  }

  if (selectPath) process.stdout.write(selected.path + '\n');
  else console.log(selected.path);
  return selected.path;
}

async function numberedMenu(projects, selectPath) {
  const output = selectPath ? process.stderr : process.stdout;
  output.write('\r\nPROJECTEN\r\n');
  projects.forEach((project, index) => output.write(`${index + 1}. ${project.name}  ${project.path}\r\n`));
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
    let index = 0;

    const cleanup = () => {
      if (input.isRaw) input.setRawMode(false);
      input.removeListener('data', onData);
      output.write('\x1b[?25h');
    };

    const render = () => {
      const lines = ['\x1b[2J\x1b[H', 'PROJECTEN', 'Kies een project om te openen', ''];
      projects.forEach((project, i) => {
        const prefix = i === index ? '  > ' : '    ';
        lines.push(`${prefix}${project.name}  ${project.path}`);
      });
      lines.push('', '↑/↓ Navigeren   Enter Openen   Esc Afsluiten');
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

      if (chunk.includes('\r') || chunk.includes('\n')) {
        cleanup();
        resolve(projects[index]);
        return;
      }
      if (chunk.includes('\x1b') || chunk.includes('\x03')) {
        cleanup();
        resolve(null);
        return;
      }
    };

    if (input.setRawMode) input.setRawMode(true);
    input.resume();
    output.write('\x1b[?25l');
    render();
    input.on('data', onData);
  });
}
