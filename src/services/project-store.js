import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { getConfigPath } from '../config/defaults.js';

export function createEmptyConfig() {
  return { version: 1, projects: [] };
}

export function validateConfig(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data) || !Array.isArray(data.projects)) {
    throw new Error('Ongeldige configuratiestructuur: projects moet een lijst zijn.');
  }
  if (data.version !== undefined && data.version !== 1) {
    throw new Error(`Ongeldige configuratieversie: ${data.version}`);
  }
  const seenPaths = new Set();
  const seenIds = new Set();
  const seenNames = new Set();
  for (const project of data.projects) {
    if (!project || typeof project !== 'object' ||
      typeof project.id !== 'string' || !project.id.trim() ||
      typeof project.name !== 'string' || !project.name.trim() ||
      typeof project.path !== 'string' || !project.path.trim()) {
      throw new Error('Ongeldig project: id, naam en pad zijn verplichte strings.');
    }
    if (!path.isAbsolute(project.path)) {
      throw new Error(`Ongeldig projectpad: pad moet absoluut zijn: ${project.path}`);
    }
    for (const value of [project.name, project.path, project.description, project.category]) {
      if (typeof value === 'string' && /[\u0000-\u001f\u007f]/.test(value)) {
        throw new Error('Ongeldig projectveld: control-tekens zijn niet toegestaan.');
      }
    }
    for (const field of ['description', 'category', 'createdAt', 'updatedAt']) {
      if (project[field] !== undefined && typeof project[field] !== 'string') {
        throw new Error(`Ongeldig projectveld '${field}': waarde moet tekst zijn.`);
      }
    }
    if (project.favorite !== undefined && typeof project.favorite !== 'boolean') {
      throw new Error("Ongeldig projectveld 'favorite': waarde moet boolean zijn.");
    }
    if (project.lastOpenedAt !== undefined && typeof project.lastOpenedAt !== 'string') {
      throw new Error("Ongeldig projectveld 'lastOpenedAt': waarde moet tekst zijn.");
    }
    const normalizedName = project.name.trim().toLocaleLowerCase();
    if (seenPaths.has(project.path) || seenIds.has(project.id) || seenNames.has(normalizedName)) {
      throw new Error('Ongeldige configuratie: dubbele id, naam of pad gevonden.');
    }
    seenPaths.add(project.path);
    seenIds.add(project.id);
    seenNames.add(normalizedName);
  }
  return data;
}

export class ProjectStore {
  constructor(configPath = getConfigPath()) { this.configPath = configPath; }

  async ensureDirectory() { await fs.mkdir(path.dirname(this.configPath), { recursive: true }); }

  async load() {
    await this.ensureDirectory();
    try {
      const raw = await fs.readFile(this.configPath, 'utf8');
      try {
        const parsed = JSON.parse(raw);
        const validated = validateConfig(parsed);
        if (validated.version === undefined) validated.version = 1;
        return validated;
      } catch (error) { throw new Error(`Configuratiebestand is ongeldig: ${error.message}`); }
    } catch (error) {
      if (error.code === 'ENOENT') {
        const empty = createEmptyConfig();
        await this.writeConfig(empty, false);
        return empty;
      }
      throw error;
    }
  }

  async save(config, backup = true) {
    await this.ensureDirectory();
    const complete = validateConfig(config);
    return this.withLock(() => this.writeConfig(complete, backup));
  }

  async withLock(operation) {
    await this.ensureDirectory();
    const lockPath = `${this.configPath}.lock`;
    let lock;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        lock = await fs.open(lockPath, 'wx', 0o600);
        await lock.writeFile(String(process.pid));
        break;
      } catch (error) {
        if (error.code !== 'EEXIST' || attempt > 0) {
          throw error.code === 'EEXIST'
            ? new Error('Configuratie is in gebruik door een andere Projecten-opdracht. Probeer het zo opnieuw.')
            : error;
        }
        await new Promise((resolve) => setTimeout(resolve, 10));
        const owner = Number(await fs.readFile(lockPath, 'utf8').catch(() => ''));
        if (!Number.isInteger(owner) || owner <= 0) {
          throw new Error('Configuratie is in gebruik door een andere Projecten-opdracht. Probeer het zo opnieuw.');
        }
        try { process.kill(owner, 0); }
        catch (checkError) {
          if (checkError.code !== 'ESRCH') throw checkError;
          await fs.rm(lockPath, { force: true });
        }
      }
    }
    try {
      return await operation();
    } finally {
      await lock.close();
      await fs.rm(lockPath, { force: true });
    }
  }

  async writeConfig(complete, backup) {
    let mode = 0o600;
    try {
      const current = await fs.stat(this.configPath);
      mode = current.mode & 0o777;
      if (backup) {
        const backupPath = `${this.configPath}.bak-${Date.now()}-${process.pid}`;
        await fs.copyFile(this.configPath, backupPath, fs.constants.COPYFILE_EXCL);
      }
    } catch (error) { if (error.code !== 'ENOENT' && error.code !== 'EEXIST') throw error; }

    const temp = `${this.configPath}.tmp-${process.pid}-${crypto.randomUUID()}`;
    try {
      await fs.writeFile(temp, `${JSON.stringify(complete, null, 2)}\n`, { mode });
      await fs.rename(temp, this.configPath);
    } catch (error) {
      await fs.rm(temp, { force: true });
      throw error;
    }
  }

  async add(project) {
    return this.withLock(async () => {
      const config = await this.load();
      if (config.projects.some((item) => item.path === project.path)) throw new Error('Dit pad is al geregistreerd.');
      if (config.projects.some((item) => item.name.toLocaleLowerCase() === project.name.trim().toLocaleLowerCase())) throw new Error('Deze projectnaam is al geregistreerd.');
      const now = new Date().toISOString();
      config.projects.push({ id: crypto.randomUUID(), name: project.name, path: project.path, description: project.description || '', category: project.category || '', createdAt: now, updatedAt: now });
      await this.writeConfig(validateConfig(config), true);
      return config.projects.at(-1);
    });
  }

  async update(id, changes) {
    return this.withLock(async () => {
      const config = await this.load();
      const index = config.projects.findIndex((item) => item.id === id);
      if (index < 0) throw new Error('Project niet gevonden.');
      if (changes.path && config.projects.some((item) => item.id !== id && item.path === changes.path)) throw new Error('Dit pad is al geregistreerd.');
      if (changes.name && config.projects.some((item) => item.id !== id && item.name.toLocaleLowerCase() === changes.name.trim().toLocaleLowerCase())) throw new Error('Deze projectnaam is al geregistreerd.');
      config.projects[index] = { ...config.projects[index], ...changes, updatedAt: new Date().toISOString() };
      await this.writeConfig(validateConfig(config), true);
      return config.projects[index];
    });
  }

  async recordOpened(id) {
    return this.withLock(async () => {
      const config = await this.load();
      const project = config.projects.find((item) => item.id === id);
      if (!project) throw new Error('Project niet gevonden.');
      project.lastOpenedAt = new Date().toISOString();
      await this.writeConfig(validateConfig(config), false);
      return project;
    });
  }

  async remove(id) {
    return this.withLock(async () => {
      const config = await this.load();
      const before = config.projects.length;
      config.projects = config.projects.filter((item) => item.id !== id);
      if (config.projects.length === before) throw new Error('Project niet gevonden.');
      await this.writeConfig(validateConfig(config), true);
    });
  }
}
