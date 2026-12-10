const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {resolve} = require('node:path');
const read = path => readFileSync(resolve(__dirname, '..', path), 'utf8');

test('both packages expose all release checks and deploy from their lockfiles', () => {
    for (const dir of ['backend', 'frontend']) {
        const {scripts} = JSON.parse(read(dir + '/package.json'));
        for (const check of ['lint', 'typecheck', 'test', 'build']) assert.ok(scripts[check], dir + ': missing ' + check);
    }
    assert.match(read('backend/Dockerfile'), /RUN npm ci/);
    assert.doesNotMatch(read('backend/Dockerfile'), /COPY \. \./);
    assert.equal(JSON.parse(read('frontend/vercel.json')).installCommand, 'npm ci');
});
