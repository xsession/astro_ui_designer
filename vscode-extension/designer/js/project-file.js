// Reading and writing designer project files (.astro-ui.json).
//
// Opening checks that a file really is a designer project and says what is wrong in plain words.
// Saving writes back to the same file where the browser allows it (File System Access API),
// and falls back to a download elsewhere.
import { PROJECT_SCHEMA_VERSION } from './model.js';

export const PROJECT_FILE_SUFFIX = '.astro-ui.json';
const MAX_NODE_DEPTH = 400;
// Characters a file name cannot hold on Windows, macOS or Linux, plus control characters.
const UNSAFE_FILE_CHARACTERS = new RegExp('[\\\\/:*?"<>|' + String.fromCharCode(0) + '-' + String.fromCharCode(31) + ']+', 'g');

/** An error whose message is written for the person opening the file. */
export class ProjectFileError extends Error {
  constructor(message) { super(message); this.name = 'ProjectFileError'; }
}

const isRecord = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

function checkNode(node, where, depth = 0) {
  if (!isRecord(node) || typeof node.type !== 'string' || !node.type) throw new ProjectFileError(`${where} contains a layer that is not valid (it has no type).`);
  if (depth > MAX_NODE_DEPTH) throw new ProjectFileError(`${where} is nested too deeply to open.`);
  if (node.children == null) return;
  if (!Array.isArray(node.children)) throw new ProjectFileError(`${where} contains a layer ("${node.name || node.type}") whose children are not a list.`);
  for (const child of node.children) checkNode(child, where, depth + 1);
}

/**
 * Checks that `value` has the shape of a designer project and returns the project object.
 * Throws ProjectFileError with a message for the user otherwise.
 */
export function validateProjectData(value) {
  // The interchange export wraps the project; accept it so the file opens either way.
  const project = isRecord(value) && value.format === 'astro-ui-interchange' && isRecord(value.project) ? value.project : value;
  if (!isRecord(project)) throw new ProjectFileError('it does not contain a designer project.');
  if (project.mxfile || project.mxGraphModel) throw new ProjectFileError('it is a Draw.io diagram. Open it in the Interchange panel instead.');
  if (!Array.isArray(project.pages)) throw new ProjectFileError('it does not contain a designer project (no pages were found). Source folders open with File > Import Existing Project; Draw.io and other design files open in the Interchange panel.');
  const version = project.schemaVersion;
  if (version != null && (!Number.isFinite(Number(version)) || Number(version) < 1)) throw new ProjectFileError('its format version is not valid.');
  if (Number(version) > PROJECT_SCHEMA_VERSION) throw new ProjectFileError(`it was saved by a newer version of the designer (file format ${version}, this version reads up to ${PROJECT_SCHEMA_VERSION}). Update the designer to open it.`);
  project.pages.forEach((page, index) => {
    const where = `Page ${index + 1}${isRecord(page) && page.name ? ` ("${page.name}")` : ''}`;
    if (!isRecord(page)) throw new ProjectFileError(`${where} is not valid.`);
    if (!isRecord(page.root)) throw new ProjectFileError(`${where} has no content tree.`);
    checkNode(page.root, where);
  });
  if (project.components != null && !Array.isArray(project.components)) throw new ProjectFileError('its component list is not valid.');
  for (const [index, component] of (project.components || []).entries()) {
    if (!isRecord(component) || !isRecord(component.root)) throw new ProjectFileError(`Component ${index + 1} has no content tree.`);
    checkNode(component.root, `Component ${index + 1}${component.name ? ` ("${component.name}")` : ''}`);
  }
  return project;
}

/** Parses the text of a project file. The error message never exposes internals. */
export function parseProjectFile(text, fileName = 'The file') {
  const label = fileName || 'The file';
  let value;
  try { value = JSON.parse(String(text)); }
  catch { throw new ProjectFileError(`${label} is not a designer project: it is not valid JSON.`); }
  try { return validateProjectData(value); }
  catch (error) {
    if (error instanceof ProjectFileError) throw new ProjectFileError(`${label} cannot be opened: ${error.message}`);
    throw error;
  }
}

export function projectFileName(project) {
  const base = String(project?.name || 'astro-ui-project').replace(UNSAFE_FILE_CHARACTERS, '-').replace(/^[.\s]+|[.\s]+$/g, '') || 'astro-ui-project';
  return base.endsWith(PROJECT_FILE_SUFFIX) ? base : `${base}${PROJECT_FILE_SUFFIX}`;
}

const PICKER_TYPES = [{ description: 'Designer project', accept: { 'application/json': ['.json'] } }];

/** True when the browser can write back to a chosen file. Automated browsers cannot drive the dialog. */
export function canPickFiles(scope = globalThis) {
  return typeof scope.showSaveFilePicker === 'function' && typeof scope.showOpenFilePicker === 'function' && !scope.navigator?.webdriver && !scope.__ASTRO_UI_VSCODE__;
}
// The browser refuses a picker that was not started by a click or key press; callers then fall back.
const refusedWithoutGesture = error => error?.name === 'SecurityError' || error?.name === 'NotAllowedError';
const cancelled = error => error?.name === 'AbortError';

/**
 * Lets the user choose a project file.
 * @returns {Promise<{handle: object, name: string, text: string}|null|undefined>}
 *   null when the user closed the dialog, undefined when no picker is available here.
 */
export async function pickProjectFile(scope = globalThis) {
  if (!canPickFiles(scope)) return undefined;
  try {
    const [handle] = await scope.showOpenFilePicker({ types: PICKER_TYPES, multiple: false });
    const file = await handle.getFile();
    return { handle, name: file.name, text: await file.text() };
  } catch (error) {
    if (cancelled(error)) return null;
    if (refusedWithoutGesture(error)) return undefined;
    throw error;
  }
}

/**
 * Writes `text` to the project's file.
 * @param {{ handle?: object|null, saveAs?: boolean, suggestedName: string, text: string, download: (name: string, text: string) => void }} options
 * @returns {Promise<{ saved: boolean, handle: object|null, name: string, downloaded: boolean }>}
 *   saved is false only when the user closed the dialog.
 */
export async function writeProjectFile({ handle = null, saveAs = false, suggestedName, text, download }, scope = globalThis) {
  // a file of the open workspace (a display's screen in the embeddyn Lab): written through the workspace API
  if (handle?.workspacePath && !saveAs) {
    const writable = await handle.createWritable();
    await writable.write(text);
    await writable.close();
    return { saved: true, handle, name: handle.name || suggestedName, downloaded: false };
  }
  if (canPickFiles(scope)) {
    try {
      const target = handle && !saveAs ? handle : await scope.showSaveFilePicker({ suggestedName, types: PICKER_TYPES });
      const writable = await target.createWritable();
      await writable.write(text);
      await writable.close();
      return { saved: true, handle: target, name: target.name || suggestedName, downloaded: false };
    } catch (error) {
      if (cancelled(error)) return { saved: false, handle, name: '', downloaded: false };
      if (!refusedWithoutGesture(error)) throw error;
    }
  }
  download(suggestedName, text);
  return { saved: true, handle: null, name: suggestedName, downloaded: true };
}
