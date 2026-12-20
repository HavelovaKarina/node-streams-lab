const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { pipeline } = require('stream/promises');

const TMP_DIR = path.join(__dirname, 'tmp');
const SOURCE = path.join(TMP_DIR, 'big.log');
const BUFFER_GZ = path.join(TMP_DIR, 'big-buffer.gz');
const STREAM_GZ = path.join(TMP_DIR, 'big-stream.gz');
const TARGET_SIZE = 50 * 1024 * 1024;

function memoryRssMb() {
  return (process.memoryUsage().rss / 1024 / 1024).toFixed(2);
}

async function ensureTmp() {
  await fs.promises.mkdir(TMP_DIR, { recursive: true });
}

async function generateBigFile() {
  try {
    const stat = await fs.promises.stat(SOURCE);
    if (stat.size >= TARGET_SIZE) {
      console.log(`Файл уже существует: ${(stat.size / 1024 / 1024).toFixed(1)} МБ`);
      return;
    }
  } catch {}

  console.log('Генерация файла 50+ МБ...');
  const stream = fs.createWriteStream(SOURCE);
  const line =
    'Строка тестовых данных для бенчмарка потоков Node.js. 0123456789 ABCDEFGHIJKLMNOPQRSTUVWXYZ\n';

  let written = 0;
  let i = 0;

  await new Promise((resolve, reject) => {
    function writeMore() {
      let ok = true;
      while (ok && written < TARGET_SIZE) {
        const chunk = `${i++} ${line}`;
        written += Buffer.byteLength(chunk);
        ok = stream.write(chunk);
      }
      if (written >= TARGET_SIZE) {
        stream.end();
      } else if (!ok) {
        stream.once('drain', writeMore);
      } else {
        writeMore();
      }
    }

    stream.on('error', reject);
    stream.on('finish', resolve);
    writeMore();
  });

  console.log('Файл сгенерирован.');
}

async function compressBuffered() {
  const before = memoryRssMb();
  const start = Date.now();

  const data = await fs.promises.readFile(SOURCE);
  const gz = zlib.gzipSync(data, { level: 9 });
  await fs.promises.writeFile(BUFFER_GZ, gz);

  const elapsed = Date.now() - start;
  const after = memoryRssMb();

  console.log(
    `\nБуферизация: ${elapsed} мс, RSS до ${before} МБ, после ${after} МБ, размер gz ${(gz.length / 1024 / 1024).toFixed(2)} МБ`
  );
}

async function compressStreamed() {
  const before = memoryRssMb();
  const start = Date.now();

  await pipeline(
    fs.createReadStream(SOURCE),
    zlib.createGzip({ level: 9 }),
    fs.createWriteStream(STREAM_GZ)
  );

  const elapsed = Date.now() - start;
  const after = memoryRssMb();
  const stat = await fs.promises.stat(STREAM_GZ);

  console.log(
    `\nПотоки: ${elapsed} мс, RSS до ${before} МБ, после ${after} МБ, размер gz ${(stat.size / 1024 / 1024).toFixed(2)} МБ`
  );
}

async function main() {
  await ensureTmp();
  await generateBigFile();
  await compressBuffered();
  await compressStreamed();

  const s1 = await fs.promises.stat(BUFFER_GZ);
  const s2 = await fs.promises.stat(STREAM_GZ);
  console.log('\nРазмеры gz совпадают:', s1.size === s2.size);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});