// Writes .br and .gz next to every text asset in apps/web/dist, so the server never compresses at run time.
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { brotliCompressSync, gzipSync, constants } from 'node:zlib';

const root = path.resolve(process.argv[2] ?? 'dist');
let n = 0;
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const f = path.join(dir, name);
    if (statSync(f).isDirectory()) walk(f);
    // index.html is adjusted at run time (absolute share-image URL), so it is not precompressed.
    else if (/\.(js|css|svg|json|webmanifest|txt)$/.test(name) && statSync(f).size > 1024) {
      const b = readFileSync(f);
      writeFileSync(`${f}.br`, brotliCompressSync(b, { params: { [constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_SIZE_HINT]: b.length } }));
      writeFileSync(`${f}.gz`, gzipSync(b, { level: 9 }));
      n++;
    }
  }
};
walk(root);
console.log(`precompressed ${n} files`);
