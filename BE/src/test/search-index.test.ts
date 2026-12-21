import { test } from 'node:test';
import assert from 'node:assert/strict';
import { facetsOf, roleOf, searchTextOf, searchWords } from '../services/search-index.js';

test('searchTextOf: bỏ dấu, đ → d, viết thường, gộp khoảng trắng, bỏ mảnh rỗng', () => {
  assert.equal(searchTextOf(['Cơ sở  dữ liệu', null, '', 'ĐỒ ÁN\nReact']), 'co so du lieu do an react');
});

test('searchWords: tách từ đã chuẩn hóa, bỏ từ rỗng, tối đa 8 từ', () => {
  assert.deepEqual(searchWords('  Cơ   Sở '), ['co', 'so']);
  assert.deepEqual(searchWords(undefined), []);
  assert.equal(searchWords('a b c d e f g h i j').length, 8);
});

test('roleOf: vai trò gõ tự do → nhóm vai trò của bộ lọc', () => {
  assert.equal(roleOf('Frontend'), 'FRONTEND');
  assert.equal(roleOf('Front-end Developer'), 'FRONTEND');
  assert.equal(roleOf('Backend .NET'), 'BACKEND');
  assert.equal(roleOf('Full-stack JS'), 'FULLSTACK');
  assert.equal(roleOf('UI/UX Designer'), 'UI_UX');
  assert.equal(roleOf('Data / AI'), 'DATA_AI');
  assert.equal(roleOf('Tester / QA'), 'TESTER');
  assert.equal(roleOf('Flutter'), 'MOBILE');
  assert.equal(roleOf('Thủ quỹ'), null);
  assert.equal(roleOf('Bài tập'), null, '"ai" nằm trong chữ khác không tính');
});

test('facetsOf: kỹ năng không trùng, vai trò, trình độ', () => {
  assert.deepEqual(
    facetsOf({ skills: ['React', ' react ', 'Node.js'], roles: ['Frontend', 'Thủ quỹ'], levels: ['BEGINNER', null] }).sort(),
    ['level:BEGINNER', 'role:FRONTEND', 'skill:node.js', 'skill:react'],
  );
});
