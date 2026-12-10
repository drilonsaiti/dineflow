const {cpSync, mkdirSync, mkdtempSync, rmSync} = require('node:fs');
const {tmpdir} = require('node:os');
const path = require('node:path');
const {execFileSync} = require('node:child_process');

const source = path.resolve(__dirname, '../prisma');
const base = '20260812084956_init';
const temporary = mkdtempSync(path.join(tmpdir(), 'dineflow-baseline-'));
function deploy(schema) {
    execFileSync(process.execPath, [require.resolve('prisma'), 'migrate', 'deploy', '--schema', schema], {stdio: 'inherit'});
}

// Apply the original base migration under its original name and checksum first.
// Prisma skips it on existing databases and locks each deployment against concurrent runs.
try {
    const migrations = path.join(temporary, 'migrations');
    mkdirSync(migrations);
    cpSync(path.join(source, 'schema.prisma'), path.join(temporary, 'schema.prisma'));
    cpSync(path.join(source, 'migrations/migration_lock.toml'), path.join(migrations, 'migration_lock.toml'));
    cpSync(path.join(source, 'migrations', base), path.join(migrations, base), {recursive: true});
    deploy(path.join(temporary, 'schema.prisma'));
    deploy(path.join(source, 'schema.prisma'));
} finally {
    rmSync(temporary, {recursive: true, force: true});
}
