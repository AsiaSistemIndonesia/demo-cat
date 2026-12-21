import Link from 'next/link';
import { AppShell } from '@/components/app-shell';
import { requireUser } from '@/lib/session';
import { landingPath } from '@/lib/menu-access';
export default async function Page() {
  const user = await requireUser(), home = landingPath(user.allowedMenus ?? []);
  return <AppShell user={user}><main className="mx-auto max-w-2xl space-y-4 p-8"><h1 className="text-2xl font-bold">Akses menu tidak tersedia</h1><p className="text-sm text-muted-foreground">Role akun Anda belum diberikan hak akses ke menu ini. Hubungi administrator untuk menyesuaikan pemetaan role dari SSO.</p>{home !== '/akses-ditolak' && <Link href={home} className="inline-flex rounded-lg bg-primary px-4 py-2 text-sm text-white">Kembali ke menu yang diizinkan</Link>}</main></AppShell>;
}
