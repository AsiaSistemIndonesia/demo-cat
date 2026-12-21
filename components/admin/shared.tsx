'use client';
import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
export const fieldClass = 'w-full rounded-lg border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring disabled:opacity-60';
export function Field({ label, children }: { label: string; children: React.ReactNode }) { return <label className="flex flex-col gap-1.5 text-sm font-medium">{label}{children}</label>; }
export function Pill({ children, tone = 'neutral' }: { children: React.ReactNode; tone?: 'neutral' | 'good' | 'warning' }) { return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${tone === 'good' ? 'bg-emerald-50 text-emerald-800' : tone === 'warning' ? 'bg-amber-50 text-amber-800' : 'bg-secondary text-primary'}`}>{children}</span>; }
export function Modal({ title, close, children }: { title: string; close: () => void; children: React.ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = dialog.current; d?.showModal(); const previous = document.body.style.overflow; document.body.style.overflow = 'hidden'; return () => { document.body.style.overflow = previous; d?.close(); }; }, []);
  return <dialog ref={dialog} aria-labelledby="editor-title" onCancel={e => { e.preventDefault(); close(); }} onClick={e => { if (e.target === dialog.current) close(); }} className="fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-3xl overflow-auto rounded-2xl border bg-card p-0 text-foreground shadow-xl backdrop:bg-black/40"><header className="sticky top-0 z-10 flex items-center justify-between border-b bg-card px-6 py-4"><h2 id="editor-title" className="text-lg font-bold">{title}</h2><Button variant="ghost" size="icon" onClick={close} aria-label="Tutup dialog"><X /></Button></header><div className="p-6">{children}</div></dialog>;
}
export function Pager({ page, count, onChange }: { page: number; count: number; onChange: (page: number) => void }) {
  const pages = Math.max(1, Math.ceil(count / 10)); return <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground"><span>{count} data · Halaman {page} dari {pages}</span><div className="flex gap-2"><Button variant="outline" disabled={page <= 1} onClick={() => onChange(page - 1)}>Sebelumnya</Button><Button variant="outline" disabled={page >= pages} onClick={() => onChange(page + 1)}>Berikutnya</Button></div></div>;
}
export const at = (time: number) => new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Jakarta' }).format(time);
export async function mutate(resource: string, data: unknown) {
  const response = await fetch(`/api/demo/admin/${resource}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
  const body = await response.json(); if (!response.ok) throw new Error(body.error || 'Gagal menyimpan data'); return body;
}
