const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
    try {
        console.log('Deleting OrderItems...');
        await prisma.orderItem.deleteMany({});

        console.log('Deleting Orders...');
        await prisma.order.deleteMany({});

        console.log('Resetting Table statuses...');
        await prisma.table.updateMany({
            data: { status: 'libre' }
        });

        console.log('Successfully cleared orders and reset tables.');
    } catch (e) {
        console.error('Error clearing data:', e);
    } finally {
        await prisma.$disconnect();
    }
}

main();
