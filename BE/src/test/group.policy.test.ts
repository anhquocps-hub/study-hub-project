import {test} from 'node:test';
import assert from 'node:assert/strict';


import type { GroupRole } from '@prisma/client';
import { can, canDeleteChannel, canManageMember, type GroupAction } from '../policies/group.policy.js';


test('ma trận quyền theo SRS 3.8', () => {
    assert.equal(can('MEMBER', 'channel.create'), false);
    assert.equal(can('MEMBER','message.deleteOthers'),false);
    assert.equal(can('MODERATOR', 'channel.create'), true);
    assert.equal(can('MODERATOR','member.kick'),true);
    assert.equal(can('MODERATOR','member.ban'),false);
    assert.equal(can('MODERATOR','member.changeRole'),false);
    assert.equal(can('MODERATOR','message.deleteOthers'),true);
    assert.equal(can('OWNER','space.close'),true);
    assert.equal(can(null,'channel.create'),false);

    assert.equal(can('OWNER','member.kick'),true);
    assert.equal(can('OWNER', 'channel.create'), true);

});

test('chỉ tác động tới người cấp thấp hơn',() => {
   assert.equal(canManageMember('MODERATOR','MEMBER'),true);
   assert.equal(canManageMember('OWNER','MODERATOR'),true);
   assert.equal(canManageMember('MODERATOR','MODERATOR'),false);
   assert.equal(canManageMember('MODERATOR','OWNER'),false); 
});

test('#general không ai xóa được, moderator chỉ xóa được kênh mình tự tạo',() => {   
  const general = {isDefault:true,createdById:null};
  const byModerator = {isDefault:false,createdById:'mod-1'};
  assert.equal(canDeleteChannel('OWNER',general,'owner-1'),false);
  assert.equal(canDeleteChannel('OWNER',byModerator,'mod-1'),true);
  assert.equal(canDeleteChannel('MEMBER',general,'mod-1'),false);
  assert.equal(canDeleteChannel('MODERATOR',byModerator,'mod-2'),false);
  assert.equal(canDeleteChannel('MODERATOR',byModerator,'mod-1'),true);
  assert.equal(canDeleteChannel('MEMBER',byModerator,'mod-1'),false);
});

const Expected: Array<[GroupAction, owner:boolean, moderator:boolean, member:boolean]> = [
  ['channel.create',true,true,false],
  ['member.kick',true,true,false],
  ['member.ban',true,false,false],
  ['message.deleteOthers',true,true,false],
  ['member.changeRole',true,false,false],
  ['space.close',true,false,false],
  ['group.update',true,false,false],
  ['channel.update',true,true,false],
  ['member.approve',true,true,false]
]

const MANAGE:Array<[actor: GroupRole, target: GroupRole, expected:boolean]> = [
  ['OWNER','MODERATOR',true],
  ['OWNER','MEMBER',true],
  ['MODERATOR','MEMBER',true],
  ['MODERATOR','OWNER',false],
  ['MODERATOR','MODERATOR',false],
  ['MEMBER','OWNER',false],
  ['MEMBER','MODERATOR',false],
  ['MEMBER','MEMBER',false],
  ['OWNER','OWNER',false],
]

for (const [actor,target,expected] of MANAGE) {
  test(`quyền tác động tới người khác: ${actor} -> ${target} = ${expected}`,() => {
    assert.equal(canManageMember(actor,target),expected);
  })
};

for (const [action, owner, moderator, member] of Expected) {
  test(`quyền ${action}`, () => {
    assert.equal(can('OWNER', action), owner);
    assert.equal(can('MODERATOR', action), moderator);
    assert.equal(can('MEMBER', action), member);
    assert.equal(can(null, action), false); // người ngoài nhóm không bao giờ được
  });
}

test('người đã rời nhóm không xóa được kênh dù chính họ tạo', () => {
  assert.equal(canDeleteChannel(null, { isDefault: false, createdById: 'u1' }, 'u1'), false);
});
