const express = require('express');
const cors = require('cors');
const { PrismaClient } = require('@prisma/client');

const app = express(); // <--- ESTO DEBE IR PRIMERO
const prisma = new PrismaClient();

app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const SECRET_KEY = process.env.JWT_SECRET || 'supersecretkey'; // En prod usar .env

// --- RUTAS DEL RESTAURANTE ---

// 0. Login
app.post('/api/login', async (req, res) => {
  const { email, password } = req.body;

  try {
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      return res.status(401).json({ error: 'Credenciales inválidas' });
    }

    const validPassword = await bcrypt.compare(password, user.password);
    if (!validPassword) {
      return res.status(401).json({ error: 'Credenciales inválidas' });
    }

    const token = jwt.sign({ userId: user.id, role: user.role }, SECRET_KEY, { expiresIn: '8h' });
    res.json({ token, user: { id: user.id, email: user.email, name: user.name, role: user.role } });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});


// 1. Obtener Menú
app.get('/api/menu', async (req, res) => {
  try {
    const products = await prisma.product.findMany({
      include: { category: true }
    });
    res.json(products);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 2. Gestión de Mesas
app.get('/api/tables', async (req, res) => {
  try {
    const tables = await prisma.table.findMany({
      include: {
        orders: {
          where: {
            status: { in: ['pending', 'ready'] }
          },
          include: {
            items: true
          }
        }
      }
    });
    res.json(tables);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/tables', async (req, res) => {
  const { name, seats } = req.body;
  try {
    const table = await prisma.table.create({
      data: { name, seats: parseInt(seats) }
    });
    res.json(table);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.put('/api/tables/:id', async (req, res) => {
  const { id } = req.params;
  const { name, seats, status } = req.body;
  try {
    const table = await prisma.table.update({
      where: { id: parseInt(id) },
      data: {
        name,
        seats: seats ? parseInt(seats) : undefined,
        status
      }
    });
    res.json(table);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.delete('/api/tables/:id', async (req, res) => {
  const { id } = req.params;
  try {
    await prisma.table.delete({ where: { id: parseInt(id) } });
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 3. Crear Orden
app.post('/api/orders', async (req, res) => {
  const { tableIds, items, total, type, paymentMethod, customerName, notes, userId } = req.body;

  try {
    const result = await prisma.$transaction(async (prisma) => {
      // Calcular número de orden del día
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const tomorrow = new Date(today);
      tomorrow.setDate(tomorrow.getDate() + 1);

      const count = await prisma.order.count({
        where: {
          createdAt: {
            gte: today,
            lt: tomorrow
          }
        }
      });

      const dailyOrderNumber = count + 1;

      // Generar ID único de 10 caracteres
      const uniqueId = Math.random().toString(36).substring(2, 12).toUpperCase();

      // Crear la orden
      const order = await prisma.order.create({
        data: {
          dailyOrderNumber,
          uniqueId,
          tables: {
            connect: tableIds ? tableIds.map(id => ({ id })) : []
          },
          total,
          type,
          paymentMethod,
          customerName,
          notes,
          diners: req.body.diners || 1,
          userId,
          status: 'pending',
          items: {
            create: items.map(item => ({
              productId: item.id,
              quantity: item.quantity,
              price: item.price
            }))
          }
        },
        include: { tables: true }
      });

      // Actualizar estado de las mesas a 'ocupada'
      if (tableIds && tableIds.length > 0) {
        await prisma.table.updateMany({
          where: { id: { in: tableIds } },
          data: { status: 'ocupada' }
        });
      }

      return order;
    });

    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 2. Obtener Pedidos (con filtros)
app.get('/api/orders', async (req, res) => {
  const { date, status } = req.query;
  const where = {};

  if (date) {
    const start = new Date(date);
    start.setHours(0, 0, 0, 0);
    const end = new Date(date);
    end.setHours(23, 59, 59, 999);
    where.createdAt = { gte: start, lte: end };
  }

  if (status && status !== 'all') {
    where.status = status;
  }

  try {
    const orders = await prisma.$transaction(async (tx) => {
      // Increase sort buffer to 64MB to handle large Base64 files in invoiceData
      await tx.$executeRawUnsafe('SET SESSION sort_buffer_size = 64 * 1024 * 1024');

      return await tx.order.findMany({
        where,
        include: {
          tables: true,
          items: { include: { product: true } }
        },
        orderBy: { createdAt: 'desc' }
      });
    });
    res.json(orders);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 4. Actualizar Estado Orden
app.put('/api/orders/:id/status', async (req, res) => {
  const { id } = req.params;
  const { status, amountPaid, change, invoiceData } = req.body;

  try {
    const result = await prisma.$transaction(async (prisma) => {
      const order = await prisma.order.update({
        where: { id: parseInt(id) },
        data: {
          status,
          amountPaid,
          change,
          invoiceData
        },
        include: { tables: true }
      });

      // Si se paga (served) o cancela, liberar mesas
      if ((status === 'served' || status === 'cancelled') && order.tables.length > 0) {
        console.log(`Liberando mesas para orden ${id} con status ${status}`);
        const tableIds = order.tables.map(t => t.id);
        await prisma.table.updateMany({
          where: { id: { in: tableIds } },
          data: { status: 'libre' }
        });
        console.log(`Mesas ${tableIds.join(', ')} liberadas.`);
      } else {
        console.log(`No se liberaron mesas. Status: ${status}, Tables count: ${order.tables.length}`);
      }

      return order;
    });

    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 5. Actualizar Items de Orden (Agregar productos)
app.put('/api/orders/:id/items', async (req, res) => {
  const { id } = req.params;
  const { items, total } = req.body;

  try {
    const result = await prisma.$transaction(async (prisma) => {
      // 1. Eliminar items anteriores
      await prisma.orderItem.deleteMany({
        where: { orderId: parseInt(id) }
      });

      // 2. Crear nuevos items
      for (const item of items) {
        await prisma.orderItem.create({
          data: {
            orderId: parseInt(id),
            productId: item.id,
            quantity: item.quantity,
            price: item.price
          }
        });
      }

      // 3. Actualizar total de la orden
      const order = await prisma.order.update({
        where: { id: parseInt(id) },
        data: { total }
      });

      return order;
    });

    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 6. Gestión de Productos (CRUD)
app.post('/api/products', async (req, res) => {
  const { name, price, categoryId, image } = req.body;
  try {
    const product = await prisma.product.create({
      data: {
        name,
        price: parseFloat(price),
        categoryId: parseInt(categoryId),
        image
      }
    });
    res.json(product);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.put('/api/products/:id', async (req, res) => {
  const { id } = req.params;
  const { name, price, categoryId, image } = req.body;
  try {
    const product = await prisma.product.update({
      where: { id: parseInt(id) },
      data: {
        name,
        price: parseFloat(price),
        categoryId: parseInt(categoryId),
        image
      }
    });
    res.json(product);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.delete('/api/products/:id', async (req, res) => {
  const { id } = req.params;
  try {
    await prisma.product.delete({ where: { id: parseInt(id) } });
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 7. Gestión de Usuarios (CRUD)
app.get('/api/users', async (req, res) => {
  try {
    const users = await prisma.user.findMany({
      select: { id: true, name: true, email: true, role: true, createdAt: true } // No devolver password
    });
    res.json(users);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/users', async (req, res) => {
  const { name, email, password, role } = req.body;
  try {
    const hashedPassword = await bcrypt.hash(password, 10);
    const user = await prisma.user.create({
      data: { name, email, password: hashedPassword, role }
    });
    res.json({ id: user.id, name: user.name, email: user.email, role: user.role });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.put('/api/users/:id', async (req, res) => {
  const { id } = req.params;
  const { name, email, password, role } = req.body;
  try {
    const data = { name, email, role };
    if (password) {
      data.password = await bcrypt.hash(password, 10);
    }
    const user = await prisma.user.update({
      where: { id: parseInt(id) },
      data
    });
    res.json({ id: user.id, name: user.name, email: user.email, role: user.role });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.delete('/api/users/:id', async (req, res) => {
  const { id } = req.params;
  try {
    await prisma.user.delete({ where: { id: parseInt(id) } });
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 8. Configuración del Negocio
app.get('/api/settings', async (req, res) => {
  try {
    let settings = await prisma.settings.findFirst();
    if (!settings) {
      settings = await prisma.settings.create({
        data: {
          name: 'POS FENIX',
          address: '',
          phone: '',
          email: '',
          rfc: '',
          razonSocial: '',
          logo: ''
        }
      });
    }
    res.json(settings);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.put('/api/settings', async (req, res) => {
  const { name, address, phone, email, rfc, razonSocial, logo } = req.body;
  try {
    let settings = await prisma.settings.findFirst();
    if (!settings) {
      settings = await prisma.settings.create({
        data: { name, address, phone, email, rfc, razonSocial, logo }
      });
    } else {
      settings = await prisma.settings.update({
        where: { id: settings.id },
        data: { name, address, phone, email, rfc, razonSocial, logo }
      });
    }
    res.json(settings);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// --- ARRANCAR SERVIDOR ---
const PORT = 3000;
app.listen(PORT, () => {
  console.log(`Servidor corriendo en http://localhost:${PORT}`);
});