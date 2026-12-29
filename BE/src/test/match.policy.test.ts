import { test } from 'node:test';
import assert from 'node:assert/strict';
import { matchProject, matchStudyGroup, skillKey, type MatchPerson, type MatchProject } from '../policies/match.policy.js';

const person = (input: Partial<MatchPerson>): MatchPerson => ({ universityId: 'hcmute', skills: [], subjectKeys: [], ...input });
const project = (input: Partial<MatchProject>): MatchProject => ({ techStack: ['React'], levels: [], universityId: 'hcmute', ...input });

test('AC-F16-01: khớp 3/4 kỹ năng, đủ trình độ, cùng trường → 83 điểm kèm đủ lý do', () => {
  const me = person({
    skills: [
      { name: 'react', level: 'INTERMEDIATE' },
      { name: 'Docker', level: 'BEGINNER' },
      { name: 'PostgreSQL', level: 'ADVANCED' },
      { name: 'Figma', level: 'ADVANCED' },
    ],
  });
  assert.deepEqual(matchProject(me, project({ techStack: ['React', 'Node.js', 'PostgreSQL', 'Docker'], levels: ['BEGINNER'] })), {
    score: 83,
    fit: 'HIGH',
    reasons: [
      { type: 'SKILLS', matched: ['React', 'PostgreSQL', 'Docker'], total: 4 },
      { type: 'LEVEL' },
      { type: 'UNIVERSITY', name: 'HCMUTE' },
    ],
  });
});

test('AC-F16-02: Expense Tracker với ba tài khoản mẫu → 77, 53, không gợi ý', () => {
  const tracker = project({ techStack: ['React', '.NET', 'PostgreSQL'], levels: ['BEGINNER', 'INTERMEDIATE'] });
  const demo = person({
    skills: [
      { name: 'React', level: 'ADVANCED' },
      { name: 'TypeScript', level: 'INTERMEDIATE' },
      { name: 'Node.js', level: 'INTERMEDIATE' },
      { name: 'PostgreSQL', level: 'BEGINNER' },
    ],
  });
  const lan = person({ skills: [{ name: 'React', level: 'INTERMEDIATE' }, { name: 'Figma', level: 'BEGINNER' }] });
  const khoa = person({ universityId: 'uit', skills: [{ name: 'Python', level: 'ADVANCED' }] });

  const first = matchProject(demo, tracker);
  assert.equal(first?.score, 77);
  assert.equal(first?.fit, 'HIGH');
  const second = matchProject(lan, tracker);
  assert.equal(second?.score, 53);
  assert.equal(second?.fit, 'MEDIUM');
  assert.equal(matchProject(khoa, tracker), null);
});

test('AC-F16-03: bài không ghi trình độ thì không bị trừ điểm và không có lý do trình độ', () => {
  const me = person({ skills: [{ name: 'React', level: 'BEGINNER' }] });
  const match = matchProject(me, project({ levels: [] }));
  assert.equal(match?.score, 100);
  assert.deepEqual(match?.reasons.map((r) => r.type), ['SKILLS', 'UNIVERSITY']);
});

test('AC-F16-04: tên kỹ năng viết khác nhau vẫn khớp; C, C++, C# là ba kỹ năng', () => {
  for (const [a, b] of [
    ['NodeJS', 'Node.js'],
    ['node', 'Node JS'],
    ['React.js', 'react'],
    ['Postgres', 'PostgreSQL'],
    ['TS', 'TypeScript'],
    ['JS', 'JavaScript'],
    ['Golang', 'Go'],
    ['dotnet', '.NET'],
    ['Thuyết trình', 'thuyet-trinh'],
  ]) {
    assert.equal(skillKey(a!), skillKey(b!), `${a} và ${b}`);
  }
  assert.equal(new Set(['C', 'C++', 'C#'].map(skillKey)).size, 3);
  assert.notEqual(skillKey('React Native'), skillKey('React'));
  assert.notEqual(skillKey('Java'), skillKey('JavaScript'));
});

test('AC-F16-05: nhóm học cùng môn cùng trường 100, khác trường 75, khác môn không gợi ý', () => {
  const group = { subject: { nameKey: 'co-so-du-lieu', name: 'Cơ sở dữ liệu' }, universityId: 'hcmute' };
  assert.deepEqual(matchStudyGroup(person({ subjectKeys: ['co-so-du-lieu'] }), group), {
    score: 100,
    fit: 'HIGH',
    reasons: [
      { type: 'SUBJECT', name: 'Cơ sở dữ liệu' },
      { type: 'UNIVERSITY', name: 'HCMUTE' },
    ],
  });
  const other = matchStudyGroup(person({ universityId: 'uit', subjectKeys: ['co-so-du-lieu'] }), group);
  assert.equal(other?.score, 75);
  assert.deepEqual(other?.reasons.map((r) => r.type), ['SUBJECT']);
  assert.equal(matchStudyGroup(person({ subjectKeys: ['he-dieu-hanh'] }), group), null);
});

test('BR-F16-01: chỉ cùng trường, không khớp kỹ năng thì không gợi ý', () => {
  assert.equal(matchProject(person({ skills: [{ name: 'Figma', level: 'ADVANCED' }] }), project({})), null);
  assert.equal(matchProject(person({}), project({})), null);
});

test('BR-F16-03: dưới 25 điểm thì ẩn, đủ 70 là HIGH', () => {
  const beginner = person({ universityId: 'uit', skills: [{ name: 'React', level: 'BEGINNER' }] });
  // 1/4 kỹ năng, không đạt trình độ, khác trường: 17,5
  assert.equal(matchProject(beginner, project({ techStack: ['React', 'Go', 'Redis', 'Docker'], levels: ['ADVANCED'] })), null);
  // Khớp hết kỹ năng, không đạt trình độ, khác trường: đúng 70
  const edge = matchProject(beginner, project({ levels: ['ADVANCED'] }));
  assert.equal(edge?.score, 70);
  assert.equal(edge?.fit, 'HIGH');
});

test('BR-F16-06: chỉ một phần kỹ năng đạt trình độ thì được điểm theo tỉ lệ, không có lý do trình độ', () => {
  const me = person({ skills: [{ name: 'React', level: 'ADVANCED' }, { name: 'Go', level: null }] });
  const match = matchProject(me, project({ techStack: ['React', 'Go'], levels: ['INTERMEDIATE', 'ADVANCED'] }));
  assert.equal(match?.score, 93); // 70 + 7,5 + 15 = 92,5
  assert.deepEqual(match?.reasons.map((r) => r.type), ['SKILLS', 'UNIVERSITY']);
});

test('kỹ năng ghi trùng: phía bài chỉ tính một lần, phía người lấy trình độ cao nhất', () => {
  const me = person({ skills: [{ name: 'Node', level: 'BEGINNER' }, { name: 'NodeJS', level: 'ADVANCED' }] });
  const match = matchProject(me, project({ techStack: ['Node.js', 'node'], levels: ['ADVANCED'] }));
  assert.deepEqual(match?.reasons[0], { type: 'SKILLS', matched: ['Node.js'], total: 1 });
  assert.equal(match?.score, 100);
});

test('bài không rõ trường thì bỏ tiêu chí trường; người chưa chọn trường thì được 0 điểm trường', () => {
  const me = person({ universityId: null, skills: [{ name: 'React', level: 'BEGINNER' }] });
  assert.equal(matchProject(me, project({ universityId: null }))?.score, 100);
  assert.equal(matchProject(me, project({}))?.score, 82); // 70 / 85
});
