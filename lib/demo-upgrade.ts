import dummyAccounts from '../data/participants-demo.json';
import type { Account, Store } from './types';
import { defaultAssignmentRule } from './eligibility';
import { seedDemoActivity } from './demo-activity';
import { seedParticipantDemo } from './demo-participant';
import { migrateAcat } from './acat-migration';
import { defaultRoleAccess } from './menu-access';

export function upgradeDemo(store: Store) {
  if ((store.demoRevision ?? 0) >= 6) return false;
  const ids = new Set(store.users.map(u => u.id)), emails = new Set(store.users.map(u => u.email));
  for (const user of dummyAccounts as Account[]) {
    if (!ids.has(user.id) && !emails.has(user.email)) store.users.push(structuredClone(user));
  }
  for (const user of store.users) {
    if (user.id === 'DEMO-PESERTA') {
      user.creditPoints ??= 120; user.ukomInvitations ??= ['UKOM-DEMO-2026'];
    } else if (user.id === 'DEMO-EVALUASI') {
      user.creditPoints ??= 80; user.ukomInvitations ??= ['UKOM-DEMO-2026'];
      if (store.users.some(other => other.id !== user.id && other.nip === user.nip)) user.nip = '199102022020012002';
    }
  }
  for (const exam of store.packages) {
    exam.assignmentRule ??= exam.slug === 'uji-kompetensi-kenaikan-ahli-muda'
      ? { ukomId: 'UKOM-DEMO-MUDA', minimumCredit: 150 }
      : { ...defaultAssignmentRule };
  }
  seedDemoActivity(store);
  seedParticipantDemo(store);
  migrateAcat(store);
  store.roleAccess ??= defaultRoleAccess();
  store.demoRevision = 6;
  return true;
}
