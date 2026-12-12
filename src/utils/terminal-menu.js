import { supportsColor } from './terminal.js';

export function chooseTerminalItem({ title, subtitle = '', stats = '', items, footer = '' }) {
  if (!process.stdin.isTTY || typeof process.stdin.setRawMode !== 'function') {
    throw new Error('Dit menu vereist een interactieve terminal (TTY).');
  }

  return new Promise((resolve) => {
    const input = process.stdin;
    const output = process.stdout;
    const color = supportsColor(output);
    const paint = (code, text) => color ? `\x1b[${code}m${text}\x1b[0m` : text;
    let query = '';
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

    const filteredItems = () => items.filter((item) => {
      if (!query) return true;
      const content = `${item.label} ${item.description || ''} ${item.keywords || ''}`.toLocaleLowerCase();
      return content.includes(query.toLocaleLowerCase());
    });

    const render = () => {
      const matches = filteredItems();
      index = matches.length ? Math.min(index, matches.length - 1) : 0;
      const columns = output.columns || process.stderr.columns || 80;
      const width = Math.max(38, Math.min(108, columns - 2));
      const inner = width - 4;
      const rows = output.rows || process.stderr.rows || 24;
      const visibleCount = Math.max(1, rows - 16);
      const start = Math.max(0, Math.min(index - visibleCount + 1, matches.length - visibleCount));
      const visible = matches.slice(start, start + visibleCount);
      const border = (text) => paint('2;36', text);
      const row = (text) => `${border('│')} ${padVisible(text, inner, color)} ${border('│')}`;
      const rule = `├${'─'.repeat(width - 2)}┤`;
      const lines = [
        '\x1b[2J\x1b[H',
        paint('2;36', `╭${'─'.repeat(width - 2)}╮`),
        row(`${paint('1;36', '◆')} ${paint('1;37', title)} ${paint('2', '· PROJECTEN WORKSPACE')}`),
        row(paint('2', truncate(subtitle, inner))),
        paint('2;36', rule),
        row(stats ? paint('1;33', truncate(stats, inner)) : paint('2', `${items.length} opties beschikbaar`)),
        row(`${paint('1;36', '⌕')} ${query ? `Filter: ${sanitize(query)}` : paint('2', 'Typ om te filteren op naam of omschrijving')}`),
        paint('2;36', rule)
      ];

      if (!matches.length) {
        lines.push(row(paint('2', 'Geen passende opties. Pas je zoekterm aan.')));
      } else {
        if (start > 0) lines.push(row(paint('2', `↑ ${start} eerdere opties`)));
        for (let visibleIndex = 0; visibleIndex < visible.length; visibleIndex += 1) {
          const item = visible[visibleIndex];
          const selected = start + visibleIndex === index;
          const marker = selected ? paint('1;36', '›') : ' ';
          const icon = item.icon ? `${paint(item.accent || '36', item.icon)} ` : '';
          const label = `${marker} ${icon}${sanitize(item.label)}`;
          lines.push(row(selected ? paint('1;37', label) : label));
        }
        if (start + visible.length < matches.length) {
          lines.push(row(paint('2', `↓ ${matches.length - start - visible.length} meer opties`)));
        }
      }

      lines.push(paint('2;36', rule));
      const selectedItem = matches[index];
      if (selectedItem) {
        lines.push(row(paint('1;36', `GESELECTEERD  ${sanitize(selectedItem.label)}`)));
        lines.push(row(paint('2', truncate(selectedItem.description || 'Druk op Enter om deze actie te openen.', inner))));
      } else {
        lines.push(row(paint('2', 'Geen selectie')));
      }
      lines.push(paint('2;36', rule));
      lines.push(row(`${paint('1;37', '↑/↓')} navigeren   ${paint('1;37', 'Enter')} kiezen   ${paint('1;37', 'Esc')} terug${footer ? `   ${paint('2', footer)}` : ''}`));
      lines.push(paint('2;36', `╰${'─'.repeat(width - 2)}╯`));
      output.write(lines.join('\r\n'));
    };

    const onData = (data) => {
      const chunk = data.toString('utf8');
      const arrow = chunk.match(/^\x1b(?:\[|O)([AB])$/);
      if (arrow) {
        const matches = filteredItems();
        if (matches.length) index = arrow[1] === 'A'
          ? (index - 1 + matches.length) % matches.length
          : (index + 1) % matches.length;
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
          const matches = filteredItems();
          cleanup();
          resolve(matches[index]?.value ?? null);
          return;
        }
        if (character === '\x7f' || character === '\b') {
          query = Array.from(query).slice(0, -1).join('');
          index = 0;
          render();
        } else if (character === '\x15') {
          query = '';
          index = 0;
          render();
        } else if (!/[\u0000-\u001f\u007f]/.test(character)) {
          query += character;
          index = 0;
          render();
        }
      }
    };

    input.setRawMode(true);
    input.on('data', onData);
    output.write('\x1b[?25l');
    render();
    input.resume();
  });
}

function sanitize(value) {
  return String(value || '').replace(/[\u0000-\u001f\u007f\u001b]/g, ' ');
}

function truncate(value, width) {
  const chars = Array.from(sanitize(value));
  return chars.length <= width ? chars.join('') : `${chars.slice(0, Math.max(1, width - 1)).join('')}…`;
}

function padVisible(value, width, color) {
  const visible = color ? value.replace(/\x1b\[[0-9;]*m/g, '') : value;
  const length = Array.from(visible).length;
  return `${value}${' '.repeat(Math.max(0, width - length))}`;
}
