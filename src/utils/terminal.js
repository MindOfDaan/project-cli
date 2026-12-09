export function supportsColor(stream = process.stdout, env = process.env) {
  return !('NO_COLOR' in env) && env.TERM !== 'dumb' && Boolean(stream.isTTY);
}

export function formatStatus(message, type = 'info') {
  const symbol = type === 'error' ? '✗' : type === 'success' ? '✓' : '•';
  return `${symbol} ${message}`;
}
