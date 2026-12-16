let products = [];
let transactions = [];
let currentUser = null;
let isStaff = false;
let realtimeChannel = null;

const categoryNames = {
  snacks: 'Перекуси',
  drinks: 'Напої',
  meals: 'Готові страви'
};

const categoryStyle = {
  snacks: { emoji: '🥐', color: '#e9ddc5' },
  drinks: { emoji: '🍵', color: '#dce5d1' },
  meals: { emoji: '🥗', color: '#d5e2cf' }
};

function showAdminToast(message) {
  const toast = document.querySelector('#adminToast');
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(showAdminToast.timer);
  showAdminToast.timer = setTimeout(() => toast.classList.remove('show'), 2800);
}

function setStatusBadge(text) {
  const el = document.querySelector('.demo-status');
  if (el) el.innerHTML = `<i></i> ${text}`;
}

function openTab(tabName) {
  document.querySelectorAll('.side-link').forEach(button => {
    button.classList.toggle('active', button.dataset.tab === tabName);
  });

  document.querySelectorAll('.tab-panel').forEach(panel => {
    panel.classList.toggle('active', panel.id === `${tabName}Panel`);
  });

  const labels = {
    finance: 'Фінанси',
    transactions: 'Транзакції',
    restock: 'Поповнення',
    catalog: 'Каталог'
  };

  document.querySelector('#breadcrumbCurrent').textContent = labels[tabName] || 'Фінанси';
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ==========================================
// 1. LOAD REAL DATA FROM SUPABASE
// ==========================================
async function checkStaffRole() {
  if (!window.sb || !currentUser) {
    isStaff = false;
    setStatusBadge('Увійди на вітрині');
    return;
  }

  const { data } = await window.sb
    .from('profiles')
    .select('role')
    .eq('id', currentUser.id)
    .maybeSingle();

  isStaff = data?.role === 'admin' || data?.role === 'staff';
  setStatusBadge(isStaff ? 'Supabase · Наживо (Admin)' : 'Supabase · Тільки перегляд');
}

async function loadProductsFromDatabase() {
  if (!window.sb) return;
  const { data, error } = await window.sb
    .from('products')
    .select('*')
    .order('id', { ascending: true });

  if (error) {
    showAdminToast(`Помилка завантаження каталогу: ${error.message}`);
    return;
  }

  products = (data || []).map(row => ({
    id: row.id,
    name: row.name,
    brand: row.brand || 'Наша крамниця',
    price: Number(row.price_minor || 0) / 100,
    detail: row.detail || '',
    category: row.category || 'snacks',
    emoji: row.emoji || '🍴',
    color: row.color || '#e4e5d7',
    badge: row.badge || 'Новинка',
    stock: Number(row.stock || 0),
    active: row.active
  }));

  localStorage.setItem('krykhtaProducts', JSON.stringify(products));
  renderCatalog();
  renderRestock();
}

async function loadTransactionsFromDatabase() {
  if (!window.sb || !currentUser) {
    transactions = [];
    renderFinance();
    renderTransactions();
    return;
  }

  const { data, error } = await window.sb
    .from('orders')
    .select('id, order_code, locker_id, items_summary, amount_minor, status, payment_status, paid_at, created_at')
    .order('created_at', { ascending: false })
    .limit(200);

  if (error) {
    showAdminToast(`Помилка завантаження замовлень: ${error.message}`);
    return;
  }

  transactions = (data || []).map(row => ({
    id: row.order_code || row.id.slice(0, 8),
    orderId: row.id,
    description: row.items_summary
      ? `${row.items_summary} · Комірка #${row.locker_id ?? '—'}`
      : `Замовлення · Комірка #${row.locker_id ?? '—'}`,
    date: row.paid_at || row.created_at,
    type: 'sale',
    amount: Number(row.amount_minor || 0) / 100,
    status: row.payment_status || 'paid',
    orderStatus: row.status
  }));

  renderFinance();
  renderTransactions();
}

// ==========================================
// 2. RENDER FINANCE + 7-DAY LIVE CHART
// ==========================================
function renderFinance() {
  const now = new Date();
  const sevenDaysAgo = new Date(now);
  sevenDaysAgo.setHours(0, 0, 0, 0);
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);

  const paidWeek = transactions.filter(item => {
    const d = new Date(item.date);
    return item.status === 'paid' && !Number.isNaN(d.getTime()) && d >= sevenDaysAgo;
  });

  const revenue = paidWeek.reduce((sum, item) => sum + item.amount, 0);
  const count = paidWeek.length;
  const average = count ? Math.round(revenue / count) : 0;

  document.querySelector('#financeRevenue').textContent = `₴ ${Math.round(revenue).toLocaleString('uk-UA')}`;
  document.querySelector('#financeTransactions').textContent = String(count);
  document.querySelector('#financeAverage').textContent = `₴ ${average.toLocaleString('uk-UA')}`;

  renderFinanceChart(paidWeek, sevenDaysAgo);

  const recentPaid = transactions.filter(item => item.status === 'paid').slice(0, 5);
  const recentContainer = document.querySelector('#recentPayments');
  if (!recentPaid.length) {
    recentContainer.innerHTML = `<p class="empty-table">${currentUser ? 'Оплачених замовлень поки немає.' : 'Увійди в акаунт на вітрині, щоб бачити оплати.'}</p>`;
    return;
  }

  recentContainer.innerHTML = recentPaid.map(item => {
    const parsedDate = new Date(item.date);
    const displayDate = Number.isNaN(parsedDate.getTime())
      ? ''
      : parsedDate.toLocaleString('uk-UA', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
    return `
      <div class="recent-item" style="display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 0;border-bottom:1px solid #efeee8;">
        <div>
          <b>${item.id}</b>
          <div style="font-size:12px;color:#7a7b72;margin-top:2px;">${item.description}</div>
        </div>
        <div style="text-align:right;white-space:nowrap;">
          <b style="color:#4f6d46;">+ ₴ ${Math.round(item.amount).toLocaleString('uk-UA')}</b>
          <div style="font-size:11px;color:#8e8f86;margin-top:2px;">${displayDate}</div>
        </div>
      </div>
    `;
  }).join('');
}

function renderFinanceChart(paidWeek, startDate) {
  const chartHeading = document.querySelector('.finance-chart-panel .panel-heading h2');
  const chartSub = document.querySelector('.finance-chart-panel .panel-heading p');
  if (chartHeading) chartHeading.textContent = 'Динаміка виторгу';
  if (chartSub) chartSub.textContent = 'Живі дані з Supabase за останні 7 днів';

  const dayNames = ['Нд', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
  const buckets = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(startDate);
    d.setDate(startDate.getDate() + i);
    buckets.push({
      key: d.toISOString().slice(0, 10),
      label: dayNames[d.getDay()],
      total: 0
    });
  }

  paidWeek.forEach(item => {
    const key = new Date(item.date).toISOString().slice(0, 10);
    const bucket = buckets.find(b => b.key === key);
    if (bucket) bucket.total += item.amount;
  });

  const maxVal = Math.max(...buckets.map(b => b.total), 100);
  const niceMax = Math.ceil(maxVal / 100) * 100;

  const yEl = document.querySelector('.finance-chart .chart-y');
  if (yEl) {
    yEl.innerHTML = [1, 2 / 3, 1 / 3, 0]
      .map(ratio => `<span>₴ ${Math.round(niceMax * ratio).toLocaleString('uk-UA')}</span>`)
      .join('');
  }

  const xEl = document.querySelector('.finance-chart .chart-x');
  if (xEl) {
    xEl.innerHTML = buckets.map(b => `<span>${b.label}</span>`).join('');
  }

  const points = buckets.map((b, i) => {
    const x = Math.round((i / 6) * 700);
    const y = Math.round(195 - (b.total / niceMax) * 175);
    return `${x},${y}`;
  });

  const linePath = `M${points.join(' L')}`;
  const areaPath = `${linePath} L700,210 L0,210 Z`;

  const svg = document.querySelector('.finance-chart svg');
  if (svg) {
    const fillPath = svg.querySelector('path[fill]');
    const strokePath = svg.querySelector('.finance-line');
    if (fillPath) fillPath.setAttribute('d', areaPath);
    if (strokePath) strokePath.setAttribute('d', linePath);
  }
}

// ==========================================
// 3. RENDER TRANSACTIONS, CATALOG & RESTOCK
// ==========================================
function renderTransactions() {
  const search = document.querySelector('#transactionSearch').value.toLowerCase();
  const type = document.querySelector('#transactionFilter').value;

  const filtered = transactions.filter(item => {
    const matchesSearch = `${item.id} ${item.description}`.toLowerCase().includes(search);
    return matchesSearch && (type === 'all' || item.type === type);
  });

  const statusNames = {
    paid: 'Оплачено',
    pending: 'Очікує оплати',
    unpaid: 'Не оплачено',
    failed: 'Помилка оплати',
    refunded: 'Повернено'
  };

  document.querySelector('#transactionRows').innerHTML = filtered.map(item => {
    const parsedDate = new Date(item.date);
    const displayDate = Number.isNaN(parsedDate.getTime())
      ? item.date
      : parsedDate.toLocaleString('uk-UA');
    return `
      <tr>
        <td><b>${item.id}</b></td>
        <td>${item.description}</td>
        <td>${displayDate}</td>
        <td><span class="type-pill ${item.type}">${item.type === 'sale' ? 'Продаж' : 'Витрата'}</span></td>
        <td class="${item.amount < 0 ? 'negative-amount' : 'positive-amount'}">
          ${item.amount >= 0 ? '+' : '−'} ₴ ${Math.abs(Math.round(item.amount)).toLocaleString('uk-UA')}
        </td>
        <td><span class="status-tag">${statusNames[item.status] || item.status}</span></td>
      </tr>
    `;
  }).join('') || '<tr><td colspan="6" class="empty-table">Замовлень поки немає.</td></tr>';
}

function renderCatalog() {
  const search = document.querySelector('#catalogSearch').value.toLowerCase();
  const category = document.querySelector('#catalogFilter').value;

  const filtered = products.filter(item => {
    const matchesSearch = `${item.name} ${item.brand || ''}`.toLowerCase().includes(search);
    return matchesSearch && (category === 'all' || item.category === category);
  });

  document.querySelector('#catalogRows').innerHTML = filtered.map(item => `
    <tr>
      <td>
        <span class="catalog-product">
          <i style="background:${item.color}">${item.emoji || '🍴'}</i>
          <span><b>${item.name}</b><small>${item.brand || 'Наша крамниця'}</small></span>
        </span>
      </td>
      <td>${categoryNames[item.category] || 'Інше'}</td>
      <td><b>₴ ${Number(item.price).toFixed(0)}</b></td>
      <td>${Number(item.stock || 0)} шт.</td>
      <td>
        <span class="status-tag ${Number(item.stock || 0) < 5 ? 'low' : ''}">
          ${Number(item.stock || 0) === 0 ? 'Немає' : Number(item.stock || 0) < 5 ? 'Мало' : 'Активний'}
        </span>
      </td>
    </tr>
  `).join('') || '<tr><td colspan="5" class="empty-table">Товарів не знайдено.</td></tr>';
}

function renderRestock() {
  const lowStockProducts = products.filter(item => Number(item.stock || 0) <= 5);
  const emptyCount = products.filter(item => Number(item.stock || 0) === 0).length;

  document.querySelector('#lowStockCount').textContent = lowStockProducts.length;
  document.querySelector('.side-link[data-tab="restock"] .nav-count').textContent = lowStockProducts.length;
  document.querySelector('#lowStockSummary').textContent = `${lowStockProducts.length} товарів`;
  document.querySelector('#emptyStockSummary').textContent = `${emptyCount} товарів`;

  document.querySelector('#restockGrid').innerHTML = lowStockProducts.map(item => {
    const stock = Number(item.stock || 0);
    const percentage = Math.min(100, Math.round((stock / 10) * 100));

    return `
      <article class="restock-card">
        <div class="restock-card-top">
          <span>Товар №${item.id}</span>
          <span class="status-tag low">${stock === 0 ? 'Немає' : 'Поповнити'}</span>
        </div>
        <div class="restock-product">
          <i style="background:${item.color}">${item.emoji || '🍴'}</i>
          <div><b>${item.name}</b><span>${stock} шт. залишилось</span></div>
        </div>
        <div class="stock-progress">
          <span class="low" style="width:${percentage}%"></span>
        </div>
        <button class="restock-action" data-restock-id="${item.id}" type="button">Додати 10 шт. <span>＋</span></button>
      </article>
    `;
  }).join('') || '<p class="empty-table">Усі товари мають достатній запас.</p>';

  document.querySelectorAll('[data-restock-id]').forEach(button => {
    button.addEventListener('click', async () => {
      if (!isStaff) {
        showAdminToast('Потрібна роль admin/staff у Supabase (таблиця profiles)');
        return;
      }

      const id = Number(button.dataset.restockId);
      const target = products.find(p => p.id === id);
      if (!target) return;

      button.disabled = true;
      const nextStock = Number(target.stock || 0) + 10;

      const { error } = await window.sb
        .from('products')
        .update({ stock: nextStock })
        .eq('id', id);

      if (error) {
        showAdminToast(`Помилка оновлення: ${error.message}`);
        button.disabled = false;
        return;
      }

      showAdminToast(`Залишок «${target.name}» оновлено до ${nextStock} шт.`);
      await loadProductsFromDatabase();
    });
  });
}

// ==========================================
// 4. REALTIME TWO-WAY SYNC & FORM HANDLERS
// ==========================================
function subscribeRealtime() {
  if (!window.sb || realtimeChannel) return;

  realtimeChannel = window.sb
    .channel('admin-live-sync')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => {
      loadTransactionsFromDatabase();
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'products' }, () => {
      loadProductsFromDatabase();
    })
    .subscribe();
}

document.querySelectorAll('.side-link').forEach(button => {
  button.addEventListener('click', () => openTab(button.dataset.tab));
});

document.querySelectorAll('[data-open-tab]').forEach(button => {
  button.addEventListener('click', () => openTab(button.dataset.openTab));
});

document.querySelector('#transactionSearch')?.addEventListener('input', renderTransactions);
document.querySelector('#transactionFilter')?.addEventListener('change', renderTransactions);
document.querySelector('#catalogSearch')?.addEventListener('input', renderCatalog);
document.querySelector('#catalogFilter')?.addEventListener('change', renderCatalog);

const adminModal = document.querySelector('#adminModal');
document.querySelector('#openProductModal')?.addEventListener('click', () => adminModal.classList.add('open'));
document.querySelector('#closeProductModal')?.addEventListener('click', () => adminModal.classList.remove('open'));
adminModal?.addEventListener('click', e => {
  if (e.target === adminModal) adminModal.classList.remove('open');
});

document.querySelector('#adminProductForm')?.addEventListener('submit', async e => {
  e.preventDefault();
  if (!window.sb) return;
  if (!isStaff) {
    showAdminToast('Увійди під admin-акаунтом, щоб додавати товари');
    return;
  }

  const form = e.currentTarget;
  const submitBtn = form.querySelector('button[type="submit"]');
  const fd = new FormData(form);
  const name = String(fd.get('name')).trim();
  const price = Number(fd.get('price'));
  const stock = Number(fd.get('stock'));
  const category = String(fd.get('category'));
  const style = categoryStyle[category] || { emoji: '🍴', color: '#e4e5d7' };

  submitBtn.disabled = true;
  const { error } = await window.sb.from('products').insert({
    name,
    brand: 'Наша крамниця',
    price_minor: Math.round(price * 100),
    detail: `У наявності · ${stock} шт.`,
    category,
    emoji: style.emoji,
    color: style.color,
    badge: 'Новинка',
    stock,
    active: true
  });
  submitBtn.disabled = false;

  if (error) {
    showAdminToast(`Не вдалося зберегти: ${error.message}`);
    return;
  }

  adminModal.classList.remove('open');
  form.reset();
  showAdminToast(`Товар «${name}» збережено в Supabase`);
  await loadProductsFromDatabase();
});

// ==========================================
// 5. BOOTSTRAP
// ==========================================
async function initAdmin() {
  if (!window.sb) {
    showAdminToast('Supabase не підключено');
    return;
  }

  const { data: { session } } = await window.sb.auth.getSession();
  currentUser = session?.user ?? null;

  await checkStaffRole();
  await Promise.all([loadProductsFromDatabase(), loadTransactionsFromDatabase()]);
  subscribeRealtime();

  window.sb.auth.onAuthStateChange(async (_event, nextSession) => {
    currentUser = nextSession?.user ?? null;
    await checkStaffRole();
    await Promise.all([loadProductsFromDatabase(), loadTransactionsFromDatabase()]);
  });
}

initAdmin();