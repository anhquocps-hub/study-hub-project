import { test } from 'node:test';
import assert from 'node:assert/strict';
import { an, binh, lan, RUN } from './helpers.js';

const CONTENT = 'Mô tả bài tuyển thử nghiệm';

const teammate = (extra: object = {}) => ({
  type: 'FIND_TEAMMATE',
  content: CONTENT,
  project: {
    projectName: 'Expense Tracker',
    techStack: ['React', ' react ', 'Node'],
    roles: [
      { role: 'Frontend', count: 1 },
      { role: 'Backend', count: 1 },
    ],
    levels: ['BEGINNER', 'INTERMEDIATE'],
    duration: '2 tháng',
    ...extra,
  },
});

async function subjectId(majorId: string, code: string) {
  const res = await lan.call('GET', `/subjects?universityId=hcmute&majorId=${majorId}`);
  const subject = res.json.find((s: { code: string | null }) => s.code === code);
  assert.ok(subject, `thiếu môn ${code}`);
  return subject.id as string;
}

const studyGroup = async (extra: object = {}) => ({
  type: 'FIND_STUDY_GROUP',
  content: CONTENT,
  studyGroup: {
    universityId: 'hcmute',
    majorId: 'hcmute_se',
    subjectId: await subjectId('hcmute_se', 'IT204'),
    academicYear: '2026-2027',
    semester: 'HK1',
    teacher: 'Nguyễn Văn A',
    classCode: 'DB01',
    learningMode: 'ONLINE',
    maxMembers: 4,
    ...extra,
  },
});

test('AC-F05-01/08: tạo Find Teammate → RECRUITING, maxMembers = tổng vai trò, tech stack chuẩn hóa', async () => {
  const res = await lan.call('POST', '/posts', teammate());
  assert.equal(res.status, 201, res.text);
  const r = res.json.recruitment;
  assert.equal(r.kind, 'PROJECT');
  assert.equal(r.status, 'RECRUITING');
  assert.equal(r.maxMembers, 2);
  assert.equal(r.acceptedCount, 0);
  assert.deepEqual(r.project.techStack, ['React', 'Node']);
  assert.deepEqual(r.project.levels, ['BEGINNER', 'INTERMEDIATE']);
  assert.equal(r.viewer.isOwner, true);
  assert.equal(res.json.seeking, null);

  const other = await an.call('GET', `/posts/${res.json.id}`);
  assert.equal(other.json.recruitment.viewer.isOwner, false);
});

test('AC-F05-02/03: thiếu dữ liệu tuyển hoặc vai trò sai → 400 đúng trường, không tạo bài', async () => {
  const before = (await lan.call('GET', `/posts?authorId=${lan.id}&limit=50`)).json.items.length;
  const noProject = await lan.call('POST', '/posts', { type: 'FIND_TEAMMATE', content: CONTENT });
  assert.equal(noProject.status, 400);
  assert.ok(noProject.json.fieldErrors.project);

  const emptyStack = await lan.call('POST', '/posts', teammate({ techStack: [], projectName: '' }));
  assert.equal(emptyStack.status, 400);
  assert.deepEqual(Object.keys(emptyStack.json.fieldErrors).sort(), ['project.projectName', 'project.techStack']);

  const zero = await lan.call('POST', '/posts', teammate({ roles: [{ role: 'QA', count: 0 }] }));
  assert.equal(zero.status, 400);
  assert.ok(Object.keys(zero.json.fieldErrors).some((k) => k.startsWith('project.roles')));

  const tooMany = await lan.call('POST', '/posts', teammate({ roles: [{ role: 'A', count: 10 }, { role: 'B', count: 10 }, { role: 'C', count: 1 }] }));
  assert.equal(tooMany.status, 400);
  assert.ok(tooMany.json.fieldErrors['project.roles']);
  assert.equal((await lan.call('GET', `/posts?authorId=${lan.id}&limit=50`)).json.items.length, before);
});

test('AC-F05-04: tạo Find Study Group, đọc lại đủ các trường', async () => {
  const res = await lan.call('POST', '/posts', await studyGroup());
  assert.equal(res.status, 201, res.text);
  const sg = (await an.call('GET', `/posts/${res.json.id}`)).json.recruitment.studyGroup;
  assert.equal(sg.subjectName, 'Cơ sở dữ liệu');
  assert.equal(sg.universityName, 'ĐH Sư phạm Kỹ thuật TP.HCM (HCMUTE)');
  assert.equal(sg.academicYear, '2026-2027');
  assert.equal(sg.semester, 'HK1');
  assert.equal(sg.teacher, 'Nguyễn Văn A');
  assert.equal(sg.classCode, 'DB01');
  assert.equal(sg.classBased, true);
  assert.equal(sg.learningMode, 'ONLINE');
  assert.equal(sg.maxMembers, 4);
});

test('AC-F05-05/06/06a/06c: năm học, học kỳ, ngành, theo lớp, môn → 400 đúng trường', async () => {
  const cases: [object, string][] = [
    [{ academicYear: '2026-2028' }, 'studyGroup.academicYear'],
    [{ semester: 'HK3' }, 'studyGroup.semester'],
    [{ teacher: null }, 'studyGroup.teacher'],
    [{ classBased: false, teacher: null }, 'studyGroup.classCode'],
    [{ newSubjectName: 'Môn thêm' }, 'studyGroup.subjectId'],
    [{ subjectId: null }, 'studyGroup.subjectId'],
  ];
  for (const [extra, field] of cases) {
    const res = await lan.call('POST', '/posts', await studyGroup(extra));
    assert.equal(res.status, 400, `${JSON.stringify(extra)}: ${res.text}`);
    assert.ok(res.json.fieldErrors[field], `${JSON.stringify(extra)} → ${res.text}`);
  }
  const wrongMajor = await lan.call('POST', '/posts', await studyGroup({ majorId: 'uit_cs' }));
  assert.equal(wrongMajor.status, 400);
  assert.ok(wrongMajor.json.fieldErrors['studyGroup.majorId']);
});

test('AC-F05-06b: môn mới trùng không dấu dùng môn sẵn có; môn chưa có thì được tạo và gắn vào ngành', async () => {
  const same = await lan.call('POST', '/posts', await studyGroup({ subjectId: null, newSubjectName: 'co so du lieu' }));
  assert.equal(same.status, 201, same.text);
  assert.equal(same.json.recruitment.studyGroup.subjectId, await subjectId('hcmute_se', 'IT204'));

  const name = `Kiểm thử phần mềm ${RUN}`;
  const fresh = await lan.call('POST', '/posts', await studyGroup({ subjectId: null, newSubjectName: name }));
  assert.equal(fresh.status, 201, fresh.text);
  assert.equal(fresh.json.recruitment.studyGroup.subjectName, name);
  const list = (await lan.call('GET', '/subjects?universityId=hcmute&majorId=hcmute_se')).json;
  assert.ok(list.some((s: { name: string }) => s.name === name));
});

test('AC-F05-07: Find Project có seeking, không có recruitment', async () => {
  const res = await binh.call('POST', '/posts', {
    type: 'FIND_PROJECT',
    content: CONTENT,
    seeking: { skills: [{ name: 'React', level: 'INTERMEDIATE' }, { name: 'react' }], desiredRole: 'Frontend', availableTime: '10 giờ/tuần' },
  });
  assert.equal(res.status, 201, res.text);
  assert.equal(res.json.recruitment, null);
  assert.deepEqual(res.json.seeking, { skills: [{ name: 'React', level: 'INTERMEDIATE' }], desiredRole: 'Frontend', availableTime: '10 giờ/tuần' });

  // AC-F05-14
  assert.equal((await binh.call('POST', `/posts/${res.json.id}/recruitment/close`)).status, 404);
});

test('AC-F05-10/11/13: owner đóng và mở lại; người khác → 403', async () => {
  const post = (await lan.call('POST', '/posts', teammate())).json;
  assert.equal((await an.call('POST', `/posts/${post.id}/recruitment/close`)).status, 403);
  assert.equal((await an.call('PATCH', `/posts/${post.id}/recruitment`, { project: teammate().project })).status, 403);

  const closed = await lan.call('POST', `/posts/${post.id}/recruitment/close`);
  assert.equal(closed.status, 200, closed.text);
  assert.equal(closed.json.status, 'CLOSED');
  const reopened = await lan.call('POST', `/posts/${post.id}/recruitment/reopen`);
  assert.equal(reopened.json.status, 'RECRUITING');
});

test('BR-F05-06: owner sửa thông tin tuyển, maxMembers tính lại theo vai trò', async () => {
  const post = (await lan.call('POST', '/posts', teammate())).json;
  const res = await lan.call('PATCH', `/posts/${post.id}/recruitment`, {
    project: { ...teammate().project, roles: [{ role: 'Fullstack', count: 3 }] },
  });
  assert.equal(res.status, 200, res.text);
  assert.equal(res.json.recruitment.maxMembers, 3);
  assert.deepEqual(res.json.recruitment.project.roles, [{ role: 'Fullstack', count: 3 }]);

  const wrong = await lan.call('PATCH', `/posts/${post.id}/recruitment`, { studyGroup: (await studyGroup()).studyGroup });
  assert.equal(wrong.status, 400);
});

test('BR-F04-09 (3): bài nhóm học của môn đang học lên bảng tin, kể cả khác trường', async () => {
  const it204 = await subjectId('hcmute_se', 'IT204');
  await an.call('PUT', '/profiles/me/academic', { universityId: 'hcmute', majorId: 'hcmute_se', subjectIds: [it204] });
  // Bình (UIT) đăng nhóm học môn CSDL của HCMUTE (nhóm liên trường, BR-F05-07)
  const post = await binh.call('POST', '/posts', await studyGroup({ teacher: 'Trần B', classCode: 'DB02' }));
  assert.equal(post.status, 201, post.text);
  const feed = (await an.call('GET', '/posts?limit=50')).json.items.map((p: { id: string }) => p.id);
  assert.ok(feed.includes(post.json.id));
  const bySubject = (await an.call('GET', `/posts?subjectId=${it204}`)).json.items.map((p: { id: string }) => p.id);
  assert.ok(bySubject.includes(post.json.id));
});

/** Giả lập F07 đã nhận người: tạo Space cho bài tuyển và thêm thành viên. */
async function addMembers(postId: string, ownerId: string, memberIds: string[], status?: 'FULL') {
  const { prisma } = await import('../../db/client.js');
  const r = await prisma.recruitment.update({ where: { postId }, data: status ? { status } : {} });
  await prisma.space.create({
    data: {
      name: 'Nhóm test',
      ownerId,
      recruitmentId: r.id,
      members: { create: [{ userId: ownerId, role: 'OWNER' }, ...memberIds.map((userId) => ({ userId }))] },
    },
  });
}

test('AC-F05-12/15/16: đủ người thì không mở lại, không giảm dưới số đã nhận; tăng chỗ thì về RECRUITING', async () => {
  const twoRoles = (await lan.call('POST', '/posts', teammate())).json; // maxMembers = 2
  await addMembers(twoRoles.id, lan.id, [an.id, binh.id], 'FULL');
  const view = (await an.call('GET', `/posts/${twoRoles.id}`)).json.recruitment;
  assert.equal(view.acceptedCount, 2);
  assert.equal(view.viewer.isMember, true);
  assert.ok(view.spaceId);
  assert.equal((await binh.call('GET', `/posts/${twoRoles.id}`)).json.recruitment.viewer.isMember, true);

  // AC-F05-15
  const shrink = await lan.call('PATCH', `/posts/${twoRoles.id}/recruitment`, {
    project: { ...teammate().project, roles: [{ role: 'Frontend', count: 1 }] },
  });
  assert.equal(shrink.status, 409, shrink.text);

  // AC-F05-12
  await lan.call('POST', `/posts/${twoRoles.id}/recruitment/close`);
  const reopen = await lan.call('POST', `/posts/${twoRoles.id}/recruitment/reopen`);
  assert.equal(reopen.status, 409);
  assert.match(reopen.json.message, /đủ người/);

  // AC-F05-16 (bài FULL tăng chỗ)
  const full = (await lan.call('POST', '/posts', teammate())).json;
  await addMembers(full.id, lan.id, [an.id, binh.id], 'FULL');
  const grow = await lan.call('PATCH', `/posts/${full.id}/recruitment`, {
    project: { ...teammate().project, roles: [{ role: 'Fullstack', count: 3 }] },
  });
  assert.equal(grow.status, 200, grow.text);
  assert.equal(grow.json.recruitment.status, 'RECRUITING');
});
