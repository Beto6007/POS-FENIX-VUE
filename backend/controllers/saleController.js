const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

// Función para crear una venta
exports.createSale = async (req, res) => {
    const { items } = req.body;
    // Esperamos que el frontend mande: { items: [{ productId: 1, quantity: 2 }, ...] }

    if (!items || items.length === 0) {
        return res.status(400).json({ error: "El carrito está vacío" });
    }

    try {
        // Iniciamos una transacción para asegurar integridad (Inventario + Venta)
        const result = await prisma.$transaction(async (prisma) => {

            let total = 0;
            const saleItemsData = [];

            // 1. Recorrer items para verificar stock y obtener precios reales de la BD
            for (const item of items) {
                const product = await prisma.product.findUnique({
                    where: { id: item.productId }
                });

                if (!product) {
                    throw new Error(`Producto con ID ${item.productId} no encontrado`);
                }

                if (product.stock < item.quantity) {
                    throw new Error(`Stock insuficiente para: ${product.name}`);
                }

                // Calculamos total y preparamos datos del renglón
                const subtotal = Number(product.price) * item.quantity;
                total += subtotal;

                saleItemsData.push({
                    productId: product.id,
                    quantity: item.quantity,
                    price: product.price // Guardamos el precio histórico
                });

                // 2. Descontar inventario
                await prisma.product.update({
                    where: { id: product.id },
                    data: { stock: { decrement: item.quantity } }
                });
            }

            // 3. Crear la venta (Header) y sus detalles (Items)
            const newSale = await prisma.sale.create({
                data: {
                    total: total,
                    items: {
                        create: saleItemsData
                    }
                },
                include: { items: true } // Para devolver la venta completa al frontend
            });

            return newSale;
        });

        res.json(result);

    } catch (error) {
        console.error(error);
        // Si es un error nuestro (como falta de stock), lo enviamos. Si no, error genérico.
        res.status(400).json({ error: error.message || "Error procesando la venta" });
    }
};