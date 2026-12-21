import {test} from 'node:test';
import assert from 'node:assert';
import {slugify,nameKey} from '../utils/slug.js';

test('slugify bỏ dấu tiếng việt,đ-> d, gộp khoảng trắng', () => {
    assert.equal(slugify('Cơ sở dữ liệu - UIT'), 'co-so-du-lieu-uit');
    assert.equal(slugify('    Đồ      án    Web'), 'do-an-web');
    assert.equal(slugify('.NET Beginner'), 'net-beginner');
    assert.equal(slugify('/ abc /def /ghi /'), 'abc-def-ghi');
});

test ('slugify có chữ số, chỉ có khoảng trống hoặc symbols', () => {
    assert.equal(slugify('uit 2026'), 'uit-2026'); 
    assert.equal(slugify('   '), '');
    assert.equal(slugify('!@#$%^&*()_+'), ''); 
});

test('nameKey phân biệt C++ và C#, nhưng bỏ qua dấu và khoảng trắng', () => {
    assert.notEqual(nameKey('Lập trình C++'), nameKey('Lập trình C#'));
    assert.equal(nameKey('Cơ sở dữ liệu'), nameKey('co     so  du    lieu'));
});