<script setup>
import { onMounted, ref, computed, reactive } from 'vue';
import { useRestaurantStore } from '../stores/restaurant';
import { useAuthStore } from '../stores/auth';
import { useRouter } from 'vue-router';
import { formatDistanceToNow } from 'date-fns';
import { es } from 'date-fns/locale';

const store = useRestaurantStore();
const authStore = useAuthStore();
const router = useRouter();
const searchQuery = ref('');
const selectedOrder = ref(null);

// Table Management Logic
const showTableSetupModal = ref(false);
const setupTable = ref(null);
const dinersCount = ref(1);
const tablesToMerge = ref([]);

const openTableSetup = (table) => {
  console.log('Opening table setup for:', table);
  if (table.status !== 'libre') {
    console.log('Table is not free, loading order');
    store.loadTableOrder(table);
    return;
  }
  setupTable.value = table;
  dinersCount.value = 1;
  tablesToMerge.value = [];
  showTableSetupModal.value = true;
  console.log('Modal should be open now. showTableSetupModal:', showTableSetupModal.value);
};

const toggleMergeTable = (table) => {
  const index = tablesToMerge.value.findIndex(t => t.id === table.id);
  if (index === -1) {
    tablesToMerge.value.push(table);
  } else {
    tablesToMerge.value.splice(index, 1);
  }
};

const confirmTableSetup = () => {
  console.log('Confirming table setup...');
  // Set selected tables in store
  store.selectedTable = setupTable.value;
  store.selectedTables = [setupTable.value, ...tablesToMerge.value];
  store.dinersCount = dinersCount.value;
  console.log('Setting currentView to menu');
  store.currentView = 'menu'; // Switch to menu view
  showTableSetupModal.value = false;
  console.log('Table setup confirmed. Current View:', store.currentView);
};

const handleLogout = () => {
  authStore.logout();
  router.push('/login');
};

const handleOrderAction = async (action) => {
  if (!selectedOrder.value) return;
  
  const order = selectedOrder.value;
  let newStatus = '';
  let confirmMsg = '';

  if (action === 'cancel') {
    if (confirm('¿Estás seguro de CANCELAR este pedido?')) {
      await store.updateOrderStatus(order.id, 'cancelled');
      selectedOrder.value = null;
    }
  } else if (action === 'pay') {
    // Redirigir a Caja
    store.currentView = 'checkout';
    selectCheckoutOrder(order);
    selectedOrder.value = null;
  } else if (action === 'ready') {
    if (confirm('¿El pedido está listo para entregar?')) {
      await store.updateOrderStatus(order.id, 'ready');
      selectedOrder.value = null;
    }
  }
};

const configSubView = ref('dashboard');

// Product Management Logic
const showProductModal = ref(false);
const editingProduct = ref(null);
const productForm = ref({
  name: '',
  price: '',
  categoryId: 5,
  image: ''
});

const openProductModal = (product = null) => {
  if (product) {
    editingProduct.value = product;
    productForm.value = { 
      name: product.name, 
      price: product.price, 
      categoryId: product.categoryId, 
      image: product.image 
    };
  } else {
    editingProduct.value = null;
    productForm.value = { name: '', price: '', categoryId: 5, image: '' };
  }
  showProductModal.value = true;
};

const saveProduct = async () => {
  if (editingProduct.value) {
    await store.updateProduct({ ...productForm.value, id: editingProduct.value.id });
  } else {
    await store.createProduct(productForm.value);
  }
  showProductModal.value = false;
};

// Table Management Logic
const showTableModal = ref(false);
const editingTable = ref(null);
const tableForm = ref({
  name: '',
  seats: 4
});

const openTableModal = (table = null) => {
  if (table) {
    editingTable.value = table;
    tableForm.value = { 
      name: table.name, 
      seats: table.seats || 4 
    };
  } else {
    editingTable.value = null;
    tableForm.value = { name: '', seats: 4 };
  }
  showTableModal.value = true;
};

const saveTable = async () => {
  if (editingTable.value) {
    await store.updateTable({ ...tableForm.value, id: editingTable.value.id });
  } else {
    await store.createTable(tableForm.value);
  }
  showTableModal.value = false;
};

// User Management Logic
const showUserModal = ref(false);
const editingUser = ref(null);
const userForm = ref({
  name: '',
  email: '',
  password: '',
  role: 'staff'
});

const openUserModal = (user = null) => {
  if (user) {
    editingUser.value = user;
    userForm.value = { 
      name: user.name, 
      email: user.email, 
      password: '', // Don't show password
      role: user.role 
    };
  } else {
    editingUser.value = null;
    userForm.value = { name: '', email: '', password: '', role: 'staff' };
  }
  showUserModal.value = true;
};

const saveUser = async () => {
  if (editingUser.value) {
    const data = { ...userForm.value, id: editingUser.value.id };
    if (!data.password) delete data.password; // Don't send empty password
    await store.updateUser(data);
  } else {
    await store.createUser(userForm.value);
  }
  showUserModal.value = false;
};

onMounted(() => {
  store.fetchData();
  if (authStore.user.role === 'admin') {
    store.fetchUsers();
  }
});

// Computed for search filtering
const filteredProducts = computed(() => {
  let products = store.filteredProducts;
  if (searchQuery.value) {
    const query = searchQuery.value.toLowerCase();
    products = products.filter(p => 
      p.name.toLowerCase().includes(query) || 
      p.category.name.toLowerCase().includes(query)
    );
  }
  return products;
});

const formatDateTime = (date) => {
  if (!date) return '';
  return new Date(date).toLocaleString('es-MX', { 
    day: '2-digit', 
    month: '2-digit', 
    year: 'numeric', 
    hour: '2-digit', 
    minute: '2-digit',
    hour12: true
  });
};

const getStatusBadgeClass = (status) => {
  switch (status) {
    case 'pending': return 'bg-orange-100 text-orange-800 border-orange-200';
    case 'ready': return 'bg-purple-100 text-purple-800 border-purple-200';
    case 'served': return 'bg-green-100 text-green-800 border-green-200';
    case 'cancelled': return 'bg-red-100 text-red-800 border-red-200';
    default: return 'bg-gray-100 text-gray-800';
  }
};

const getStatusLabel = (status) => {
  switch (status) {
    case 'pending': return 'En espera';
    case 'ready': return 'Listo';
    case 'served': return 'Finalizado';
    case 'cancelled': return 'Cancelado';
    default: return status;
  }
};

const getTypeLabel = (type) => {
  switch (type) {
    case 'dinein': return 'En restaurante';
    case 'takeaway': return 'Para llevar';
    case 'delivery': return 'A domicilio';
    default: return type;
  }
};

const getMergeColor = (orderId) => {
  const colors = [
    'border-blue-500', 'border-purple-500', 'border-pink-500', 
    'border-orange-500', 'border-cyan-500', 'border-lime-500'
  ];
  return colors[orderId % colors.length];
};

const getAvailableSeats = (table) => {
  if (table.status === 'libre') return table.seats;
  if (!table.orders || table.orders.length === 0) return 0;

  const order = table.orders[0];
  // Find all tables with this order
  const orderTables = store.tables.filter(t => t.orders && t.orders.some(o => o.id === order.id));
  const totalCapacity = orderTables.reduce((sum, t) => sum + t.seats, 0);
  const diners = order.diners || 1;
  
  return Math.max(0, totalCapacity - diners);
};

// --- CHECKOUT LOGIC ---
const selectedCheckoutOrder = ref(null);
const paymentForm = reactive({
  method: 'cash',
  amountReceived: 0,
  requireInvoice: false,
  rfc: '',
  razonSocial: '',
  email: '',
  address: '',
  cp: '',
  regimen: ''
});

const checkoutFilter = ref('to_pay'); // 'to_pay', 'paid'

const filteredCheckoutOrders = computed(() => {
  const today = new Date().toISOString().split('T')[0];
  if (checkoutFilter.value === 'to_pay') {
    return store.orders.filter(o => o.status === 'ready');
  } else {
    // Show served orders from today
    return store.orders.filter(o => o.status === 'served' && o.createdAt.startsWith(today));
  }
});

const selectCheckoutOrder = (order) => {
  selectedCheckoutOrder.value = order;
  if (order.status === 'served') {
    // Read-only mode for paid orders
    paymentForm.amountReceived = order.amountPaid || 0;
    paymentForm.method = order.paymentMethod || 'cash';
    paymentForm.requireInvoice = !!order.invoiceData;
    // Populate invoice fields if they exist
    if (order.invoiceData) {
      const data = typeof order.invoiceData === 'string' ? JSON.parse(order.invoiceData) : order.invoiceData;
      paymentForm.rfc = data.rfc || '';
      paymentForm.razonSocial = data.razonSocial || '';
      paymentForm.email = data.email || '';
      paymentForm.address = data.address || '';
      paymentForm.cp = data.cp || '';
      paymentForm.regimen = data.regimen || '';
    }
  } else {
    // Reset for new payment
    paymentForm.amountReceived = 0;
    paymentForm.requireInvoice = false;
    paymentForm.rfc = '';
    paymentForm.razonSocial = '';
    paymentForm.email = '';
    paymentForm.address = '';
    paymentForm.cp = '';
    paymentForm.regimen = '';
  }
};

import { jsPDF } from "jspdf";

const generateTicketPDF = (order, paymentData) => {
  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: [80, 200] // Formato ticket térmico (80mm ancho)
  });

  let y = 10;
  const centerX = 40;

  // Header
  doc.setFontSize(12);
  doc.setFont("helvetica", "bold");
  doc.text(store.settings.name || "POS FENIX", centerX, y, { align: "center" });
  y += 5;
  
  doc.setFontSize(8);
  doc.setFont("helvetica", "normal");
  if (store.settings.address) {
    doc.text(store.settings.address, centerX, y, { align: "center" });
    y += 4;
  }
  if (store.settings.phone) {
    doc.text(`Tel: ${store.settings.phone}`, centerX, y, { align: "center" });
    y += 6;
  }

  // Info Orden
  doc.text(`Fecha: ${formatDateTime(order.createdAt)}`, 5, y);
  y += 4;
  doc.text(`Orden: #${order.dailyOrderNumber}`, 5, y);
  doc.setFontSize(7);
  doc.text(`Ref: ${order.uniqueId || order.id}`, 40, y); // Reference ID (Unique)
  doc.setFontSize(8);
  y += 4;
  doc.text(`Cliente: ${order.customerName || 'General'}`, 5, y);
  y += 4;
  doc.text(`Atendió: ${authStore.user.name}`, 5, y);
  y += 6;

  // Items
  doc.line(5, y, 75, y); // Separator
  y += 4;
  doc.setFont("helvetica", "bold");
  doc.text("Cant  Producto", 5, y);
  doc.text("Total", 75, y, { align: "right" });
  y += 4;
  doc.setFont("helvetica", "normal");
  doc.line(5, y, 75, y);
  y += 4;

  order.items.forEach(item => {
    const productName = item.product ? item.product.name : item.name;
    const lineTotal = (item.quantity * item.price).toFixed(2);
    
    // Truncar nombre si es muy largo
    const name = productName.length > 15 ? productName.substring(0, 15) + '...' : productName;
    
    doc.text(`${item.quantity}`, 5, y);
    doc.text(name, 15, y);
    doc.text(`$${lineTotal}`, 75, y, { align: "right" });
    y += 4;
  });

  doc.line(5, y, 75, y);
  y += 6;

  // Totales
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text("TOTAL:", 40, y, { align: "right" });
  doc.text(`$${Number(order.total).toFixed(2)}`, 75, y, { align: "right" });
  y += 5;

  doc.setFontSize(8);
  doc.setFont("helvetica", "normal");
  doc.text("Efectivo/Pago:", 40, y, { align: "right" });
  doc.text(`$${Number(paymentData.amountPaid).toFixed(2)}`, 75, y, { align: "right" });
  y += 4;
  
  doc.text("Cambio:", 40, y, { align: "right" });
  doc.text(`$${Number(paymentData.change).toFixed(2)}`, 75, y, { align: "right" });
  y += 8;

  // Footer
  doc.setFont("helvetica", "italic");
  doc.text("¡Gracias por su preferencia!", centerX, y, { align: "center" });
  y += 4;
  doc.setFontSize(7);
  doc.text("*** NO TIENE VALIDEZ FISCAL ***", centerX, y, { align: "center" });

  doc.save(`Ticket_Orden_${order.id}.pdf`);
};

const processPayment = async () => {
  if (!selectedCheckoutOrder.value) return;
  
  const change = Math.max(0, paymentForm.amountReceived - selectedCheckoutOrder.value.total);
  
  const paymentData = {
    amountPaid: paymentForm.amountReceived,
    change: change,
    paymentMethod: paymentForm.method,
    invoiceData: paymentForm.requireInvoice ? {
      rfc: paymentForm.rfc,
      razonSocial: paymentForm.razonSocial,
      email: paymentForm.email,
      address: paymentForm.address,
      cp: paymentForm.cp,
      regimen: paymentForm.regimen,
      status: 'requested',
      createdAt: new Date().toISOString()
    } : null
  };

  try {
    await store.payOrder(selectedCheckoutOrder.value.id, paymentData);
    
    // Generar Ticket
    generateTicketPDF(selectedCheckoutOrder.value, paymentData);
    
    alert(`Cobro exitoso.\nCambio: $${change.toFixed(2)}\n\nTicket generado.`);
    selectedCheckoutOrder.value = null;
  } catch (e) {
    console.error(e);
  }
};

const saveSettings = async () => {
  try {
    await store.updateSettings(store.settings);
    alert('Configuración guardada correctamente');
  } catch (e) {
    console.error(e);
    alert('Error al guardar configuración');
  }
};

// --- INVOICING LOGIC ---
const invoiceSearchId = ref('');
const invoiceOrder = ref(null);
const invoiceDateFilter = ref(new Date().toISOString().split('T')[0]); // Default today

const invoiceForm = reactive({
  rfc: '',
  razonSocial: '',
  email: '',
  address: '',
  cp: '',
  regimen: '',
  folio: '',
  file: null, // Base64 string
  fileName: ''
});

const handleFileUpload = (event) => {
  const file = event.target.files[0];
  if (!file) return;
  
  if (file.size > 2 * 1024 * 1024) { // 2MB limit
    alert('El archivo es demasiado grande (Máx 2MB)');
    return;
  }

  const reader = new FileReader();
  reader.onload = (e) => {
    invoiceForm.file = e.target.result;
    invoiceForm.fileName = file.name;
  };
  reader.readAsDataURL(file);
};

const invoiceFilter = ref('to_invoice'); // 'to_invoice', 'invoiced'

const filteredInvoiceOrders = computed(() => {
  if (!invoiceDateFilter.value) return [];
  
  return store.orders.filter(o => {
    // Must be served (paid)
    if (o.status !== 'served') return false;
    // Must match date
    if (!o.createdAt.startsWith(invoiceDateFilter.value)) return false;

    const invoiceData = o.invoiceData ? (typeof o.invoiceData === 'string' ? JSON.parse(o.invoiceData) : o.invoiceData) : null;

    if (invoiceFilter.value === 'to_invoice') {
      // Show orders that requested invoice but are not yet completed
      return invoiceData && invoiceData.status !== 'completed';
    } else {
      // Show orders that are fully invoiced
      return invoiceData && invoiceData.status === 'completed';
    }
  });
});

const selectInvoiceOrder = (order) => {
  invoiceOrder.value = order;
  // Pre-fill form if data exists
  if (order.invoiceData) {
    const data = typeof order.invoiceData === 'string' ? JSON.parse(order.invoiceData) : order.invoiceData;
    invoiceForm.rfc = data.rfc || '';
    invoiceForm.razonSocial = data.razonSocial || '';
    invoiceForm.email = data.email || '';
    invoiceForm.address = data.address || '';
    invoiceForm.cp = data.cp || '';
    invoiceForm.regimen = data.regimen || '';
    invoiceForm.folio = data.folio || '';
    invoiceForm.file = data.file || null;
    invoiceForm.fileName = data.fileName || '';
  } else {
    // Reset form
    invoiceForm.rfc = '';
    invoiceForm.razonSocial = '';
    invoiceForm.email = '';
    invoiceForm.address = '';
    invoiceForm.cp = '';
    invoiceForm.regimen = '';
    invoiceForm.folio = '';
    invoiceForm.file = null;
    invoiceForm.fileName = '';
  }
};

const searchOrderForInvoice = async () => {
  if (!invoiceSearchId.value) return;
  const searchId = parseInt(invoiceSearchId.value);

  // 1. Try to find by Daily Order Number in the filtered list (current date)
  let order = filteredInvoiceOrders.value.find(o => o.dailyOrderNumber === searchId);

  // 2. If not found, try to find by Unique ID (String) or Database ID (Int)
  if (!order) {
    // Try finding by uniqueId string
    order = store.orders.find(o => o.uniqueId === invoiceSearchId.value);
    
    // Fallback to DB ID if input is a number
    if (!order && !isNaN(searchId)) {
      order = store.orders.find(o => o.id === searchId);
    }
  }
  
  if (order) {
    selectInvoiceOrder(order);
  } else {
    alert('Pedido no encontrado (Buscado por # Orden del día, Ref Única o ID)');
    invoiceOrder.value = null;
  }
};

const saveInvoiceData = async () => {
  if (!invoiceOrder.value) return;
  
  try {
    const order = invoiceOrder.value;
    
    // Determine status: if folio and file are present, mark as completed
    const isCompleted = invoiceForm.folio && invoiceForm.file;
    const currentData = typeof order.invoiceData === 'string' ? JSON.parse(order.invoiceData) : (order.invoiceData || {});
    
    await store.payOrder(order.id, {
      status: order.status, // Keep same status
      amountPaid: order.amountPaid,
      change: order.change,
      invoiceData: { 
        ...currentData,
        ...invoiceForm,
        status: isCompleted ? 'completed' : (currentData.status || 'requested'),
        updatedAt: new Date().toISOString()
      }
    });
    
    alert('Datos de facturación guardados correctamente');
    // Don't clear invoiceOrder immediately so user can see it's saved
    // invoiceOrder.value = null; 
    invoiceSearchId.value = '';
  } catch (e) {
    console.error(e);
    alert('Error al guardar datos de facturación');
  }
};
</script>

<template>
  <div class="flex h-screen bg-gray-50 font-sans text-gray-900 overflow-hidden">

    <!-- SIDEBAR -->
    <aside class="w-64 bg-slate-900 text-white flex flex-col shadow-xl z-20">
      <div class="p-6 flex items-center gap-4 border-b border-slate-800">
        <div v-if="store.settings.logo" class="w-10 h-10 rounded-full bg-white flex items-center justify-center overflow-hidden shadow-lg">
           <img :src="store.settings.logo" alt="Logo" class="w-full h-full object-cover">
        </div>
        <div v-else class="w-10 h-10 rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center font-bold text-lg shadow-lg">
          {{ store.settings.name ? store.settings.name.charAt(0).toUpperCase() : 'FX' }}
        </div>
        <div>
          <h1 class="font-bold text-lg tracking-wide">{{ store.settings.name || 'POS FENIX' }}</h1>
          <p class="text-xs text-slate-400 uppercase tracking-wider">POS SYSTEM</p>
        </div>
      </div>

      <nav class="flex-1 py-6 space-y-1 px-3">
        <a href="#" @click.prevent="store.currentView = 'dashboard'" 
           :class="store.currentView === 'dashboard' ? 'bg-indigo-600 text-white shadow-md' : 'text-slate-400 hover:bg-slate-800 hover:text-white'"
           class="flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-200 group">
           <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z"></path></svg>
           <span class="font-medium">Dashboard</span>
        </a>
        <a href="#" @click.prevent="store.currentView = 'menu'; store.selectedTable = null" 
           :class="store.currentView === 'menu' ? 'bg-indigo-600 text-white shadow-md' : 'text-slate-400 hover:bg-slate-800 hover:text-white'"
           class="flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-200 group">
           <span class="w-2 h-2 rounded-full" :class="store.currentView === 'menu' ? 'bg-white' : 'bg-slate-600 group-hover:bg-white'"></span>
           <span class="font-medium">Express</span>
        </a>
        <a href="#" @click.prevent="store.currentView = 'tables'" 
           :class="store.currentView === 'tables' ? 'bg-indigo-600 text-white shadow-md' : 'text-slate-400 hover:bg-slate-800 hover:text-white'"
           class="flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-200 group">
           <span class="w-2 h-2 rounded-full" :class="store.currentView === 'tables' ? 'bg-white' : 'bg-slate-600 group-hover:bg-white'"></span>
           <span class="font-medium">Mesas</span>
        </a>
        <a href="#" v-if="authStore.user.role === 'admin'" @click.prevent="store.currentView = 'orders'" 
           :class="store.currentView === 'orders' ? 'bg-indigo-600 text-white shadow-md' : 'text-slate-400 hover:bg-slate-800 hover:text-white'"
           class="flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-200 group">
           <span class="w-2 h-2 rounded-full" :class="store.currentView === 'orders' ? 'bg-white' : 'bg-slate-600 group-hover:bg-white'"></span>
           <span class="font-medium">Pedidos</span>
        </a>
        <a href="#" @click.prevent="store.currentView = 'checkout'" 
           :class="store.currentView === 'checkout' ? 'bg-indigo-600 text-white shadow-md' : 'text-slate-400 hover:bg-slate-800 hover:text-white'"
           class="flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-200 group">
           <span class="w-2 h-2 rounded-full" :class="store.currentView === 'checkout' ? 'bg-white' : 'bg-slate-600 group-hover:bg-white'"></span>
           <span class="font-medium">Caja</span>
        </a>
        <a href="#" @click.prevent="store.currentView = 'invoices'" 
           :class="store.currentView === 'invoices' ? 'bg-indigo-600 text-white shadow-md' : 'text-slate-400 hover:bg-slate-800 hover:text-white'"
           class="flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-200 group">
           <span class="w-2 h-2 rounded-full" :class="store.currentView === 'invoices' ? 'bg-white' : 'bg-slate-600 group-hover:bg-white'"></span>
           <span class="font-medium">Facturación</span>
        </a>

      </nav>

      <div class="p-4 border-t border-slate-800 space-y-1">
        <a href="#" v-if="authStore.user.role === 'admin'" @click.prevent="store.currentView = 'config'" 
           :class="store.currentView === 'config' ? 'text-white bg-slate-800' : 'text-slate-400 hover:text-white'"
           class="flex items-center gap-3 px-4 py-2 text-sm transition-colors rounded-lg">
          <span class="w-1.5 h-1.5 rounded-full" :class="store.currentView === 'config' ? 'bg-indigo-500' : 'bg-slate-600'"></span> Configuración
        </a>
        <a href="#" @click.prevent="authStore.logout()" class="flex items-center gap-3 px-4 py-2 text-sm text-red-400 hover:text-red-300 transition-colors">
          <span class="w-1.5 h-1.5 rounded-full bg-red-500"></span> Cerrar sesión
        </a>
      </div>
    </aside>

    <!-- CONTENIDO PRINCIPAL -->
    <main class="flex-1 flex flex-col min-w-0 bg-gray-50">

      <!-- TOPBAR -->
      <header class="bg-white h-16 border-b border-gray-200 flex items-center justify-between px-8 shadow-sm z-10">
        <div class="w-96 relative">
          <input v-model="searchQuery" type="text" placeholder="Buscar menú, pedidos, mesas..." 
                 class="w-full pl-10 pr-4 py-2 bg-gray-100 border-none rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 focus:bg-white transition-all" />
          <span class="absolute left-3 top-2.5 text-gray-400">🔍</span>
        </div>

        <div class="flex items-center gap-4">
          <div class="text-right hidden sm:block">
            <p class="text-sm font-semibold text-gray-800">{{ authStore.user.name || 'Usuario' }}</p>
            <p class="text-xs text-gray-500 capitalize">{{ authStore.user.role }}</p>
          </div>
          <div class="w-10 h-10 rounded-full bg-gray-200 flex items-center justify-center text-gray-600 font-bold border-2 border-white shadow-sm">
            {{ (authStore.user.name || 'U').charAt(0).toUpperCase() }}
          </div>
        </div>
      </header>

      <div class="flex-1 flex overflow-hidden">

        <!-- COLUMNA PRINCIPAL (SCROLLABLE) -->
        <div class="flex-1 overflow-y-auto p-8">
          
          <!-- VISTA: DASHBOARD -->
          <section v-if="store.currentView === 'dashboard'" class="space-y-8 animate-fade-in">
            <h2 class="text-2xl font-bold text-gray-800">Dashboard</h2>

            <!-- KPI Cards -->
            <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
              <!-- Ventas Hoy (Solo Admin) -->
              <div v-if="authStore.user.role === 'admin'" class="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 flex items-center gap-4">
                <div class="w-14 h-14 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center">
                  <svg class="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
                </div>
                <div>
                  <p class="text-sm text-gray-500 font-medium">Ventas de Hoy</p>
                  <p class="text-2xl font-bold text-gray-900">${{ store.todaySales }}</p>
                </div>
              </div>

              <!-- Estado Mesas (Todos) -->
              <div class="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 flex items-center gap-4">
                <div class="w-14 h-14 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center">
                  <svg class="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"></path></svg>
                </div>
                <div>
                  <p class="text-sm text-gray-500 font-medium">Mesas</p>
                  <p class="text-2xl font-bold text-gray-900">
                    <span class="text-rose-500">{{ store.tableStats.occupied }} Ocupadas</span> / 
                    <span class="text-emerald-500">{{ store.tableStats.free }} Libres</span>
                  </p>
                </div>
              </div>

              <!-- Pedidos Pendientes (Solo Admin) -->
              <div v-if="authStore.user.role === 'admin'" class="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 flex items-center gap-4">
                <div class="w-14 h-14 rounded-full bg-orange-50 text-orange-600 flex items-center justify-center">
                  <svg class="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
                </div>
                <div>
                  <p class="text-sm text-gray-500 font-medium">En Espera</p>
                  <p class="text-2xl font-bold text-gray-900">{{ store.pendingCount }} Pedidos</p>
                </div>
              </div>
            </div>

            <div v-if="authStore.user.role === 'admin'" class="grid grid-cols-1 lg:grid-cols-2 gap-8">
              <!-- Top Productos -->
              <div class="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
                <h3 class="text-lg font-bold text-gray-800 mb-6">Top 5 Productos (Semana)</h3>
                <div class="space-y-4">
                  <div v-for="(item, index) in store.topProducts" :key="index" class="flex items-center gap-4">
                    <span class="w-6 h-6 rounded-full bg-gray-100 text-gray-600 text-xs font-bold flex items-center justify-center">{{ index + 1 }}</span>
                    <div class="flex-1">
                      <div class="flex justify-between text-sm mb-1">
                        <span class="font-medium text-gray-700">{{ item.name }}</span>
                        <span class="font-bold text-gray-900">{{ item.count }} vendidos</span>
                      </div>
                      <div class="w-full bg-gray-100 rounded-full h-2">
                        <div class="bg-indigo-500 h-2 rounded-full" :style="{ width: `${(item.count / (store.topProducts[0]?.count || 1)) * 100}%` }"></div>
                      </div>
                    </div>
                  </div>
                  <div v-if="store.topProducts.length === 0" class="text-center text-gray-400 py-4">
                    No hay datos suficientes
                  </div>
                </div>
              </div>

              <!-- Gráfico Ventas -->
              <div class="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 flex flex-col">
                <h3 class="text-lg font-bold text-gray-800 mb-6">Ventas de la Semana</h3>
                <div class="flex-1 flex items-end justify-between gap-2 min-h-[200px]">
                  <div v-for="day in store.weeklySales" :key="day.date" class="flex flex-col items-center gap-2 w-full group">
                    <div class="relative w-full flex justify-end flex-col items-center h-40">
                      <div class="w-full bg-indigo-500 rounded-t-md transition-all duration-500 group-hover:bg-indigo-600"
                           :style="{ height: `${day.total > 0 ? (day.total / (Math.max(...store.weeklySales.map(d => d.total)) || 1)) * 100 : 2}%` }">
                      </div>
                      <!-- Tooltip -->
                      <div class="absolute -top-8 bg-gray-800 text-white text-xs px-2 py-1 rounded opacity-0 group-hover:opacity-100 transition-opacity">
                        ${{ day.total }}
                      </div>
                    </div>
                    <span class="text-xs text-gray-500 font-medium uppercase">{{ day.dayName }}</span>
                  </div>
                </div>
              </div>
            </div>
          </section>



          <!-- VISTA: MENÚ (EXPRESS O MESA) -->
          <section v-if="store.currentView === 'menu'" class="space-y-6 animate-fade-in">
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <h2 class="text-2xl font-bold text-gray-800">
                {{ store.selectedTables && store.selectedTables.length > 0 
                   ? `Mesa(s): ${store.selectedTables.map(t => t.name).join(', ')}` 
                   : (store.selectedTable ? `Menú - ${store.selectedTable.name}` : 'Servicio Express') 
                }}
              </h2>

              <div class="flex flex-wrap gap-2">
                <button v-for="cat in ['all', 'tacos', 'hamburguesas', 'antojitos', 'bebidas']" :key="cat"
                        @click="store.selectedCategory = cat"
                        :class="store.selectedCategory === cat ? 'bg-indigo-600 text-white shadow-md ring-2 ring-indigo-200' : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'"
                        class="px-4 py-1.5 rounded-full text-sm font-medium transition-all capitalize">
                  {{ cat === 'all' ? 'Todo' : cat }}
                </button>
              </div>
            </div>
            
            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
              <article v-for="product in filteredProducts" :key="product.id" 
                       @click="store.addToCart(product)"
                       class="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden hover:shadow-lg hover:-translate-y-1 transition-all cursor-pointer group">
                <div class="h-32 bg-gray-100 relative overflow-hidden">
                   <!-- Placeholder image pattern -->
                   <div class="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-end justify-center pb-2">
                     <span class="text-white text-xs font-medium">Agregar +</span>
                   </div>
                   <img v-if="product.image" :src="product.image" class="w-full h-full object-cover" alt="">
                   <div v-else class="w-full h-full bg-indigo-50/50 flex items-center justify-center text-indigo-200">
                     <svg class="w-12 h-12" fill="currentColor" viewBox="0 0 20 20"><path fill-rule="evenodd" d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z" clip-rule="evenodd"></path></svg>
                   </div>
                </div>
                <div class="p-4">
                  <span class="text-xs font-semibold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded uppercase tracking-wide">{{ product.category.name }}</span>
                  <h3 class="mt-2 font-bold text-gray-800 leading-tight">{{ product.name }}</h3>
                  <div class="mt-4 flex items-center justify-between">
                    <span class="text-lg font-bold text-gray-900">${{ product.price }}</span>
                    <button class="w-8 h-8 rounded-full bg-gray-100 text-gray-600 flex items-center justify-center hover:bg-indigo-600 hover:text-white transition-colors">
                      +
                    </button>
                  </div>
                </div>
              </article>
            </div>
          </section>

          <!-- VISTA: MESAS -->
          <section v-if="store.currentView === 'tables'" class="space-y-6">
            <div class="flex items-center justify-between">
              <h2 class="text-2xl font-bold text-gray-800">Mapa de Mesas</h2>
              <div class="flex gap-4 text-sm font-medium">
                <span class="flex items-center gap-2"><span class="w-3 h-3 rounded-full bg-emerald-500 shadow-sm"></span> Libre</span>
                <span class="flex items-center gap-2"><span class="w-3 h-3 rounded-full bg-rose-500 shadow-sm"></span> Ocupada</span>
                <span class="flex items-center gap-2"><span class="w-3 h-3 rounded-full bg-amber-400 shadow-sm"></span> Reservada</span>
              </div>
            </div>

            <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-6">
              <div v-for="table in store.tables" :key="table.id" 
                   @click="openTableSetup(table)"
                   :class="[
                     'bg-white rounded-2xl p-6 shadow-sm border flex flex-col items-center justify-center gap-3 cursor-pointer hover:shadow-md transition-all relative overflow-hidden',
                     table.orders && table.orders.length > 0 ? getMergeColor(table.orders[0].id) : 'border-gray-100'
                   ]">
                 <!-- Merge Indicator -->
                 <div v-if="table.orders && table.orders.length > 0" 
                      class="absolute top-0 left-0 w-full h-1.5"
                      :class="getMergeColor(table.orders[0].id).replace('border-', 'bg-')">
                 </div>

                 <div class="w-16 h-16 rounded-full flex items-center justify-center text-xl font-bold text-white shadow-md transition-transform hover:scale-110"
                      :class="{
                        'bg-emerald-500': table.status === 'libre',
                        'bg-rose-500': table.status === 'ocupada',
                        'bg-amber-400': table.status === 'reservada'
                      }">
                   {{ table.name.replace('Mesa ', '') }}
                 </div>
                 <div class="text-center">
                   <div class="font-semibold text-gray-700">{{ table.name }}</div>
                   <div class="text-xs text-gray-500">
                     <span v-if="table.status === 'libre'">{{ table.seats }} lugares</span>
                     <span v-else class="font-bold text-indigo-600">
                       {{ getAvailableSeats(table) }} lugares disp.
                     </span>
                   </div>
                 </div>
              </div>
            </div>
          </section>


          <!-- VISTA: PEDIDOS -->
          <section v-if="store.currentView === 'orders'" class="space-y-6">
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div class="flex items-center gap-4">
                <h2 class="text-2xl font-bold text-gray-800">Pedidos</h2>
                <input type="date" v-model="store.orderDateFilter" class="bg-white border border-gray-200 rounded-lg px-3 py-1.5 text-sm font-medium text-gray-600 focus:ring-2 focus:ring-indigo-500 outline-none shadow-sm">
              </div>
              
              <div class="flex gap-2 overflow-x-auto pb-2">
                <button v-for="filter in ['all', 'pending', 'ready', 'served', 'cancelled']" :key="filter"
                        @click="store.orderFilter = filter"
                        :class="store.orderFilter === filter ? 'bg-indigo-600 text-white shadow-md' : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'"
                        class="px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-all">
                  {{ 
                    filter === 'all' ? 'Todos' : 
                    (filter === 'pending' ? 'En Espera' : 
                    (filter === 'ready' ? 'Listos' : 
                    (filter === 'served' ? 'Finalizados' : 'Cancelados'))) 
                  }}
                </button>
              </div>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              <div v-for="order in store.filteredOrders" :key="order.id" 
                   @click="selectedOrder = order"
                   class="bg-white rounded-xl shadow-sm border border-gray-100 p-5 hover:shadow-md transition-shadow cursor-pointer">
                <div class="flex justify-between items-start mb-4">
                  <span class="font-bold text-lg text-gray-800">Pedido #{{ order.dailyOrderNumber }} <span class="text-sm text-gray-400 font-normal">(ID: {{ order.uniqueId }})</span></span>
                  <span class="px-2.5 py-0.5 rounded-full text-xs font-medium border" :class="getStatusBadgeClass(order.status)">
                    {{ getStatusLabel(order.status) }}
                  </span>
                </div>

                <div class="text-sm text-gray-600 mb-4 space-y-1">
                  <p class="flex items-center gap-2">
                    <span class="font-medium text-gray-900">{{ order.table ? order.table.name : 'Para llevar' }}</span>
                    <span class="text-gray-300">•</span>
                    <span>{{ order.items.length }} platillos</span>
                  </p>
                  <p class="text-indigo-600 font-medium">{{ getTypeLabel(order.type) }}</p>
                </div>

                <div class="pt-4 border-t border-gray-100 flex items-center justify-between text-xs text-gray-500">
                  <span>{{ formatDateTime(order.createdAt) }}</span>
                  
                  <button v-if="order.status === 'pending'" 
                          @click.stop="store.updateOrderStatus(order.id, 'ready')"
                          class="bg-indigo-100 text-indigo-700 px-3 py-1.5 rounded-lg font-bold hover:bg-indigo-200 transition-colors flex items-center gap-1">
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"></path></svg>
                    Listo
                  </button>
                  
                  <button v-else class="text-indigo-600 hover:text-indigo-800 font-medium">Ver detalles →</button>
                </div>
              </div>
            </div>
          </section>

          <!-- VISTA: CONFIGURACIÓN -->
          <section v-if="store.currentView === 'config'" class="space-y-6">
            
            <!-- DASHBOARD DE CONFIGURACIÓN -->
            <div v-if="configSubView === 'dashboard'" class="grid grid-cols-1 md:grid-cols-3 gap-6">
              <!-- Card Gestión Menú -->
              <div @click="configSubView = 'menu'" class="bg-white p-8 rounded-2xl shadow-sm border border-gray-100 flex flex-col items-center justify-center gap-4 cursor-pointer hover:shadow-lg hover:-translate-y-1 transition-all group">
                <div class="w-20 h-20 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center group-hover:bg-indigo-600 group-hover:text-white transition-colors">
                  <svg class="w-10 h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"></path></svg>
                </div>
                <h3 class="text-xl font-bold text-gray-800">Gestión de Menú</h3>
                <p class="text-sm text-gray-500 text-center">Agregar, editar y eliminar platillos del menú</p>
              </div>

              <!-- Card Gestión Mesas -->
              <div @click="configSubView = 'tables'" class="bg-white p-8 rounded-2xl shadow-sm border border-gray-100 flex flex-col items-center justify-center gap-4 cursor-pointer hover:shadow-lg hover:-translate-y-1 transition-all group">
                <div class="w-20 h-20 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center group-hover:bg-emerald-600 group-hover:text-white transition-colors">
                  <svg class="w-10 h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6h16M4 10h16M4 14h16M4 18h16"></path></svg>
                </div>
                <h3 class="text-xl font-bold text-gray-800">Gestión de Mesas</h3>
                <p class="text-sm text-gray-500 text-center">Configurar distribución y estado de mesas</p>
              </div>

              <!-- Card Gestión Personal -->
              <div @click="configSubView = 'users'" class="bg-white p-8 rounded-2xl shadow-sm border border-gray-100 flex flex-col items-center justify-center gap-4 cursor-pointer hover:shadow-lg hover:-translate-y-1 transition-all group">
                <div class="w-20 h-20 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center group-hover:bg-amber-600 group-hover:text-white transition-colors">
                  <svg class="w-10 h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z"></path></svg>
                </div>
                <h3 class="text-xl font-bold text-gray-800">Gestión de Personal</h3>
                <p class="text-sm text-gray-500 text-center">Administrar cuentas y permisos</p>
              </div>

              <!-- Card Datos del Negocio -->
              <div @click="configSubView = 'settings'" class="bg-white p-8 rounded-2xl shadow-sm border border-gray-100 flex flex-col items-center justify-center gap-4 cursor-pointer hover:shadow-lg hover:-translate-y-1 transition-all group">
                <div class="w-20 h-20 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center group-hover:bg-blue-600 group-hover:text-white transition-colors">
                  <svg class="w-10 h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"></path></svg>
                </div>
                <h3 class="text-xl font-bold text-gray-800">Datos del Negocio</h3>
                <p class="text-sm text-gray-500 text-center">Nombre, dirección, logo y facturación</p>
              </div>
            </div>

            <!-- SUB-VISTA: GESTIÓN DE MENÚ -->
            <div v-if="configSubView === 'menu'" class="space-y-6 animate-fade-in">
              <div class="flex items-center justify-between">
                <div class="flex items-center gap-4">
                  <button @click="configSubView = 'dashboard'" class="w-10 h-10 rounded-full bg-gray-100 flex items-center justify-center hover:bg-gray-200 transition-colors">
                    <svg class="w-5 h-5 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path></svg>
                  </button>
                  <h2 class="text-2xl font-bold text-gray-800">Gestión del Menú</h2>
                </div>
                <button @click="openProductModal()" class="bg-indigo-600 text-white px-4 py-2 rounded-lg shadow-md hover:bg-indigo-700 transition-colors font-bold flex items-center gap-2">
                  <span>+</span> Nuevo Producto
                </button>
              </div>

              <div class="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
                <table class="w-full text-left border-collapse">
                  <thead>
                    <tr class="bg-gray-50 border-b border-gray-100 text-xs uppercase text-gray-500 font-bold">
                      <th class="p-4">Imagen</th>
                      <th class="p-4">Nombre</th>
                      <th class="p-4">Categoría</th>
                      <th class="p-4">Precio</th>
                      <th class="p-4 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-gray-50">
                    <tr v-for="product in store.products" :key="product.id" class="hover:bg-gray-50 transition-colors">
                      <td class="p-4">
                        <div class="w-12 h-12 rounded-lg bg-gray-100 overflow-hidden">
                          <img v-if="product.image" :src="product.image" class="w-full h-full object-cover" alt="">
                          <div v-else class="w-full h-full flex items-center justify-center text-gray-300 text-xs">IMG</div>
                        </div>
                      </td>
                      <td class="p-4 font-medium text-gray-800">{{ product.name }}</td>
                      <td class="p-4 text-sm text-gray-500">{{ product.category.name }}</td>
                      <td class="p-4 font-bold text-gray-900">${{ product.price }}</td>
                      <td class="p-4 text-right space-x-2">
                        <button @click="openProductModal(product)" class="text-indigo-600 hover:text-indigo-800 font-medium text-sm">Editar</button>
                        <button @click="store.deleteProduct(product.id)" class="text-red-500 hover:text-red-700 font-medium text-sm">Eliminar</button>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            <!-- SUB-VISTA: GESTIÓN DE MESAS -->
            <div v-if="configSubView === 'tables'" class="space-y-6 animate-fade-in">
              <div class="flex items-center justify-between">
                <div class="flex items-center gap-4">
                  <button @click="configSubView = 'dashboard'" class="w-10 h-10 rounded-full bg-gray-100 flex items-center justify-center hover:bg-gray-200 transition-colors">
                    <svg class="w-5 h-5 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path></svg>
                  </button>
                  <h2 class="text-2xl font-bold text-gray-800">Gestión de Mesas</h2>
                </div>
                <button @click="openTableModal()" class="bg-indigo-600 text-white px-4 py-2 rounded-lg shadow-md hover:bg-indigo-700 transition-colors font-bold flex items-center gap-2">
                  <span>+</span> Nueva Mesa
                </button>
              </div>

              <div class="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
                <table class="w-full text-left border-collapse">
                  <thead>
                    <tr class="bg-gray-50 border-b border-gray-100 text-xs uppercase text-gray-500 font-bold">
                      <th class="p-4">ID</th>
                      <th class="p-4">Nombre</th>
                      <th class="p-4">Asientos</th>
                      <th class="p-4">Estado</th>
                      <th class="p-4 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-gray-50">
                    <tr v-for="table in store.tables" :key="table.id" class="hover:bg-gray-50 transition-colors">
                      <td class="p-4 font-bold text-gray-400">#{{ table.id }}</td>
                      <td class="p-4 font-medium text-gray-800">{{ table.name }}</td>
                      <td class="p-4 text-gray-600">{{ table.seats }} personas</td>
                      <td class="p-4">
                        <span class="px-2 py-1 rounded text-xs font-bold uppercase"
                              :class="{
                                'bg-emerald-100 text-emerald-700': table.status === 'libre',
                                'bg-rose-100 text-rose-700': table.status === 'ocupada',
                                'bg-amber-100 text-amber-700': table.status === 'reservada'
                              }">
                          {{ table.status }}
                        </span>
                      </td>
                      <td class="p-4 text-right space-x-2">
                        <button @click="openTableModal(table)" class="text-indigo-600 hover:text-indigo-800 font-medium text-sm">Editar</button>
                        <button @click="store.deleteTable(table.id)" class="text-red-500 hover:text-red-700 font-medium text-sm">Eliminar</button>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
            <!-- SUB-VISTA: GESTIÓN DE PERSONAL -->
            <div v-if="configSubView === 'users'" class="space-y-6 animate-fade-in">
              <div class="flex items-center justify-between">
                <div class="flex items-center gap-4">
                  <button @click="configSubView = 'dashboard'" class="w-10 h-10 rounded-full bg-gray-100 flex items-center justify-center hover:bg-gray-200 transition-colors">
                    <svg class="w-5 h-5 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path></svg>
                  </button>
                  <h2 class="text-2xl font-bold text-gray-800">Gestión de Personal</h2>
                </div>
                <button @click="openUserModal()" class="bg-indigo-600 text-white px-4 py-2 rounded-lg shadow-md hover:bg-indigo-700 transition-colors font-bold flex items-center gap-2">
                  <span>+</span> Nuevo Usuario
                </button>
              </div>

              <div class="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
                <table class="w-full text-left border-collapse">
                  <thead>
                    <tr class="bg-gray-50 border-b border-gray-100 text-xs uppercase text-gray-500 font-bold">
                      <th class="p-4">Nombre</th>
                      <th class="p-4">Email</th>
                      <th class="p-4">Rol</th>
                      <th class="p-4 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-gray-50">
                    <tr v-for="user in store.users" :key="user.id" class="hover:bg-gray-50 transition-colors">
                      <td class="p-4 font-medium text-gray-800">{{ user.name }}</td>
                      <td class="p-4 text-gray-600">{{ user.email }}</td>
                      <td class="p-4">
                        <span class="px-2 py-1 rounded text-xs font-bold uppercase"
                              :class="user.role === 'admin' ? 'bg-purple-100 text-purple-700' : 'bg-blue-100 text-blue-700'">
                          {{ user.role }}
                        </span>
                      </td>
                      <td class="p-4 text-right space-x-2">
                        <button @click="openUserModal(user)" class="text-indigo-600 hover:text-indigo-800 font-medium text-sm">Editar</button>
                        <button v-if="user.id !== authStore.user.id" @click="store.deleteUser(user.id)" class="text-red-500 hover:text-red-700 font-medium text-sm">Eliminar</button>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            <!-- SUB-VISTA: DATOS DEL NEGOCIO -->
            <div v-if="configSubView === 'settings'" class="space-y-6 animate-fade-in">
              <div class="flex items-center justify-between">
                <div class="flex items-center gap-4">
                  <button @click="configSubView = 'dashboard'" class="w-10 h-10 rounded-full bg-gray-100 flex items-center justify-center hover:bg-gray-200 transition-colors">
                    <svg class="w-5 h-5 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path></svg>
                  </button>
                  <h2 class="text-2xl font-bold text-gray-800">Datos del Negocio</h2>
                </div>
                <button @click="saveSettings" class="bg-indigo-600 text-white px-6 py-2 rounded-lg shadow-md hover:bg-indigo-700 transition-colors font-bold flex items-center gap-2">
                  <span>💾</span> Guardar Cambios
                </button>
              </div>

              <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-8">
                <div class="grid grid-cols-1 md:grid-cols-2 gap-8">
                  <!-- Identidad -->
                  <div class="space-y-4">
                    <h3 class="text-lg font-bold text-gray-800 border-b pb-2">Identidad</h3>
                    <div>
                      <label class="block text-sm font-bold text-gray-700 mb-1">Nombre del Negocio</label>
                      <input v-model="store.settings.name" type="text" class="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none">
                    </div>
                    <div>
                      <label class="block text-sm font-bold text-gray-700 mb-1">URL del Logo</label>
                      <input v-model="store.settings.logo" type="text" placeholder="https://..." class="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none">
                      <p class="text-xs text-gray-500 mt-1">Recomendado: Imagen cuadrada, fondo transparente.</p>
                    </div>
                    <div class="mt-4 p-4 bg-gray-50 rounded-lg flex items-center justify-center border border-dashed border-gray-300">
                      <img v-if="store.settings.logo" :src="store.settings.logo" class="h-24 object-contain" />
                      <span v-else class="text-gray-400">Vista previa del logo</span>
                    </div>
                  </div>

                  <!-- Contacto y Dirección -->
                  <div class="space-y-4">
                    <h3 class="text-lg font-bold text-gray-800 border-b pb-2">Ubicación y Contacto</h3>
                    <div>
                      <label class="block text-sm font-bold text-gray-700 mb-1">Dirección Completa</label>
                      <textarea v-model="store.settings.address" rows="3" class="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none"></textarea>
                    </div>
                    <div class="grid grid-cols-2 gap-4">
                      <div>
                        <label class="block text-sm font-bold text-gray-700 mb-1">Teléfono</label>
                        <input v-model="store.settings.phone" type="text" class="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none">
                      </div>
                      <div>
                        <label class="block text-sm font-bold text-gray-700 mb-1">Email</label>
                        <input v-model="store.settings.email" type="email" class="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none">
                      </div>
                    </div>
                  </div>

                  <!-- Datos Fiscales -->
                  <div class="space-y-4 md:col-span-2">
                    <h3 class="text-lg font-bold text-gray-800 border-b pb-2">Datos Fiscales (Para Facturación)</h3>
                    <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label class="block text-sm font-bold text-gray-700 mb-1">Razón Social</label>
                        <input v-model="store.settings.razonSocial" type="text" class="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none">
                      </div>
                      <div>
                        <label class="block text-sm font-bold text-gray-700 mb-1">RFC</label>
                        <input v-model="store.settings.rfc" type="text" class="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none">
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <!-- VISTA: FACTURACIÓN -->
          <section v-if="store.currentView === 'invoices'" class="space-y-6 animate-fade-in">
            <h2 class="text-2xl font-bold text-gray-800">Facturación</h2>
            
            <div class="bg-white rounded-2xl shadow-sm border border-gray-100 p-8 max-w-6xl mx-auto">
              <!-- Buscador -->
              <div class="grid grid-cols-1 md:grid-cols-2 gap-8 mb-8">
                <!-- Por ID -->
                <div class="bg-gray-50 p-6 rounded-xl border border-gray-100">
                  <h3 class="font-bold text-gray-800 mb-4">Buscar por Ticket</h3>
                  <div class="flex gap-2">
                    <div class="relative flex-1">
                      <span class="absolute left-4 top-3.5 text-gray-400">#</span>
                      <input v-model="invoiceSearchId" @keyup.enter="searchOrderForInvoice" type="number" 
                             class="w-full pl-8 pr-4 py-3 bg-white border border-gray-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none transition-all"
                             placeholder="Ej. 123">
                    </div>
                    <button @click="searchOrderForInvoice" class="px-4 py-3 bg-indigo-600 text-white font-bold rounded-xl hover:bg-indigo-700 transition-colors shadow-lg shadow-indigo-200">
                      Buscar
                    </button>
                  </div>
                </div>

                <!-- Por Fecha -->
                <div class="bg-gray-50 p-6 rounded-xl border border-gray-100">
                  <h3 class="font-bold text-gray-800 mb-4">Historial del Día</h3>
                  <div class="flex gap-2">
                    <input v-model="invoiceDateFilter" type="date" 
                           class="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none transition-all">
                  </div>
                </div>
              </div>

              <div class="grid grid-cols-1 lg:grid-cols-3 gap-8">
                <!-- Lista de Resultados (Fecha) -->
                <div class="lg:col-span-1 space-y-4 max-h-[600px] overflow-y-auto pr-2">
                  <div class="flex p-1 bg-gray-200 rounded-lg mb-4">
                    <button @click="invoiceFilter = 'to_invoice'" 
                            :class="invoiceFilter === 'to_invoice' ? 'bg-white text-indigo-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'"
                            class="flex-1 py-2 rounded-md text-sm font-bold transition-all">
                      Por Facturar
                    </button>
                    <button @click="invoiceFilter = 'invoiced'" 
                            :class="invoiceFilter === 'invoiced' ? 'bg-white text-emerald-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'"
                            class="flex-1 py-2 rounded-md text-sm font-bold transition-all">
                      Facturados
                    </button>
                  </div>

                  <h3 class="font-bold text-gray-700 uppercase text-xs tracking-wider mb-2">
                    Pedidos del {{ invoiceDateFilter }}
                  </h3>
                  
                  <div v-if="filteredInvoiceOrders.length === 0" class="text-center py-8 text-gray-400 bg-gray-50 rounded-xl border border-dashed border-gray-200">
                    No hay pedidos en esta sección
                  </div>

                  <div v-for="order in filteredInvoiceOrders" :key="order.id" 
                       @click="selectInvoiceOrder(order)"
                       :class="invoiceOrder?.id === order.id ? 'border-indigo-500 ring-1 ring-indigo-500 bg-indigo-50' : 'border-gray-200 hover:bg-gray-50'"
                       class="p-4 rounded-xl border cursor-pointer transition-all bg-white shadow-sm">
                    <div class="flex justify-between items-start mb-1">
                      <span class="font-bold text-gray-900">#{{ order.dailyOrderNumber }} <span class="text-gray-400 font-normal text-xs">• {{ order.uniqueId }}</span></span>
                      <span class="text-xs font-bold px-2 py-0.5 rounded-full uppercase" :class="getStatusBadgeClass(order.status)">
                        {{ getStatusLabel(order.status) }}
                      </span>
                    </div>
                    <div class="flex justify-between items-center text-sm mb-1">
                      <span class="text-gray-600">{{ formatDateTime(order.createdAt).split(',')[1] }}</span>
                      <span class="font-bold text-gray-900">${{ order.total }}</span>
                    </div>
                    <div v-if="order.invoiceData && (typeof order.invoiceData === 'string' ? JSON.parse(order.invoiceData).status === 'completed' : order.invoiceData.status === 'completed')" class="text-xs text-emerald-600 font-bold flex items-center gap-1">
                      <span>✓</span> Facturado
                    </div>
                  </div>
                </div>

                <!-- Detalle y Formulario -->
                <div class="lg:col-span-2">
                  <div v-if="invoiceOrder" class="animate-fade-in space-y-8 bg-white rounded-xl border border-gray-100 p-6 shadow-sm">
                    
                    <!-- Detalles del Pedido -->
                    <div class="bg-indigo-50 rounded-xl p-6 border border-indigo-100 flex justify-between items-center">
                      <div>
                        <div class="flex items-center gap-3 mb-1">
                          <h3 class="font-bold text-indigo-900 text-lg">Pedido #{{ invoiceOrder.dailyOrderNumber }} <span class="text-sm font-normal text-indigo-400">(ID: {{ invoiceOrder.uniqueId }})</span></h3>
                          <span v-if="invoiceOrder.invoiceData && (typeof invoiceOrder.invoiceData === 'string' ? JSON.parse(invoiceOrder.invoiceData).status === 'completed' : invoiceOrder.invoiceData.status === 'completed')" 
                                class="px-2 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-700 border border-emerald-200 uppercase">
                            Facturado
                          </span>
                          <span v-else-if="invoiceOrder.invoiceData && (typeof invoiceOrder.invoiceData === 'string' ? JSON.parse(invoiceOrder.invoiceData).status === 'requested' : invoiceOrder.invoiceData.status === 'requested')" 
                                class="px-2 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-700 border border-amber-200 uppercase">
                            Por Facturar
                          </span>
                        </div>
                        <p class="text-indigo-700 text-sm">{{ formatDateTime(invoiceOrder.createdAt) }} • {{ invoiceOrder.items.length }} artículos</p>
                      </div>
                      <div class="text-right">
                        <p class="text-sm text-indigo-600 font-bold uppercase">Total</p>
                        <p class="text-2xl font-bold text-indigo-900">${{ invoiceOrder.total }}</p>
                      </div>
                    </div>

                    <!-- VISTA DE SOLO LECTURA (FACTURADO) -->
                    <div v-if="invoiceFilter === 'invoiced'" class="space-y-6">
                      <div class="bg-emerald-50 p-6 rounded-xl border border-emerald-100">
                        <h3 class="font-bold text-emerald-800 mb-4 flex items-center gap-2">
                          <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
                          Factura Generada Exitosamente
                        </h3>
                        <div class="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm">
                          <div>
                            <p class="text-emerald-600 font-bold uppercase text-xs">Folio Fiscal</p>
                            <p class="text-emerald-900 font-medium">{{ invoiceForm.folio }}</p>
                          </div>
                          <div>
                            <p class="text-emerald-600 font-bold uppercase text-xs">Razón Social</p>
                            <p class="text-emerald-900 font-medium">{{ invoiceForm.razonSocial }}</p>
                          </div>
                          <div>
                            <p class="text-emerald-600 font-bold uppercase text-xs">RFC</p>
                            <p class="text-emerald-900 font-medium">{{ invoiceForm.rfc }}</p>
                          </div>
                          <div>
                            <p class="text-emerald-600 font-bold uppercase text-xs">Email</p>
                            <p class="text-emerald-900 font-medium">{{ invoiceForm.email }}</p>
                          </div>
                        </div>
                        
                        <div v-if="invoiceForm.file" class="mt-6 pt-4 border-t border-emerald-200">
                          <p class="text-emerald-600 font-bold uppercase text-xs mb-2">Documento Adjunto</p>
                          <a :href="invoiceForm.file" :download="invoiceForm.fileName || 'factura.pdf'" 
                             class="inline-flex items-center gap-2 px-4 py-2 bg-white text-emerald-700 rounded-lg border border-emerald-200 hover:bg-emerald-50 transition-colors font-bold shadow-sm">
                            <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"></path></svg>
                            Descargar {{ invoiceForm.fileName }}
                          </a>
                        </div>
                      </div>
                    </div>

                    <!-- FORMULARIO DE EDICIÓN (POR FACTURAR) -->
                    <div v-else>
                      <!-- Formulario de Facturación -->
                      <div class="mb-8">
                        <h3 class="text-lg font-bold text-gray-800 mb-4 border-b pb-2">Datos Fiscales</h3>
                        <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
                          <div>
                            <label class="block text-sm font-bold text-gray-700 mb-2">RFC</label>
                            <input v-model="invoiceForm.rfc" type="text" class="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none uppercase">
                          </div>
                          <div>
                            <label class="block text-sm font-bold text-gray-700 mb-2">Razón Social</label>
                            <input v-model="invoiceForm.razonSocial" type="text" class="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none uppercase">
                          </div>
                          <div class="md:col-span-2">
                            <label class="block text-sm font-bold text-gray-700 mb-2">Correo Electrónico</label>
                            <input v-model="invoiceForm.email" type="email" class="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none">
                          </div>
                          <div class="md:col-span-2">
                            <label class="block text-sm font-bold text-gray-700 mb-2">Dirección Fiscal</label>
                            <input v-model="invoiceForm.address" type="text" class="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none">
                          </div>
                          <div>
                            <label class="block text-sm font-bold text-gray-700 mb-2">Código Postal</label>
                            <input v-model="invoiceForm.cp" type="text" class="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none">
                          </div>
                          <div>
                            <label class="block text-sm font-bold text-gray-700 mb-2">Régimen Fiscal</label>
                            <input v-model="invoiceForm.regimen" type="text" class="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none">
                          </div>
                        </div>
                      </div>

                      <!-- Archivos de Facturación -->
                      <div>
                        <h3 class="text-lg font-bold text-gray-800 mb-4 border-b pb-2">Documentación Fiscal</h3>
                        <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
                          <div>
                            <label class="block text-sm font-bold text-gray-700 mb-2">Folio Fiscal (UUID)</label>
                            <input v-model="invoiceForm.folio" type="text" placeholder="Ej. A1B2C3D4-..." class="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none uppercase">
                          </div>
                          <div>
                            <label class="block text-sm font-bold text-gray-700 mb-2">Documento Oficial (PDF/XML)</label>
                            <div class="flex items-center gap-2">
                              <label class="flex-1 cursor-pointer">
                                <span class="block w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg text-gray-500 hover:bg-gray-100 transition-colors text-sm truncate">
                                  {{ invoiceForm.fileName || 'Seleccionar archivo...' }}
                                </span>
                                <input type="file" @change="handleFileUpload" class="hidden" accept=".pdf,.xml">
                              </label>
                              <a v-if="invoiceForm.file" :href="invoiceForm.file" :download="invoiceForm.fileName || 'factura.pdf'" 
                                 class="p-2 bg-indigo-100 text-indigo-600 rounded-lg hover:bg-indigo-200 transition-colors" title="Descargar">
                                <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"></path></svg>
                              </a>
                            </div>
                          </div>
                        </div>
                      </div>

                      <div class="flex justify-end pt-4 mt-6 border-t border-gray-100">
                        <button @click="saveInvoiceData" class="px-8 py-3 bg-emerald-500 text-white font-bold rounded-xl hover:bg-emerald-600 transition-colors shadow-lg hover:shadow-xl flex items-center gap-2">
                          <span>💾</span> Guardar y Finalizar Factura
                        </button>
                      </div>
                    </div>

                  </div>
                  
                  <div v-else class="h-full flex flex-col items-center justify-center text-gray-400 bg-gray-50 rounded-xl border border-dashed border-gray-200 min-h-[300px]">
                    <svg class="w-16 h-16 mb-4 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path></svg>
                    <p>Selecciona un pedido de la lista o búscalo por ID</p>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <!-- MODAL DE DETALLES DE PEDIDO -->
          <div v-if="selectedOrder" class="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
            <div class="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden animate-fade-in">
              <div class="p-6 border-b border-gray-100 flex justify-between items-center bg-gray-50">
                <div>
                  <h3 class="text-xl font-bold text-gray-900">Pedido #{{ selectedOrder.id }}</h3>
                  <p class="text-sm text-gray-500">{{ selectedOrder.table ? selectedOrder.table.name : 'Para Llevar' }}</p>
                </div>
                <button @click="selectedOrder = null" class="text-gray-400 hover:text-gray-600 transition-colors">
                  <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path></svg>
                </button>
              </div>
              
              <div class="p-6 max-h-[60vh] overflow-y-auto">
                <div v-if="selectedOrder.customerName" class="mb-4 p-3 bg-indigo-50 rounded-lg border border-indigo-100">
                  <p class="text-xs font-bold text-indigo-600 uppercase">Cliente</p>
                  <p class="font-medium text-gray-800">{{ selectedOrder.customerName }}</p>
                </div>

                <div v-if="selectedOrder.notes" class="mb-6 p-3 bg-yellow-50 rounded-lg border border-yellow-100">
                  <p class="text-xs font-bold text-yellow-600 uppercase">Notas</p>
                  <p class="text-sm text-gray-700 italic">"{{ selectedOrder.notes }}"</p>
                </div>

                <h4 class="font-bold text-sm text-gray-500 uppercase mb-3">Platillos</h4>
                <ul class="space-y-3">
                  <li v-for="item in selectedOrder.items" :key="item.id" class="flex justify-between items-center text-sm">
                    <div class="flex items-center gap-3">
                      <span class="font-bold text-indigo-600">{{ item.quantity }}x</span>
                      <span class="text-gray-700">{{ item.product.name }}</span>
                    </div>
                    <span class="font-medium text-gray-900">${{ item.price * item.quantity }}</span>
                  </li>
                </ul>

                <div class="mt-6 pt-4 border-t border-gray-100 flex justify-between items-center">
                  <span class="font-bold text-gray-900 text-lg">Total</span>
                  <span class="font-bold text-indigo-600 text-xl">${{ selectedOrder.total }}</span>
                </div>
              </div>

              <div class="p-6 bg-gray-50 border-t border-gray-100 grid grid-cols-2 gap-3">
                <button @click="handleOrderAction('cancel')" class="py-2.5 rounded-xl font-bold text-red-600 bg-red-50 hover:bg-red-100 transition-colors">
                  Cancelar Pedido
                </button>
                <button @click="handleOrderAction(selectedOrder.status === 'pending' ? 'ready' : 'pay')" 
                        class="py-2.5 rounded-xl font-bold text-white bg-indigo-600 hover:bg-indigo-700 shadow-lg shadow-indigo-200 transition-all">
                  {{ selectedOrder.status === 'pending' ? 'Listo' : 'Cobrar' }}
                </button>
              </div>
            </div>
          </div>

          <!-- VISTA: CAJA (CHECKOUT) -->
          <section v-if="store.currentView === 'checkout'" class="h-full flex gap-6 animate-fade-in">
            <!-- Lista de Pedidos -->
            <div class="w-1/3 bg-white rounded-2xl shadow-sm border border-gray-100 flex flex-col overflow-hidden">
              <div class="p-4 border-b border-gray-100 bg-gray-50">
                <div class="flex p-1 bg-gray-200 rounded-lg">
                  <button @click="checkoutFilter = 'to_pay'" 
                          :class="checkoutFilter === 'to_pay' ? 'bg-white text-indigo-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'"
                          class="flex-1 py-2 rounded-md text-sm font-bold transition-all">
                    Por Cobrar
                  </button>
                  <button @click="checkoutFilter = 'paid'" 
                          :class="checkoutFilter === 'paid' ? 'bg-white text-emerald-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'"
                          class="flex-1 py-2 rounded-md text-sm font-bold transition-all">
                    Cobrados
                  </button>
                </div>
              </div>
              <div class="flex-1 overflow-y-auto p-4 space-y-3">
                <div v-if="filteredCheckoutOrders.length === 0" class="text-center py-8 text-gray-400">
                  No hay pedidos en esta sección
                </div>
                <div v-for="order in filteredCheckoutOrders" :key="order.id"
                     @click="selectCheckoutOrder(order)"
                     :class="selectedCheckoutOrder?.id === order.id ? 'border-indigo-500 ring-1 ring-indigo-500 bg-indigo-50' : 'border-gray-200 hover:bg-gray-50'"
                     class="p-4 rounded-xl border cursor-pointer transition-all">
                  <div class="flex justify-between items-start mb-2">
                    <span class="font-bold text-gray-900">#{{ order.dailyOrderNumber }} <span class="text-gray-400 font-normal text-xs">• {{ order.uniqueId }}</span></span>
                    <span class="text-xs font-bold px-2 py-1 rounded-full uppercase"
                          :class="getStatusBadgeClass(order.status)">
                      {{ getStatusLabel(order.status) }}
                    </span>
                  </div>
                  <div class="flex justify-between items-center text-sm">
                    <span class="text-gray-600">{{ order.tables && order.tables.length > 0 ? `Mesa ${order.tables.map(t => t.name).join(', ')}` : 'Para Llevar' }}</span>
                    <span class="font-bold text-gray-900 text-lg">${{ order.total }}</span>
                  </div>
                  <div class="mt-2 text-xs text-gray-400 flex items-center gap-1">
                    <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
                    {{ formatDateTime(order.createdAt) }}
                  </div>
                </div>
              </div>
            </div>

            <!-- Panel de Cobro / Detalles -->
            <div class="flex-1 bg-white rounded-2xl shadow-sm border border-gray-100 flex flex-col overflow-hidden relative">
              <div v-if="!selectedCheckoutOrder" class="absolute inset-0 flex items-center justify-center text-gray-400 bg-gray-50/50 z-10">
                <div class="text-center">
                  <svg class="w-16 h-16 mx-auto mb-4 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z"></path></svg>
                  <p>Selecciona un pedido para ver detalles</p>
                </div>
              </div>

              <div v-else class="flex flex-col h-full">
                <div class="p-6 border-b border-gray-100 bg-gray-50 flex justify-between items-center">
                  <div>
                    <h2 class="text-2xl font-bold text-gray-900">
                      {{ selectedCheckoutOrder.status === 'served' ? 'Pedido Cobrado' : 'Cobrar Pedido' }} 
                      #{{ selectedCheckoutOrder.dailyOrderNumber }} <span class="text-lg font-normal text-gray-400">(ID: {{ selectedCheckoutOrder.uniqueId }})</span>
                    </h2>
                    <p class="text-sm text-gray-500">{{ selectedCheckoutOrder.tables && selectedCheckoutOrder.tables.length > 0 ? `Mesa ${selectedCheckoutOrder.tables.map(t => t.name).join(', ')}` : 'Para Llevar' }}</p>
                  </div>
                  <div class="text-right">
                    <p class="text-sm text-gray-500 uppercase font-bold">Total Pagado</p>
                    <p class="text-4xl font-bold text-indigo-600">${{ selectedCheckoutOrder.total }}</p>
                  </div>
                </div>

                <div class="flex-1 p-8 overflow-y-auto space-y-8">
                  <!-- Si ya está cobrado, mostrar resumen -->
                  <div v-if="selectedCheckoutOrder.status === 'served'" class="space-y-6">
                    <div class="bg-emerald-50 p-6 rounded-xl border border-emerald-100 text-center">
                      <p class="text-emerald-800 font-bold text-lg mb-2">✅ Este pedido ya ha sido cobrado</p>
                      <p class="text-emerald-600">Método de pago: <span class="font-bold uppercase">{{ selectedCheckoutOrder.paymentMethod }}</span></p>
                    </div>
                    
                    <div v-if="selectedCheckoutOrder.invoiceData" class="bg-indigo-50 p-6 rounded-xl border border-indigo-100">
                      <h3 class="font-bold text-indigo-800 mb-2">Datos de Facturación</h3>
                      <p class="text-indigo-600 text-sm">RFC: {{ typeof selectedCheckoutOrder.invoiceData === 'string' ? JSON.parse(selectedCheckoutOrder.invoiceData).rfc : selectedCheckoutOrder.invoiceData.rfc }}</p>
                      <p class="text-indigo-600 text-sm">Razón Social: {{ typeof selectedCheckoutOrder.invoiceData === 'string' ? JSON.parse(selectedCheckoutOrder.invoiceData).razonSocial : selectedCheckoutOrder.invoiceData.razonSocial }}</p>
                    </div>
                  </div>

                  <!-- Si NO está cobrado, mostrar formulario -->
                  <div v-else class="space-y-8">
                    <!-- Método de Pago -->
                    <div>
                      <label class="block text-sm font-bold text-gray-700 mb-3 uppercase tracking-wide">Método de Pago</label>
                      <div class="grid grid-cols-2 gap-4">
                        <button @click="paymentForm.method = 'cash'"
                                :class="paymentForm.method === 'cash' ? 'bg-indigo-600 text-white ring-2 ring-indigo-200 shadow-md' : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'"
                                class="py-4 rounded-xl font-bold text-lg transition-all flex items-center justify-center gap-2">
                          <span>💵</span> Efectivo
                        </button>
                        <button @click="paymentForm.method = 'card'"
                                :class="paymentForm.method === 'card' ? 'bg-indigo-600 text-white ring-2 ring-indigo-200 shadow-md' : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'"
                                class="py-4 rounded-xl font-bold text-lg transition-all flex items-center justify-center gap-2">
                          <span>💳</span> Tarjeta
                        </button>
                      </div>
                    </div>

                    <!-- Monto Recibido (Solo Efectivo) -->
                    <div v-if="paymentForm.method === 'cash'" class="grid grid-cols-2 gap-6 animate-fade-in">
                      <div>
                        <label class="block text-sm font-bold text-gray-700 mb-2 uppercase tracking-wide">Monto Recibido</label>
                        <div class="relative">
                          <span class="absolute left-4 top-3.5 text-gray-400 font-bold">$</span>
                          <input type="number" v-model="paymentForm.amountReceived" 
                                 class="w-full pl-8 pr-4 py-3 bg-white border border-gray-200 rounded-xl text-xl font-bold text-gray-800 focus:ring-2 focus:ring-indigo-500 outline-none transition-all">
                        </div>
                      </div>
                      <div>
                        <label class="block text-sm font-bold text-gray-700 mb-2 uppercase tracking-wide">Cambio</label>
                        <div class="w-full px-4 py-3 bg-gray-100 border border-transparent rounded-xl text-2xl font-bold text-gray-500">
                          ${{ Math.max(0, paymentForm.amountReceived - selectedCheckoutOrder.total).toFixed(2) }}
                        </div>
                      </div>
                    </div>

                    <!-- Facturación -->
                    <div class="bg-gray-50 rounded-xl p-6 border border-gray-100">
                      <div class="flex items-center justify-between mb-4">
                        <div class="flex items-center gap-2">
                          <input type="checkbox" v-model="paymentForm.requireInvoice" id="invoice" class="w-5 h-5 text-indigo-600 rounded focus:ring-indigo-500">
                          <label for="invoice" class="font-bold text-gray-700 cursor-pointer select-none">Requiere Factura</label>
                        </div>
                      </div>
                      
                      <div v-if="paymentForm.requireInvoice" class="grid grid-cols-1 md:grid-cols-2 gap-4 animate-fade-in">
                        <input v-model="paymentForm.rfc" type="text" placeholder="RFC" class="px-4 py-2 rounded-lg border border-gray-200 focus:ring-2 focus:ring-indigo-500 outline-none uppercase">
                        <input v-model="paymentForm.razonSocial" type="text" placeholder="Razón Social" class="px-4 py-2 rounded-lg border border-gray-200 focus:ring-2 focus:ring-indigo-500 outline-none uppercase">
                        <input v-model="paymentForm.email" type="email" placeholder="Correo Electrónico" class="px-4 py-2 rounded-lg border border-gray-200 focus:ring-2 focus:ring-indigo-500 outline-none col-span-2">
                        <input v-model="paymentForm.address" type="text" placeholder="Dirección Fiscal" class="px-4 py-2 rounded-lg border border-gray-200 focus:ring-2 focus:ring-indigo-500 outline-none col-span-2">
                        <input v-model="paymentForm.cp" type="text" placeholder="Código Postal" class="px-4 py-2 rounded-lg border border-gray-200 focus:ring-2 focus:ring-indigo-500 outline-none">
                        <input v-model="paymentForm.regimen" type="text" placeholder="Régimen Fiscal" class="px-4 py-2 rounded-lg border border-gray-200 focus:ring-2 focus:ring-indigo-500 outline-none">
                      </div>
                    </div>
                  </div>
                </div>

                <div class="p-6 border-t border-gray-100 bg-gray-50 flex justify-end gap-4">
                  <button v-if="selectedCheckoutOrder.status === 'served'" 
                          @click="generateTicketPDF(selectedCheckoutOrder, { amountPaid: selectedCheckoutOrder.amountPaid, change: selectedCheckoutOrder.change, paymentMethod: selectedCheckoutOrder.paymentMethod })"
                          class="px-8 py-4 rounded-xl font-bold text-white text-lg bg-indigo-600 hover:bg-indigo-700 shadow-lg hover:shadow-xl transition-all flex items-center gap-2">
                    <span>🖨️</span> Reimprimir Ticket
                  </button>
                  
                  <button v-else @click="processPayment" 
                          :disabled="paymentForm.method === 'cash' && paymentForm.amountReceived < selectedCheckoutOrder.total"
                          :class="(paymentForm.method === 'cash' && paymentForm.amountReceived < selectedCheckoutOrder.total) ? 'opacity-50 cursor-not-allowed bg-gray-400' : 'bg-emerald-500 hover:bg-emerald-600 shadow-lg hover:shadow-xl'"
                          class="px-8 py-4 rounded-xl font-bold text-white text-lg transition-all flex items-center gap-2">
                    <span>✅</span> Cobrar e Imprimir Ticket
                  </button>
                </div>
              </div>
            </div>
          </section>

          <!-- MODAL DE PRODUCTO (CREAR/EDITAR) -->
          <div v-if="showProductModal" class="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
            <div class="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden animate-fade-in">
              <div class="p-6 border-b border-gray-100 flex justify-between items-center bg-gray-50">
                <h3 class="text-xl font-bold text-gray-900">{{ editingProduct ? 'Editar Producto' : 'Nuevo Producto' }}</h3>
                <button @click="showProductModal = false" class="text-gray-400 hover:text-gray-600 transition-colors">
                  <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path></svg>
                </button>
              </div>
              
              <div class="p-6 space-y-4">
                <div>
                  <label class="block text-xs font-bold text-gray-500 uppercase mb-1">Nombre</label>
                  <input v-model="productForm.name" type="text" class="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none">
                </div>
                <div class="grid grid-cols-2 gap-4">
                  <div>
                    <label class="block text-xs font-bold text-gray-500 uppercase mb-1">Precio</label>
                    <input v-model="productForm.price" type="number" class="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none">
                  </div>
                  <div>
                    <label class="block text-xs font-bold text-gray-500 uppercase mb-1">Categoría</label>
                    <select v-model="productForm.categoryId" class="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none">
                      <option value="5">Tacos</option>
                      <option value="6">Hamburguesas</option>
                      <option value="7">Antojitos</option>
                      <option value="8">Bebidas</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label class="block text-xs font-bold text-gray-500 uppercase mb-1">URL Imagen</label>
                  <input v-model="productForm.image" type="text" placeholder="https://..." class="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none">
                </div>
              </div>

              <div class="p-6 bg-gray-50 border-t border-gray-100 flex justify-end gap-3">
                <button @click="showProductModal = false" class="px-4 py-2 rounded-lg font-bold text-gray-500 hover:bg-gray-200 transition-colors">Cancelar</button>
                <button @click="saveProduct" class="px-6 py-2 rounded-lg font-bold text-white bg-indigo-600 hover:bg-indigo-700 shadow-lg transition-all">Guardar</button>
              </div>
            </div>
          </div>

          <!-- MODAL DE MESA (CREAR/EDITAR) -->
          <div v-if="showTableModal" class="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
            <div class="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden animate-fade-in">
              <div class="p-6 border-b border-gray-100 flex justify-between items-center bg-gray-50">
                <h3 class="text-xl font-bold text-gray-900">{{ editingTable ? 'Editar Mesa' : 'Nueva Mesa' }}</h3>
                <button @click="showTableModal = false" class="text-gray-400 hover:text-gray-600 transition-colors">
                  <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path></svg>
                </button>
              </div>
              
              <div class="p-6 space-y-4">
                <div>
                  <label class="block text-xs font-bold text-gray-500 uppercase mb-1">Nombre de Mesa</label>
                  <input v-model="tableForm.name" type="text" placeholder="Ej: Mesa 1" class="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none">
                </div>
                <div>
                  <label class="block text-xs font-bold text-gray-500 uppercase mb-1">Número de Asientos</label>
                  <input v-model="tableForm.seats" type="number" class="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none">
                </div>
              </div>

              <div class="p-6 bg-gray-50 border-t border-gray-100 flex justify-end gap-3">
                <button @click="showTableModal = false" class="px-4 py-2 rounded-lg font-bold text-gray-500 hover:bg-gray-200 transition-colors">Cancelar</button>
                <button @click="saveTable" class="px-6 py-2 rounded-lg font-bold text-white bg-indigo-600 hover:bg-indigo-700 shadow-lg transition-all">Guardar</button>
              </div>


        </div>
          </div>

          <!-- MODAL DE USUARIO (CREAR/EDITAR) -->
          <div v-if="showUserModal" class="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
            <div class="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden animate-fade-in">
              <div class="p-6 border-b border-gray-100 flex justify-between items-center bg-gray-50">
                <h3 class="text-xl font-bold text-gray-900">{{ editingUser ? 'Editar Usuario' : 'Nuevo Usuario' }}</h3>
                <button @click="showUserModal = false" class="text-gray-400 hover:text-gray-600 transition-colors">
                  <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path></svg>
                </button>
              </div>
              
              <div class="p-6 space-y-4">
                <div>
                  <label class="block text-xs font-bold text-gray-500 uppercase mb-1">Nombre</label>
                  <input v-model="userForm.name" type="text" class="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none">
                </div>
                <div>
                  <label class="block text-xs font-bold text-gray-500 uppercase mb-1">Email</label>
                  <input v-model="userForm.email" type="email" class="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none">
                </div>
                <div>
                  <label class="block text-xs font-bold text-gray-500 uppercase mb-1">Contraseña {{ editingUser ? '(Dejar en blanco para mantener)' : '' }}</label>
                  <input v-model="userForm.password" type="password" class="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none">
                </div>
                <div>
                  <label class="block text-xs font-bold text-gray-500 uppercase mb-1">Rol</label>
                  <select v-model="userForm.role" class="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none">
                    <option value="staff">Mesero (Staff)</option>
                    <option value="admin">Administrador</option>
                  </select>
                </div>
              </div>

              <div class="p-6 bg-gray-50 border-t border-gray-100 flex justify-end gap-3">
                <button @click="showUserModal = false" class="px-4 py-2 rounded-lg font-bold text-gray-500 hover:bg-gray-200 transition-colors">Cancelar</button>
                <button @click="saveUser" class="px-6 py-2 rounded-lg font-bold text-white bg-indigo-600 hover:bg-indigo-700 shadow-lg transition-all">Guardar</button>
              </div>
            </div>
          </div>

        </div>

        <!-- COLUMNA DERECHA (CARRITO) -->
        <aside v-if="store.currentView === 'menu'" class="w-96 bg-white border-l border-gray-200 flex flex-col shadow-lg z-10">
          <div class="p-6 border-b border-gray-100 bg-gray-50/50">
            <div class="flex justify-between items-start mb-1">
              <div>
                <h3 class="font-bold text-lg text-gray-900">{{ store.selectedTable ? store.selectedTable.name : 'Para Llevar' }}</h3>
                <p v-if="store.selectedTable" class="text-xs text-indigo-600 font-medium uppercase tracking-wide">
                  {{ store.selectedTables?.length > 1 ? 'Mesas Fusionadas' : 'Mesa' }} • {{ store.dinersCount }} Comensales
                </p>
                <p v-else class="text-xs text-indigo-600 font-medium uppercase tracking-wide">Nueva Orden</p>
              </div>
              <div class="text-right">
                <span class="block text-2xl font-bold text-gray-900">{{ store.cart.length }}</span>
                <span class="text-xs text-gray-500 uppercase font-medium">Items</span>
              </div>
            </div>
          </div>

          <div class="flex-1 overflow-y-auto p-6 space-y-4">
            <div v-if="store.cart.length === 0" class="h-full flex flex-col items-center justify-center text-gray-400 space-y-4 opacity-60">
              <svg class="w-16 h-16" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z"></path></svg>
              <p class="text-sm font-medium">Tu carrito está vacío</p>
            </div>

            <ul v-else class="space-y-3">
              <li v-for="(item, index) in store.cart" :key="index" class="flex flex-col gap-2 py-3 border-b border-gray-50 last:border-0">
                <div class="flex justify-between items-start">
                  <span class="text-sm font-medium text-gray-700 leading-tight">{{ item.name }}</span>
                  <span class="text-sm font-bold text-gray-900">${{ item.price * item.quantity }}</span>
                </div>
                
                <div class="flex items-center justify-between">
                  <div class="flex items-center gap-3 bg-gray-100 rounded-lg p-1">
                    <button @click="store.decrementItem(item.id)" class="w-6 h-6 rounded bg-white text-gray-600 shadow-sm flex items-center justify-center hover:bg-gray-200 transition-colors font-bold">-</button>
                    <span class="text-xs font-bold text-gray-700 w-4 text-center">{{ item.quantity }}</span>
                    <button @click="store.incrementItem(item.id)" class="w-6 h-6 rounded bg-white text-indigo-600 shadow-sm flex items-center justify-center hover:bg-indigo-50 transition-colors font-bold">+</button>
                  </div>

                  <button @click="store.removeItem(item.id)" class="text-gray-400 hover:text-red-500 transition-colors p-1">
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>
                  </button>
                </div>
              </li>
            </ul>

            <div v-if="store.cart.length > 0" class="mt-6 space-y-4">
               <div class="space-y-1">
                 <label class="text-xs font-bold text-gray-500 uppercase">Cliente</label>
                 <input v-model="store.customerName" type="text" placeholder="Nombre del cliente" 
                        class="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 focus:bg-white transition-all outline-none" />
               </div>
               <div class="space-y-1">
                 <label class="text-xs font-bold text-gray-500 uppercase">Notas</label>
                 <textarea v-model="store.orderNotes" placeholder="Sin cebolla, extra salsa..." rows="2"
                           class="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 focus:bg-white transition-all outline-none resize-none"></textarea>
               </div>
             </div>
          </div>

          <div class="p-6 border-t border-gray-100 bg-gray-50">
            <div class="space-y-3 mb-6">
              <div class="flex justify-between text-sm text-gray-600">
                <span>Subtotal</span>
                <span>${{ store.cartTotal }}</span>
              </div>
              <div class="flex justify-between text-xl font-bold text-gray-900">
                <span>Total</span>
                <span>${{ store.cartTotal }}</span>
              </div>
            </div>

            <div class="mb-6">
              <label class="block text-xs font-bold text-gray-500 uppercase mb-2">Método de pago</label>
              <div class="grid grid-cols-2 gap-2">
                <button @click="store.paymentMethod = 'cash'" 
                        :class="store.paymentMethod === 'cash' ? 'bg-indigo-600 text-white shadow-md ring-2 ring-indigo-200' : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'"
                        class="py-2 rounded-lg text-sm font-medium transition-all">
                  Efectivo
                </button>
                <button @click="store.paymentMethod = 'card'" 
                        :class="store.paymentMethod === 'card' ? 'bg-indigo-600 text-white shadow-md ring-2 ring-indigo-200' : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'"
                        class="py-2 rounded-lg text-sm font-medium transition-all">
                  Tarjeta
                </button>
              </div>
            </div>

            <div class="grid grid-cols-2 gap-3">
              <button class="py-3 rounded-xl text-sm font-bold text-gray-500 hover:bg-gray-200 hover:text-gray-700 transition-colors" @click="store.cart = []">
                Cancelar
              </button>
              <button class="py-3 rounded-xl text-sm font-bold bg-indigo-600 text-white shadow-lg shadow-indigo-200 hover:bg-indigo-700 hover:shadow-xl hover:-translate-y-0.5 transition-all" @click="store.sendOrder">
                ENVIAR PEDIDO
              </button>
            </div>
          </div>
        </aside>
      </div>
    </main>
  </div>

  
  <!-- MODAL DE CONFIGURACIÓN DE MESA (COMENSALES / FUSIÓN) -->
  <div v-if="showTableSetupModal" class="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
    <div class="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden animate-fade-in">
      <div class="p-6 border-b border-gray-100 flex justify-between items-center bg-gray-50">
        <h3 class="text-xl font-bold text-gray-900">Configurar {{ setupTable.name }}</h3>
        <button @click="showTableSetupModal = false" class="text-gray-400 hover:text-gray-600 transition-colors">
          <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path></svg>
        </button>
      </div>
      
      <div class="p-6 space-y-6">
        <!-- Comensales -->
        <div>
          <label class="block text-sm font-bold text-gray-700 mb-2">Número de Comensales</label>
          <div class="flex items-center gap-4">
            <button @click="dinersCount > 1 ? dinersCount-- : null" class="w-10 h-10 rounded-full bg-gray-100 text-gray-600 font-bold text-xl hover:bg-gray-200">-</button>
            <span class="text-2xl font-bold text-gray-900 w-12 text-center">{{ dinersCount }}</span>
            <button @click="dinersCount++" class="w-10 h-10 rounded-full bg-indigo-100 text-indigo-600 font-bold text-xl hover:bg-indigo-200">+</button>
          </div>
        </div>

        <!-- Fusión de Mesas -->
        <div v-if="dinersCount > setupTable.seats" class="animate-fade-in">
          <div class="bg-amber-50 border border-amber-200 rounded-lg p-3 mb-3 flex items-start gap-2">
            <svg class="w-5 h-5 text-amber-500 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"></path></svg>
            <div>
              <p class="text-sm font-bold text-amber-800">Capacidad excedida</p>
              <p class="text-xs text-amber-700">Selecciona mesas adicionales para fusionar.</p>
            </div>
          </div>

          <label class="block text-sm font-bold text-gray-700 mb-2">Fusionar con:</label>
          <div class="grid grid-cols-3 gap-2">
            <button v-for="table in store.tables.filter(t => t.id !== setupTable.id && t.status === 'libre')" 
                    :key="table.id"
                    @click="toggleMergeTable(table)"
                    :class="tablesToMerge.find(t => t.id === table.id) ? 'bg-indigo-600 text-white ring-2 ring-indigo-300' : 'bg-gray-50 text-gray-600 hover:bg-gray-100'"
                    class="py-2 px-1 rounded-lg text-xs font-bold transition-all border border-gray-200">
              {{ table.name }} ({{ table.seats }})
            </button>
          </div>
          <p v-if="store.tables.filter(t => t.id !== setupTable.id && t.status === 'libre').length === 0" class="text-xs text-gray-400 italic">
            No hay otras mesas libres disponibles.
          </p>
        </div>
      </div>

      <div class="p-6 bg-gray-50 border-t border-gray-100 flex justify-end gap-3">
        <button @click="showTableSetupModal = false" class="px-4 py-2 rounded-lg font-bold text-gray-500 hover:bg-gray-200 transition-colors">Cancelar</button>
        <button @click="confirmTableSetup" class="px-6 py-2 rounded-lg font-bold text-white bg-indigo-600 hover:bg-indigo-700 shadow-lg transition-all">
          Levantar Pedido
        </button>
      </div>
    </div>
  </div>
</template>
