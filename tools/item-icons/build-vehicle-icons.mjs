// Called by --vehicles after reusing the inventory atlas cropper.
import { createRequire } from 'node:module';
import { readFile, mkdir, writeFile, readdir, unlink } from 'node:fs/promises';

const require = createRequire(new URL('../../resources/cyberrp/browser/package.json', import.meta.url));
const sharp = process.env.SHARP_PATH ? require(process.env.SHARP_PATH)
  : createRequire(require.resolve('vite-imagetools'))('sharp');
const output = new URL('./vehicle-icons/', import.meta.url);
const map = JSON.parse(await readFile(process.argv[2], 'utf8'));
await mkdir(output, { recursive: true });
let bytes = 0;
for (const [id, png] of Object.entries(map)) {
  if (!/^[\w.-]+$/.test(id)) throw new Error(`Invalid vehicle id: ${id}`);
  let buffer;
  search: for (const size of [128, 112, 96]) {
    for (let quality = 75; quality >= 40; quality -= 5) {
      buffer = await sharp(png).flip().resize(size, size, { fit: 'inside', withoutEnlargement: true })
        .webp({ quality, alphaQuality: 80, effort: 6 }).toBuffer();
      if (buffer.length <= 8192) break search;
    }
  }
  await writeFile(new URL(`${id}.webp`, output), buffer);
  bytes += buffer.length;
}
for (const file of await readdir(output)) {
  if (file.endsWith('.webp') && !Object.hasOwn(map, file.slice(0, -5))) await unlink(new URL(file, output));
}
console.log(`Vehicle icons: ${Object.keys(map).length}, ${bytes} bytes`);
