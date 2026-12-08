export function supportsColor() {
  return !('NO_COLOR' in process.env) && process.stdout.isTTY;
}

export function formatStatus(message, type = 'info') {
  const symbol = type === 'error' ? '✗' : type === 'success' ? '✓' : '•';
  return `${symbol} ${message}`;
}
