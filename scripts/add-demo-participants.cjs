require('./register.cjs');
const fs = require('node:fs');
const { hashPassword } = require('../lib/password.ts');
const filename = 'data/participants-demo.json';
if (!fs.existsSync(filename)) {
  const firstNames = ['Adi', 'Budi', 'Citra', 'Dian', 'Eka', 'Fajar', 'Gita', 'Hendra', 'Intan', 'Joko'];
  const lastNames = ['Pratama', 'Lestari', 'Saputra', 'Wulandari', 'Nugroho'];
  const institutions = ['Pemerintah Kota Bandung', 'Pemerintah Kota Surabaya', 'Pemerintah Provinsi Jawa Tengah', 'Kementerian Kesehatan', 'Kementerian Pendidikan'];
  const credits = [60, 85, 100, 120, 150, 180, 220];
  const passwordHash = hashPassword('PesertaDemo2026!');
  const users = Array.from({ length: 50 }, (_, i) => {
    const code = String(i + 1).padStart(3, '0');
    return { id: `DUMMY-PST-${code}`, name: `${firstNames[i % 10]} ${lastNames[Math.floor(i / 10)]}`, email: `peserta${code}@cat.demo`, username: `peserta${code}`, role: 'peserta',
      nip: `19900101202001${String(1000 + i)}`, institution: institutions[i % 5], passwordHash, creditPoints: credits[i % credits.length],
      ukomInvitations: i % 4 === 0 ? [] : i % 4 === 1 ? ['UKOM-DEMO-2026'] : i % 4 === 2 ? ['UKOM-DEMO-2026', 'UKOM-DEMO-MUDA'] : ['UKOM-DEMO-MUDA'] };
  });
  fs.writeFileSync(filename, JSON.stringify(users, null, 2));
}
const { upgradeDemo } = require('../lib/demo-upgrade.ts');
const { reconcileAssignments } = require('../lib/eligibility.ts');
const store = JSON.parse(fs.readFileSync('data/demo.json', 'utf8'));
if (upgradeDemo(store)) { reconcileAssignments(store); fs.writeFileSync('data/demo.json', JSON.stringify(store, null, 2)); }
console.log(`Seed tersedia: ${store.users.filter(u => u.role === 'peserta').length} peserta, termasuk 50 akun dummy. Runtime lama akan dimigrasikan otomatis tanpa menghapus hasil.`);
