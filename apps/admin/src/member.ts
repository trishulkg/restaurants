import { can, type Permission, type StaffMember } from '@trishul/shared';
import { createContext, use } from 'react';

export const MemberContext = createContext<StaffMember | null>(null);
/** Whether the logged-in person may do this. The server checks again. */
export function useCan() {
  const member = use(MemberContext)!;
  return (permission: Permission) => can(member.role, permission);
}
