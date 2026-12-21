import { check, record, text } from './validation';
import { assignmentPreview, reconcileAssignments } from './eligibility';
import type { Store } from './types';

type ParticipantPatch = { userId: string; creditPoints?: number; ukomInvitations?: string[] };

function validateRows(store: Store, input: unknown): ParticipantPatch[] {
  check(Array.isArray(input) && input.length > 0 && input.length <= 10000, 'Impor harus berisi 1–10.000 baris');
  const byNip = new Map<string, typeof store.users>();
  for (const user of store.users) {
    if (user.role !== 'peserta') continue;
    const users = byNip.get(user.nip) ?? []; users.push(user); byNip.set(user.nip, users);
  }
  const seen = new Set<string>();
  return input.map((value, index) => {
    const row = record(value), label = `Baris ${index + 1}`;
    const nip = text(row.nip, `${label}: NIP`, 18, 18);
    check(/^\d{18}$/.test(nip), `${label}: NIP harus 18 digit dalam bentuk teks`);
    check(!seen.has(nip), `${label}: NIP berulang dalam file`); seen.add(nip);
    const users = byNip.get(nip);
    check(users?.length === 1, `${label}: NIP ${nip} ${users?.length ? 'tercatat pada lebih dari satu akun' : 'tidak ditemukan'}`);
    check(row.creditPoints !== undefined || row.ukomInvitations !== undefined, `${label}: isi angka kredit atau daftar undangan`);
    const patch: ParticipantPatch = { userId: users[0].id };
    if (row.creditPoints !== undefined) {
      check(typeof row.creditPoints === 'number' && Number.isFinite(row.creditPoints) && row.creditPoints >= 0 && row.creditPoints <= 1000000, `${label}: angka kredit harus berupa angka 0–1.000.000`);
      patch.creditPoints = row.creditPoints;
    }
    if (row.ukomInvitations !== undefined) {
      check(Array.isArray(row.ukomInvitations) && row.ukomInvitations.length <= 100, `${label}: undangan harus berupa daftar kode ukom`);
      patch.ukomInvitations = [...new Set(row.ukomInvitations.map(code => text(code, `${label}: kode undangan`, 1, 100)))];
    }
    return patch;
  });
}

function applyPatches(store: Store, patches: ParticipantPatch[]) {
  const byId = new Map(store.users.map(user => [user.id, user]));
  for (const { userId, ...patch } of patches) Object.assign(byId.get(userId)!, patch);
  reconcileAssignments(store);
}

export function previewParticipantImport(store: Store, input: unknown) {
  const patches = validateRows(store, input), next = structuredClone(store);
  reconcileAssignments(store); applyPatches(next, patches);
  return {
    count: patches.length,
    packages: next.packages.map(exam => {
      const before = new Set(store.packages.find(p => p.slug === exam.slug)?.participantIds ?? []);
      const after = new Set(exam.participantIds), preview = assignmentPreview(next, exam.assignmentRule, exam.slug);
      return { slug: exam.slug, title: exam.title, before: before.size, after: after.size, eligible: preview.eligibleCount, retained: preview.retainedCount,
        added: [...after].filter(id => !before.has(id)).length, removed: [...before].filter(id => !after.has(id)).length };
    }),
  };
}
export type ImportPreview = ReturnType<typeof previewParticipantImport>;
export function applyParticipantImport(store: Store, input: unknown) {
  const preview = previewParticipantImport(store, input);
  applyPatches(store, validateRows(store, input)); return preview;
}

/** Preserve NIP as text, including leading zeroes; supports quoted CSV fields. */
export function parseParticipantFile(raw: string, format: 'json' | 'csv'): unknown[] {
  if (format === 'json') {
    let rows: unknown;
    try { rows = JSON.parse(raw.replace(/^\uFEFF/, '')); } catch { throw new Error('JSON tidak valid'); }
    check(Array.isArray(rows), 'File JSON harus berisi array peserta'); return rows;
  }
  const rows: string[][] = []; let row: string[] = [], cell = '', quoted = false;
  const source = raw.replace(/^\uFEFF/, '');
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (char === '"') {
      if (quoted && source[i + 1] === '"') { cell += '"'; i++; } else quoted = !quoted;
    } else if (!quoted && char === ',') { row.push(cell.trim()); cell = ''; }
    else if (!quoted && (char === '\n' || char === '\r')) {
      row.push(cell.trim()); cell = ''; if (row.some(Boolean)) rows.push(row); row = [];
      if (char === '\r' && source[i + 1] === '\n') i++;
    } else cell += char;
  }
  check(!quoted, 'Tanda kutip pada CSV belum ditutup');
  row.push(cell.trim()); if (row.some(Boolean)) rows.push(row);
  const headers = rows.shift() ?? [];
  check(headers.includes('nip') && (headers.includes('creditPoints') || headers.includes('ukomInvitations')), 'Header CSV: nip,creditPoints,ukomInvitations');
  check(new Set(headers).size === headers.length, 'Header CSV tidak boleh berulang');
  return rows.map((values, index) => {
    check(values.length === headers.length, `Baris CSV ${index + 2}: jumlah kolom tidak sesuai header`);
    const fields = Object.fromEntries(headers.map((header, i) => [header, values[i]]));
    const result: Record<string, unknown> = { nip: fields.nip };
    if (headers.includes('creditPoints') && fields.creditPoints !== '') {
      check(/^\d+(\.\d+)?$/.test(fields.creditPoints), `Baris CSV ${index + 2}: angka kredit tidak valid`);
      result.creditPoints = Number(fields.creditPoints);
    }
    if (headers.includes('ukomInvitations')) result.ukomInvitations = fields.ukomInvitations.split(';').map(v => v.trim()).filter(Boolean);
    return result;
  });
}
