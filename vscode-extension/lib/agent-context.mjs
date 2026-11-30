import { constants } from 'node:fs';
import { lstat, open, readdir, realpath } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const MAX_FILE_CHARS = 4000;
const MAX_METADATA_BYTES = 4096;
const MAX_SKILLS_PER_TURN = 4;
const SKILL_ID = /^[a-z0-9][a-z0-9-]{0,63}$/;
const missing = error => ['ENOENT', 'ENOTDIR', 'ELOOP'].includes(error.code);

function personalRoot(env) {
  return env.AUD_AGENT_HOME || path.join(env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), 'astro-ui-designer');
}

async function directory(root, segments = []) {
  if (!root) return '';
  try {
    let current = await realpath(root);
    if (!(await lstat(current)).isDirectory()) return '';
    for (const segment of segments) {
      current = path.join(current, segment);
      if (!(await lstat(current)).isDirectory()) return '';
    }
    return current;
  } catch (error) {
    if (missing(error)) return '';
    throw error;
  }
}

async function readMarkdown(dir, filename, byteLimit) {
  if (!dir) return null;
  const file = path.join(dir, filename);
  try {
    if (!(await lstat(file)).isFile()) return null;
    const handle = await open(file, constants.O_RDONLY | (constants.O_NOFOLLOW || 0) | (constants.O_NONBLOCK || 0));
    try {
      const info = await handle.stat();
      if (!info.isFile()) return null;
      const buffer = Buffer.alloc(Math.min(info.size, byteLimit));
      let offset = 0;
      while (offset < buffer.length) {
        const { bytesRead } = await handle.read(buffer, offset, buffer.length - offset, offset);
        if (!bytesRead) break;
        offset += bytesRead;
      }
      return { text: buffer.subarray(0, offset).toString('utf8').replace(/^\uFEFF/, ''), more: info.size > byteLimit };
    } finally {
      await handle.close();
    }
  } catch (error) {
    if (missing(error)) return null;
    throw error;
  }
}

function skillMarkdown(text) {
  const frontmatter = /^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(text);
  const description = frontmatter?.[1].match(/^description:[ \t]*(.*)((?:\r?\n[ \t]+[^\r\n]*)*)/m);
  let about = description?.[1].trim() || '';
  if (/^[|>][+-]?$/.test(about)) about = description[2].trim().replace(/\s+/g, ' ');
  about = about.replace(/^(['"])(.*)\1$/, '$2');
  return { description: about.slice(0, 240), body: frontmatter ? text.slice(frontmatter[0].length) : text };
}

async function discoverSkills(root, segments, scope) {
  const dir = await directory(root, segments);
  if (!dir) return [];
  const skills = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const id = entry.name;
    if (!entry.isDirectory() || !SKILL_ID.test(id)) continue;
    const skillDir = await directory(dir, [id]);
    const file = await readMarkdown(skillDir, 'SKILL.md', MAX_METADATA_BYTES);
    if (file?.text.trim()) skills.push({ id, scope, dir: skillDir, description: skillMarkdown(file.text).description });
  }
  return skills;
}

function bounded(file, label, notices, skill = false) {
  if (!file) return '';
  const text = (skill ? skillMarkdown(file.text).body : file.text).trim();
  if (file.more || text.length > MAX_FILE_CHARS) notices.push(`${label} was shortened to fit the agent context.`);
  return text.slice(0, MAX_FILE_CHARS).trimEnd();
}

export async function loadAgentContext({ projectRoot = '', selected = [], env = process.env } = {}) {
  if (!Array.isArray(selected) || selected.length > MAX_SKILLS_PER_TURN ||
      selected.some(id => typeof id !== 'string' || !SKILL_ID.test(id))) {
    throw new Error(`Select up to ${MAX_SKILLS_PER_TURN} skills using their folder names.`);
  }
  const personal = personalRoot(env);
  const [personalDir, projectDir, personalSkills, projectSkills] = await Promise.all([
    directory(personal), directory(projectRoot),
    discoverSkills(personal, ['skills'], 'personal'),
    discoverSkills(projectRoot, ['.agents', 'skills'], 'project'),
  ]);
  const catalog = new Map([...personalSkills, ...projectSkills].map(skill => [skill.id, skill]));
  const notices = [];
  const instructions = [];
  for (const [scope, dir] of [['personal', personalDir], ['project', projectDir]]) {
    const content = bounded(await readMarkdown(dir, 'AGENTS.md', MAX_FILE_CHARS * 4), `${scope} AGENTS.md`, notices);
    if (content) instructions.push({ scope, content });
  }
  const skills = [];
  for (const id of new Set(selected)) {
    const skill = catalog.get(id);
    if (!skill) throw new Error(`Skill "${id}" is unavailable. Refresh the skills list and select an available skill.`);
    const content = bounded(await readMarkdown(skill.dir, 'SKILL.md', MAX_FILE_CHARS * 4), `Skill "${id}"`, notices, true);
    if (!content) throw new Error(`Skill "${id}" has no instructions.`);
    skills.push({ id, scope: skill.scope, content });
  }
  skills.sort((a, b) => Number(a.scope === 'project') - Number(b.scope === 'project'));
  return {
    instructions, skills, notices, projectAttached: Boolean(projectDir), maxSkills: MAX_SKILLS_PER_TURN,
    catalog: [...catalog.values()].sort((a, b) => a.id.localeCompare(b.id)).map(({ id, scope, description }) => ({ id, scope, description })),
  };
}

export function workspaceAgentContext(data, connectedRoot) {
  const requested = typeof data?.workspaceRoot === 'string' ? data.workspaceRoot : '';
  const projectRoot = requested && connectedRoot && path.resolve(requested) === path.resolve(connectedRoot) ? connectedRoot : '';
  return loadAgentContext({ projectRoot, selected: data?.skills });
}
