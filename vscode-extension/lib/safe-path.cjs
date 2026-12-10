'use strict';
// Path and file helpers shared by the designer host and the VS Code extension.
// Kept as CommonJS so both the extension (require) and the ES modules (import) can load it.
const fs = require('node:fs');
const path = require('node:path');

const MAX_LINK_HOPS = 40;

/**
 * Follows symbolic links. For a path that does not exist yet (a file about to be created) the
 * nearest existing ancestor is resolved and the missing part appended. A dangling link is
 * followed to where it points, so it cannot be used to create a file somewhere else.
 */
function realPath(target) {
  let current = path.resolve(String(target));
  const missing = [];
  let hops = 0;
  for (;;) {
    try {
      return path.join(fs.realpathSync(current), ...missing);
    } catch (error) {
      if (error.code !== 'ENOENT' && error.code !== 'ENOTDIR') throw error;
      let link = null;
      try { if (fs.lstatSync(current).isSymbolicLink()) link = fs.readlinkSync(current); } catch {}
      if (link !== null) {
        if (++hops > MAX_LINK_HOPS) throw new Error('Too many symbolic links');
        current = path.resolve(path.dirname(current), link);
        continue;
      }
      const parent = path.dirname(current);
      if (parent === current) return path.join(current, ...missing);
      missing.unshift(path.basename(current));
      current = parent;
    }
  }
}

/** Throws unless `target` is `root` or inside it once symbolic links are followed. Returns `target`. */
function assertInsideRoot(root, target, message = 'Path escapes workspace through a symbolic link') {
  const realRoot = realPath(root);
  const real = realPath(target);
  if (real !== realRoot && !real.startsWith(realRoot + path.sep)) throw new Error(message);
  return target;
}

/**
 * Replaces a file in one step: the text goes to a temporary file next to the target, which is
 * then renamed over it. A crash or a full disk never leaves a half-written source file.
 * Falls back to writing in place where a rename over the target is refused (a file held open
 * on Windows, a mount that is a single file).
 */
function writeFileAtomic(file, text) {
  const data = String(text);
  let target = file;
  try { target = fs.realpathSync(file); } catch {}
  let mode = 0o666;
  try { mode = fs.statSync(target).mode & 0o777; } catch {}
  const temporary = path.join(path.dirname(target), `.${path.basename(target)}.${process.pid}.${Date.now().toString(36)}.tmp`);
  try {
    fs.writeFileSync(temporary, data, { encoding: 'utf8', mode });
    fs.renameSync(temporary, target);
  } catch (error) {
    try { fs.rmSync(temporary, { force: true }); } catch {}
    if (!['EPERM', 'EBUSY', 'EACCES', 'EXDEV'].includes(error.code)) throw error;
    fs.writeFileSync(target, data, 'utf8');
  }
  return Buffer.byteLength(data);
}

module.exports = { realPath, assertInsideRoot, writeFileAtomic };
