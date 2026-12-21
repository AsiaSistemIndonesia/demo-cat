import { notFound, redirect } from 'next/navigation';
import { requireMenu } from '@/lib/session';
import { isAdminMenu } from '@/lib/menu-access';
import { scopedAdminData } from '@/lib/access-data';
import { AdminWorkspace } from '@/components/admin/workspace';
export default async function Page({ params }: { params: Promise<{ module: string }> }) {
  const { module } = await params;
  if (module === 'hasil-ujian') redirect('/admin/analisis-hasil');
  if (!isAdminMenu(module)) notFound();
  const user = await requireMenu(module);
  return <AdminWorkspace key={module} module={module} initial={scopedAdminData(module, user)} />;
}
