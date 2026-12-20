const fs = require('fs');
const archiver = require('archiver');
const { safeResolve } = require('./path');

async function prepareFiles(baseDir, fileNames) {
  const files = [];
  for (const name of fileNames) {
    const fullPath = safeResolve(baseDir, name);
    if (!fullPath) {
      return { error: 400, message: `Недопустимое имя файла: ${name}` };
    }

    let stat;
    try {
      stat = await fs.promises.stat(fullPath);
    } catch {
      return { error: 404, message: `Файл не найден: ${name}` };
    }

    if (!stat.isFile()) {
      return { error: 400, message: `Это не файл: ${name}` };
    }

    files.push({ name, fullPath, size: stat.size });
  }
  return { files };
}

function createArchive(res, files) {
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', 'attachment; filename="bundle.zip"');

  const archive = archiver('zip', { zlib: { level: 9 } });

  archive.on('warning', (err) => {
    if (err.code === 'ENOENT') {
      console.warn('Предупреждение архиватора:', err);
    } else {
      throw err;
    }
  });

  archive.on('error', (err) => {
    console.error('Ошибка архивации:', err);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Ошибка сборки архива' });
    } else {
      res.end();
    }
  });

  archive.pipe(res);

  const manifest = [
    `Дата сборки: ${new Date().toISOString()}`,
    `Количество файлов: ${files.length}`,
    'Список файлов:',
    ...files.map((f) => `- ${f.name} (${f.size} байт)`),
  ].join('\n');

  archive.append(manifest, { name: 'manifest.txt' });

  for (const f of files) {
    archive.file(f.fullPath, { name: f.name });
  }

  let finished = false;

  const onClose = () => {
    if (!finished && !res.writableEnded) {
      archive.abort();
    }
  };

  res.on('close', onClose);

  archive
    .finalize()
    .then(() => {
      finished = true;
      res.off('close', onClose);
    })
    .catch((err) => {
      finished = true;
      console.error('Ошибка finalize:', err);
      if (!res.headersSent) {
        res.status(500).json({ error: 'Ошибка сборки архива' });
      } else {
        res.end();
      }
    });
}

module.exports = { prepareFiles, createArchive };