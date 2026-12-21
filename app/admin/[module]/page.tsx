import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/session';
import { adminData } from '@/lib/repository';
import { AdminView } from '@/components/admin/admin-view';
export default async function Page({ params }: { params: Promise<{ module: string }> }) { await requireUser('admin'); const { module } = await params; if (!['dashboard', 'bank-soal', 'paket-ujian', 'hasil-ujian', 'pengawasan'].includes(module)) notFound(); return <AdminView key={module} module={module} initial={adminData()} />; }
