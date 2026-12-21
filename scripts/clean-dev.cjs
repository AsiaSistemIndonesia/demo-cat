const fs = require('node:fs');
const path = require('node:path');

const project = fs.realpathSync(path.resolve(__dirname, '..'));
const target = path.join(project, '.next', 'dev');

if (!fs.existsSync(target)) {
  console.log('Cache development sudah bersih.');
  process.exit(0);
}

// Only remove generated development files inside this project, never runtime data.
if (fs.realpathSync(target) !== target) {
  throw new Error('Cache menunjuk ke lokasi lain. Pembersihan dibatalkan.');
}
if (fs.existsSync(path.join(target, 'lock'))) {
  throw new Error('Hentikan npm run dev terlebih dahulu sebelum membersihkan cache.');
}

fs.rmSync(target, { recursive: true, force: true });
console.log('Cache .next/dev dibersihkan. Jalankan npm run dev kembali.');
