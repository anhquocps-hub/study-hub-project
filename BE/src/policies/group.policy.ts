import type { GroupRole } from '@prisma/client';

export type GroupAction =
  | 'group.update'
  | 'group.transfer'
  | 'space.close'
  | 'channel.create'
  | 'channel.update'
  | 'member.approve'
  | 'member.invite'
  | 'member.kick'
  | 'member.ban'
  | 'member.changeRole'
  | 'message.deleteOthers'
  | 'message.pin';

const MATRIX: Record<GroupAction, readonly GroupRole[]> = {
  'group.update': ['OWNER'],
  'group.transfer': ['OWNER'],
  'space.close': ['OWNER'],
  'channel.create': ['OWNER', 'MODERATOR'],
  'channel.update': ['OWNER', 'MODERATOR'],
  'member.approve': ['OWNER', 'MODERATOR'],
  'member.invite': ['OWNER', 'MODERATOR'],
  'member.kick': ['OWNER', 'MODERATOR'],
  'member.ban': ['OWNER'],
  'member.changeRole': ['OWNER'],
  'message.deleteOthers': ['OWNER', 'MODERATOR'],
  'message.pin': ['OWNER', 'MODERATOR'],
};

const RANK: Record<GroupRole, number> = { OWNER: 3, MODERATOR: 2, MEMBER: 1 };

export function can(role: GroupRole | null | undefined, action: GroupAction): boolean {
  return role != null && MATRIX[action].includes(role);
}

/** Kick/ban/đổi role: người thực hiện phải có cấp cao hơn người bị tác động. */
export function canManageMember(actor: GroupRole, target: GroupRole): boolean {
  return RANK[actor] > RANK[target];
}

export function canDeleteChannel(
  role: GroupRole | null | undefined,
  channel: { isDefault: boolean; createdById: string | null },
  actorId: string,
): boolean {
  if (channel.isDefault) return false;
  if (role === 'OWNER') return true;
  return role === 'MODERATOR' && channel.createdById === actorId;
}
