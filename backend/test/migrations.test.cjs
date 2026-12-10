const {test} = require('node:test');
const assert = require('node:assert/strict');
const {randomUUID} = require('node:crypto');
const {spawnSync} = require('node:child_process');
const {PrismaClient} = require('@prisma/client');

const database = process.env.DINEFLOW_TEST_DATABASE_URL;
test('deploy succeeds on an empty schema and can be run again with RLS intact', {skip: !database}, async () => {
    const url = new URL(database);
    assert.equal(url.hostname, '127.0.0.1');
    assert.match(url.pathname, /_test$/);
    const schema = 'migration_test_' + randomUUID().replaceAll('-', '');
    url.searchParams.set('schema', schema);
    const db = new PrismaClient({datasourceUrl: url.href});
    try {
        for (let run = 0; run < 2; run++) {
            const result = spawnSync(process.execPath, [process.env.npm_execpath, 'run', 'prisma:deploy'], {
                encoding: 'utf8', env: {...process.env, DATABASE_URL: url.href}, timeout: 60000,
            });
            assert.equal(result.status, 0, result.stdout + result.stderr);
        }
        const [table] = await db.$queryRaw`SELECT relrowsecurity FROM pg_class WHERE oid = to_regclass('"Order"')`;
        assert.equal(table.relrowsecurity, true);
    } finally {
        await db.$executeRawUnsafe('DROP SCHEMA IF EXISTS "' + schema + '" CASCADE');
        await db.$disconnect();
    }
});
