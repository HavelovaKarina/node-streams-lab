const express = require('express');
const fs = require('fs');
const path = require('path');

const { safeResolve } = require('./services/path');
const { streamFile } = require('./services/stream');
const { prepareFiles, createArchive } = require('./services/archive');

const app = express();
const PORT = process.env.PORT || 3000;

const MEDIA_DIR = path.join(__dirname, 'media');
const FILES_DIR = path.join(__dirname, 'files');
const PUBLIC_DIR = path.join(__dirname, 'public');

app.use(express.static(PUBLIC_DIR));

async function listFiles(dir) {
  try {
    const names = await fs.promises.readdir(dir);
    const result = [];
    for (const name of names) {
      const full = path.join(dir, name);
      const stat = await fs.promises.stat(full);
      if (stat.isFile()) {
        result.push({ name, size: stat.size });
      }
    }
    return result;
  } catch {
    return [];
  }
}

app.get('/api/files', async (req, res) => {
  const files = await listFiles(FILES_DIR);
  res.json(files);
});

app.get('/api/media', async (req, res) => {
  const media = await listFiles(MEDIA_DIR);
  res.json(media);
});

app.get('/api/stream/:filename', async (req, res) => {
  const fileName = req.params.filename;
  const fullPath = safeResolve(MEDIA_DIR, fileName);

  if (!fullPath) {
    return res.status(400).json({ error: 'Некорректное имя файла' });
  }

  let stat;
  try {
    stat = await fs.promises.stat(fullPath);
  } catch {
    return res.status(404).json({ error: 'Файл не найден' });
  }

  if (!stat.isFile()) {
    return res.status(400).json({ error: 'Это не файл' });
  }

  await streamFile(req, res, fullPath, stat);
});

app.get('/api/archive', async (req, res) => {
  const raw = req.query.files;
  const files = Array.isArray(raw) ? raw : raw ? [raw] : [];

  if (files.length === 0) {
    return res.status(400).json({ error: 'Не выбраны файлы' });
  }

  const prepared = await prepareFiles(FILES_DIR, files);
  if (prepared.error) {
    return res.status(prepared.error).json({ error: prepared.message });
  }

  createArchive(res, prepared.files);
});

app.listen(PORT, () => {
  console.log(`Сервер запущен: http://localhost:${PORT}`);
});