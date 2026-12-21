import { redirect } from 'next/navigation';
import { requireAdminUser } from '@/lib/session';
import { landingPath } from '@/lib/menu-access';
export default async function Page() { const user = await requireAdminUser(); redirect(landingPath(user.allowedMenus ?? [])); }
