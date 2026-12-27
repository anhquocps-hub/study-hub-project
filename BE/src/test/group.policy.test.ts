import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { GroupRole } from '@prisma/client';
import { can, canDeleteChannel, canManageMember, type GroupAction } from '../policies/group.policy.js';

const PERMISSIONS: Array<[action: GroupAction, owner: boolean, moderator: boolean, member: boolean]> = [
  ['channel.create', true, true, false],
  ['member.kick', true, true, false],
  ['member.ban', true, false, false],
  ['message.deleteOthers', true, true, false],
  ['member.changeRole', true, false, false],
  ['space.close', true, false, false],
  ['group.update', true, false, false],
  ['group.transfer', true, false, false],
  ['channel.update', true, true, false],
  ['member.approve', true, true, false],
];

const MANAGE: Array<[actor: GroupRole, target: GroupRole, expected: boolean]> = [
  ['OWNER', 'MODERATOR', true],
  ['OWNER', 'OWNER', false],
  ['MODERATOR', 'MEMBER', true],
  ['MODERATOR', 'MODERATOR', false],
  ['MODERATOR', 'OWNER', false],
  ['MEMBER', 'MEMBER', false],
];

test('ma trận quyền theo SRS 3.8', () => {
  for (const [action, owner, moderator, member] of PERMISSIONS) {
    assert.equal(can('OWNER', action), owner, `OWNER ${action}`);
    assert.equal(can('MODERATOR', action), moderator, `MODERATOR ${action}`);
    assert.equal(can('MEMBER', action), member, `MEMBER ${action}`);
    assert.equal(can(null, action), false, `người ngoài nhóm ${action}`);
  }
});

test('chỉ tác động tới người cấp thấp hơn', () => {
  for (const [actor, target, expected] of MANAGE) {
    assert.equal(canManageMember(actor, target), expected, `${actor} -> ${target}`);
  }
});

test('#general không ai xóa được, moderator chỉ xóa được kênh mình tự tạo', () => {
  const general = { isDefault: true, createdById: null };
  const byModerator = { isDefault: false, createdById: 'mod-1' };
  assert.equal(canDeleteChannel('OWNER', general, 'owner-1'), false);
  assert.equal(canDeleteChannel('OWNER', byModerator, 'owner-1'), true);
  assert.equal(canDeleteChannel('MODERATOR', byModerator, 'mod-1'), true);
  assert.equal(canDeleteChannel('MODERATOR', byModerator, 'mod-2'), false);
  // bị hạ quyền hoặc đã rời nhóm thì không xóa được, dù chính họ tạo
  assert.equal(canDeleteChannel('MEMBER', byModerator, 'mod-1'), false);
  assert.equal(canDeleteChannel(null, byModerator, 'mod-1'), false);
});
