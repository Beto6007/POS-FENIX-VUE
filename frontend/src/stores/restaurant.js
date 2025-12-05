import { defineStore } from 'pinia';
import axios from 'axios';

export const useRestaurantStore = defineStore('restaurant', {
    state: () => ({
        products: [],
        tables: [],
        users: [], // <--- Added users state
        orders: [],
        cart: [],
        selectedCategory: 'all',
        orderFilter: 'all',
        orderDateFilter: new Date().toISOString().split('T')[0], // Hoy YYYY-MM-DD

        // UI State
        currentView: 'dashboard',
        selectedTable: null,
        selectedTables: [],
        currentOrder: null,
        dinersCount: 1,

        // Business Settings
        settings: {
            name: 'POS FENIX',
            address: '',
            phone: '',
            email: '',
            rfc: '',
            razonSocial: '',
            logo: ''
        }
    }),

    getters: {
        filteredProducts: (state) => {
            if (state.selectedCategory === 'all') return state.products;
            return state.products.filter(p => p.category.name.toLowerCase() === state.selectedCategory);
        },

        filteredOrders: (state) => {
            // 1. Filtrar por fecha
            let orders = state.orders.filter(o => o.createdAt.startsWith(state.orderDateFilter));

            // 2. Filtrar por estado
            if (state.orderFilter === 'all') return orders;
            return orders.filter(o => o.status === state.orderFilter);
        },

        cartTotal: (state) => {
            return state.cart.reduce((total, item) => total + (item.price * item.quantity), 0);
        },

        // --- DASHBOARD ANALYTICS ---

        todaySales: (state) => {
            const today = new Date().toISOString().split('T')[0];
            return state.orders
                .filter(o => o.status === 'served' && o.createdAt.startsWith(today))
                .reduce((total, o) => total + Number(o.total), 0);
        },

        tableStats: (state) => {
            const total = state.tables.length;
            const occupied = state.tables.filter(t => t.status === 'ocupada').length;
            const free = state.tables.filter(t => t.status === 'libre').length;
            return { total, occupied, free };
        },

        pendingCount: (state) => {
            return state.orders.filter(o => o.status === 'pending').length;
        },

        checkoutOrders: (state) => {
            // Pedidos listos para cobrar (SOLO 'ready')
            return state.orders.filter(o => o.status === 'ready');
        },

        topProducts: (state) => {
            const productCounts = {};
            // Considerar solo órdenes finalizadas de los últimos 7 días
            const sevenDaysAgo = new Date();
            sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

            state.orders
                .filter(o => o.status === 'served' && new Date(o.createdAt) >= sevenDaysAgo)
                .forEach(order => {
                    order.items.forEach(item => {
                        if (!productCounts[item.product.name]) {
                            productCounts[item.product.name] = 0;
                        }
                        productCounts[item.product.name] += item.quantity;
                    });
                });

            return Object.entries(productCounts)
                .map(([name, count]) => ({ name, count }))
                .sort((a, b) => b.count - a.count)
                .slice(0, 5);
        },

        weeklySales: (state) => {
            const days = [];
            for (let i = 6; i >= 0; i--) {
                const d = new Date();
                d.setDate(d.getDate() - i);
                const dateStr = d.toISOString().split('T')[0];

                const total = state.orders
                    .filter(o => o.status === 'served' && o.createdAt.startsWith(dateStr))
                    .reduce((sum, o) => sum + Number(o.total), 0);

                days.push({ date: dateStr, total, dayName: d.toLocaleDateString('es-ES', { weekday: 'short' }) });
            }
            return days;
        }
    },

    actions: {
        async fetchData() {
            const [menuRes, tablesRes, ordersRes, settingsRes] = await Promise.all([
                axios.get('http://localhost:3000/api/menu'),
                axios.get('http://localhost:3000/api/tables'),
                axios.get('http://localhost:3000/api/orders'),
                axios.get('http://localhost:3000/api/settings')
            ]);
            this.products = menuRes.data;
            this.tables = tablesRes.data;
            this.orders = ordersRes.data;
            if (settingsRes.data) {
                this.settings = settingsRes.data;
            }
        },

        async updateSettings(settings) {
            try {
                const res = await axios.put('http://localhost:3000/api/settings', settings);
                this.settings = res.data;
            } catch (e) {
                alert("Error al actualizar configuración");
            }
        },

        addToCart(product) {
            const item = this.cart.find(i => i.id === product.id);
            if (item) {
                item.quantity++;
            } else {
                this.cart.push({ ...product, quantity: 1 });
            }
        },

        incrementItem(productId) {
            const item = this.cart.find(i => i.id === productId);
            if (item) item.quantity++;
        },

        decrementItem(productId) {
            const item = this.cart.find(i => i.id === productId);
            if (item) {
                item.quantity--;
                if (item.quantity <= 0) {
                    this.removeItem(productId);
                }
            }
        },

        removeItem(productId) {
            this.cart = this.cart.filter(i => i.id !== productId);
        },

        selectTable(table) {
            this.selectedTable = table;
            this.currentView = 'tables';
        },

        loadTableOrder(table) {
            if (!table.orders || table.orders.length === 0) return;

            const order = table.orders[0]; // Asumimos orden activa
            this.currentOrder = order; // Guardamos referencia a la orden actual
            this.selectedTable = table;
            this.selectedTables = []; // Si es fusión, deberíamos buscar las otras mesas

            // Cargar items al carrito
            // Necesitamos buscar el producto completo en this.products para tener imagen, categoria, etc.
            this.cart = order.items.map(item => {
                const product = this.products.find(p => p.id === item.productId);
                return {
                    ...product,
                    quantity: item.quantity,
                    price: item.price // Usar precio guardado por si cambió
                };
            });

            this.dinersCount = order.diners;
            this.currentView = 'menu';
        },

        async sendOrder() {
            if (this.cart.length === 0) return;

            // Si estamos editando una orden existente
            if (this.currentOrder) {
                try {
                    await axios.put(`http://localhost:3000/api/orders/${this.currentOrder.id}/items`, {
                        items: this.cart,
                        total: this.cartTotal
                    });
                    this.cart = [];
                    this.currentOrder = null;
                    this.selectedTable = null;
                    this.selectedTables = [];
                    this.currentView = 'orders'; // O 'tables' si prefieres
                    await this.fetchData();
                } catch (e) {
                    alert("Error al actualizar pedido");
                }
                return;
            }

            // Crear nueva orden
            const orderData = {
                tableIds: this.selectedTable ? [this.selectedTable.id] : [],
                items: this.cart,
                total: this.cartTotal,
                type: this.selectedTable ? 'dinein' : 'takeaway',
                paymentMethod: this.paymentMethod,
                customerName: this.customerName,
                notes: this.orderNotes,
                diners: this.dinersCount,
                userId: JSON.parse(localStorage.getItem('user'))?.id
            };

            // If we have a temporary "selectedTables" array in the component, we should pass it.
            // But for better state management, let's add selectedTables to state.
            if (this.selectedTables && this.selectedTables.length > 0) {
                orderData.tableIds = this.selectedTables.map(t => t.id);
            }

            try {
                await axios.post('http://localhost:3000/api/orders', orderData);
                this.cart = [];
                this.customerName = '';
                this.orderNotes = '';
                this.selectedTable = null;
                this.selectedTables = [];
                this.currentView = 'orders';
                await this.fetchData();
            } catch (error) {
                console.error('Error creating order:', error);
                alert('Error al crear el pedido');
            }
        },

        async updateOrderStatus(orderId, status) {
            try {
                await axios.put(`http://localhost:3000/api/orders/${orderId}/status`, { status });
                this.fetchData(); // Recargar para ver cambios en mesas y lista
            } catch (e) {
                alert("Error al actualizar orden");
            }
        },

        async payOrder(orderId, paymentData) {
            try {
                // paymentData: { amountPaid, change, invoiceData, paymentMethod }
                // Status pasa a 'served' (finalizado/cobrado) o podríamos tener un status 'paid'
                await axios.put(`http://localhost:3000/api/orders/${orderId}/status`, {
                    status: 'served', // O 'paid' si decides usar ese estado
                    ...paymentData
                });
                this.fetchData();
            } catch (e) {
                alert("Error al cobrar orden");
                throw e;
            }
        },

        async createProduct(product) {
            try {
                await axios.post('http://localhost:3000/api/products', product);
                this.fetchData();
            } catch (e) {
                alert("Error al crear producto");
            }
        },

        async updateProduct(product) {
            try {
                await axios.put(`http://localhost:3000/api/products/${product.id}`, product);
                this.fetchData();
            } catch (e) {
                alert("Error al actualizar producto");
            }
        },

        async deleteProduct(id) {
            if (!confirm("¿Eliminar producto?")) return;
            try {
                await axios.delete(`http://localhost:3000/api/products/${id}`);
                this.fetchData();
            } catch (e) {
                alert("Error al eliminar producto");
            }
        },

        async createTable(table) {
            try {
                await axios.post('http://localhost:3000/api/tables', table);
                this.fetchData();
            } catch (e) {
                alert("Error al crear mesa");
            }
        },

        async updateTable(table) {
            try {
                await axios.put(`http://localhost:3000/api/tables/${table.id}`, table);
                this.fetchData();
            } catch (e) {
                alert("Error al actualizar mesa");
            }
        },

        async deleteTable(id) {
            if (!confirm("¿Eliminar mesa?")) return;
            try {
                await axios.delete(`http://localhost:3000/api/tables/${id}`);
                this.fetchData();
            } catch (e) {
                alert("Error al eliminar mesa");
            }
        },

        // User Actions
        async fetchUsers() {
            const response = await axios.get('http://localhost:3000/api/users');
            this.users = response.data;
        },
        async createUser(userData) {
            const response = await axios.post('http://localhost:3000/api/users', userData);
            this.users.push(response.data);
        },
        async updateUser(userData) {
            const response = await axios.put(`http://localhost:3000/api/users/${userData.id}`, userData);
            const index = this.users.findIndex(u => u.id === userData.id);
            if (index !== -1) {
                this.users[index] = response.data;
            }
        },
        async deleteUser(id) {
            await axios.delete(`http://localhost:3000/api/users/${id}`);
            this.users = this.users.filter(u => u.id !== id);
        }
    }
});