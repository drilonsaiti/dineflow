// Run only for a staff account confirmed by the operator to have a legacy PIN.
const {PrismaClient} = require('@prisma/client');
const {createClient} = require('@supabase/supabase-js');
const {randomBytes} = require('node:crypto');
async function main() {
    const [id, email] = process.argv.slice(2);
    if (!id || !email) throw new Error('Supply the verified legacy staff user ID and matching work email.');
    const db = new PrismaClient();
    try {
        if (!await db.venueMembership.count({where: {userId: id}})) throw new Error('Missing staff membership.');
        const {auth} = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
        const account = await auth.admin.getUserById(id);
        if (account.error || account.data.user?.email?.toLowerCase() !== email.toLowerCase()) throw new Error('Account mismatch.');
        const reset = await auth.admin.updateUserById(id, {password: randomBytes(48).toString('hex')});
        if (reset.error) throw reset.error;
        console.log('Legacy credential retired. Employee can now enroll by email.');
    } finally {await db.$disconnect();}
}
main().catch(error => {console.error(error.message); process.exitCode = 1;});
