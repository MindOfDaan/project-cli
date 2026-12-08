import os from 'node:os';
import path from 'node:path';

export function getConfigPath(env = process.env) {
  if (env.XDG_CONFIG_HOME) return path.join(env.XDG_CONFIG_HOME, 'projecten', 'projects.json');
  if (process.platform === 'win32') return path.join(env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), 'projecten', 'projects.json');
  if (process.platform === 'darwin') return path.join(os.homedir(), 'Library', 'Application Support', 'projecten', 'projects.json');
  return path.join(os.homedir(), '.config', 'projecten', 'projects.json');
}
