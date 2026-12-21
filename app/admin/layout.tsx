import { AppShell } from '@/components/app-shell';
import { requireAdminUser } from '@/lib/session';
export default async function AdminLayout({ children }: { children: React.ReactNode }) { const user = await requireAdminUser(); return <AppShell user={user}>{children}</AppShell>; }
