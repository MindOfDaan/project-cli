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
    for (const field of ['description', 'category', 'createdAt', 'updatedAt']) {
      if (project[field] !== undefined && typeof project[field] !== 'string') {
        throw new Error(`Ongeldig projectveld '${field}': waarde moet tekst zijn.`);
      }
    }
    if (seenPaths.has(project.path) || seenIds.has(project.id)) {
      throw new Error('Ongeldige configuratie: dubbele id of pad gevonden.');
    }
    seenPaths.add(project.path);
    seenIds.add(project.id);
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
      try { return validateConfig(JSON.parse(raw)); } catch (error) { throw new Error(`Configuratiebestand is ongeldig: ${error.message}`); }
    } catch (error) {
      if (error.code === 'ENOENT') { await this.save(createEmptyConfig(), false); return createEmptyConfig(); }
      throw error;
    }
  }

  async save(config, backup = true) {
    await this.ensureDirectory();
    const complete = validateConfig(config);
    try {
      await fs.access(this.configPath);
      if (backup) {
        const backupPath = `${this.configPath}.bak-${Date.now()}-${process.pid}`;
        await fs.copyFile(this.configPath, backupPath, fs.constants.COPYFILE_EXCL);
      }
    } catch (error) { if (error.code !== 'ENOENT' && error.code !== 'EEXIST') throw error; }

    const temp = `${this.configPath}.tmp-${process.pid}-${crypto.randomUUID()}`;
    try {
      await fs.writeFile(temp, `${JSON.stringify(complete, null, 2)}\n`, { mode: 0o600 });
      await fs.rename(temp, this.configPath);
    } catch (error) {
      await fs.rm(temp, { force: true });
      throw error;
    }
  }

  async add(project) {
    const config = await this.load();
    if (config.projects.some((item) => item.path === project.path)) throw new Error('Dit pad is al geregistreerd.');
    const now = new Date().toISOString();
    config.projects.push({ id: crypto.randomUUID(), name: project.name, path: project.path, description: project.description || '', category: project.category || '', createdAt: now, updatedAt: now });
    await this.save(config);
    return config.projects.at(-1);
  }

  async update(id, changes) {
    const config = await this.load();
    const index = config.projects.findIndex((item) => item.id === id);
    if (index < 0) throw new Error('Project niet gevonden.');
    if (changes.path && config.projects.some((item) => item.id !== id && item.path === changes.path)) throw new Error('Dit pad is al geregistreerd.');
    config.projects[index] = { ...config.projects[index], ...changes, updatedAt: new Date().toISOString() };
    await this.save(config);
    return config.projects[index];
  }

  async remove(id) {
    const config = await this.load();
    const before = config.projects.length;
    config.projects = config.projects.filter((item) => item.id !== id);
    if (config.projects.length === before) throw new Error('Project niet gevonden.');
    await this.save(config);
  }
}
