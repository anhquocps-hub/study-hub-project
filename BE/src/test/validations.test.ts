import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCommunitySchema, updateMemberSchema } from '../validations/community.validation.js';
import { createChannelSchema, updateChannelSchema } from '../validations/space.validation.js';

test('SUBJECT bắt buộc có trường, INTEREST thì không', () => {
  const noSchool = createCommunitySchema.safeParse({ name: 'Cơ sở dữ liệu', type: 'SUBJECT' });
  assert.equal(noSchool.success, false);

  const withSchool=createCommunitySchema.safeParse({ name: 'Cơ sở dữ liệu', type: 'SUBJECT', universityId: 'HCMUTE' });
  assert.equal(withSchool.success, true);

  const interest = createCommunitySchema.safeParse({ name: 'React Developers', type: 'INTEREST' });
  assert.equal(interest.success, true);
});

test('sửa thành viên: không nhận role OWNER hay status BANNED', () => {
  assert.equal(updateMemberSchema.safeParse({ role: 'MODERATOR' }).success, true);
  assert.equal(updateMemberSchema.safeParse({ role: 'OWNER' }).success, false);
  assert.equal(updateMemberSchema.safeParse({ status: 'BANNED' }).success, false);
});

test('tên kênh: đổi thành chữ thường, không nhận khoảng trắng hay tên toàn dấu gạch', () => {
  assert.equal(createChannelSchema.safeParse({ name: 'Frontend' }).data?.name, 'frontend');
  assert.equal(createChannelSchema.safeParse({ name: 'front end' }).success, false);
  assert.equal(createChannelSchema.safeParse({ name: '--' }).success, false);
});

test('vị trí kênh: từ 0 đến 999, số quá lớn bị từ chối', () => {
  assert.equal(updateChannelSchema.safeParse({ position: 999 }).success, true);
  assert.equal(updateChannelSchema.safeParse({ position: 1000 }).success, false);
});