const path = require('path');

function safeResolve(baseDir, fileName) {
  if (typeof fileName !== 'string' || fileName.length === 0) return null;
  if (fileName.includes('/') || fileName.includes('\\') || fileName.includes('\0')) {
    return null;
  }
  if (fileName !== path.basename(fileName)) return null;

  const base = path.resolve(baseDir);
  const full = path.resolve(base, fileName);
  if (full !== base && !full.startsWith(base + path.sep)) return null;
  return full;
}

module.exports = { safeResolve };