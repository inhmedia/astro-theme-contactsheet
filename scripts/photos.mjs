/**
 * Makes the demo photos again: npm run photos, or npm run photos -- orchard for one series.
 *
 * The pictures come from the ray tracer in scripts/render/, which needs a C compiler (cc).
 * All 38 take about 70 minutes of processor time, shared by up to eight at once. Finished
 * renders are kept in node_modules/.cache/photos/; delete that folder to start over.
 *
 * Your own photos don't need this. Put them in src/content/series/<name>/.
 */
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, openSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = fileURLToPath(new URL('..', import.meta.url));
const cache = join(root, 'node_modules/.cache/photos');
const program = join(cache, 'render');
const MAX_BYTES = 250_000;

const six = Array(6).fill([1800, 1200]);
/** slug: [scene number in the renderer, number of the first frame, samples per pixel side, sizes] */
const series = {
  arcade: [4, 7, 4, six],
  stairwells: [0, 13, 4, six],
  'low-water': [1, 1, 4, six],
  kitchen: [3, 19, 4, six],
  ridge: [2, 25, 4, six],
  orchard: [5, 3, 5, [[1200, 1800], [1800, 1200], [1200, 1800], [1800, 1200], [1800, 1800], [1800, 1800], [1200, 1800], [1800, 1800]]],
};

function render(scene, frame, samples, [width, height]) {
  const file = join(cache, `${scene}-${frame}.ppm`);
  if (existsSync(file)) return Promise.resolve(file);
  const part = `${file}.part`;
  return new Promise((done, fail) => {
    spawn('nice', ['-n', '10', program, scene, frame, samples, width, height].map(String), { stdio: ['ignore', openSync(part, 'w'), 'inherit'] }).on('close', (code) => {
      if (code) return fail(new Error(`render ${scene} ${frame} failed`));
      renameSync(part, file);
      done(file);
    });
  });
}

/** Saves a render as the best JPEG that stays under the size limit. */
async function save(file, target) {
  const bytes = readFileSync(file);
  const [header, kind, width, height] = bytes.subarray(0, 40).toString('latin1').match(/^P([56])\n(\d+) (\d+)\n255\n/);
  const raw = { width: Number(width), height: Number(height), channels: kind === '5' ? 1 : 3 };
  for (let quality = 88; ; quality -= 2) {
    const jpeg = await sharp(bytes.subarray(header.length), { raw }).jpeg({ quality, mozjpeg: true }).toBuffer();
    if (jpeg.length > MAX_BYTES && quality > 40) continue;
    writeFileSync(target, jpeg);
    console.log(`${target.slice(root.length)}  ${width}x${height}  quality ${quality}  ${Math.round(jpeg.length / 1000)} KB`);
    return;
  }
}

mkdirSync(cache, { recursive: true });
execFileSync('cc', ['-O3', '-o', program, join(root, 'scripts/render/render.c'), '-lm'], { stdio: 'inherit' });

const wanted = process.argv.slice(2);
for (const name of wanted) if (!series[name]) throw new Error(`There is no demo series called "${name}". Pick from ${Object.keys(series).join(', ')}.`);
const jobs = Object.entries(series)
  .filter(([slug]) => !wanted.length || wanted.includes(slug))
  .flatMap(([slug, [scene, first, samples, sizes]]) => sizes.map((size, frame) => ({ slug, scene, frame, samples, size, number: first + frame })));

await Promise.all(
  Array.from({ length: Math.min(8, Math.max(1, availableParallelism() - 2)) }, async () => {
    for (let job; (job = jobs.shift()); ) {
      const folder = join(root, 'src/content/series', job.slug);
      mkdirSync(folder, { recursive: true });
      await save(await render(job.scene, job.frame, job.samples, job.size), join(folder, `${job.slug}-${job.number}.jpg`));
    }
  }),
);
