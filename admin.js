const seedProducts = [
  { id: 1, name: 'Гранола «Ранок»', brand: 'Добра каша', price: 89, detail: 'З журавлиною · 250 г', category: 'snacks', emoji: '🥣', color: '#e9ddc5', badge: 'Хіт продажу', stock: 18 },
  { id: 2, name: 'Матча-лимонад', brand: 'Крапка', price: 75, detail: 'Освіжає і бадьорить · 330 мл', category: 'drinks', emoji: '🍵', color: '#dce5d1', badge: 'Новинка', stock: 11 },
  { id: 3, name: 'Круасан мигдалевий', brand: 'Пекарня 14', price: 68, detail: 'Свіжий сьогодні · 95 г', category: 'snacks', emoji: '🥐', color: '#f1d5bb', badge: 'Щойно спечений', stock: 3 },
  { id: 4, name: 'Боул із фалафелем', brand: 'Зелена миска', price: 149, detail: 'Обід без компромісів · 320 г', category: 'meals', emoji: '🥗', color: '#d5e2cf', badge: 'Веганське', stock: 5 },
  { id: 5, name: 'Комбуча малина', brand: 'Бульбашка', price: 82, detail: 'Ферментований чай · 330 мл', category: 'drinks', emoji: '🧃', color: '#ead3d2', badge: 'Локальний бренд', stock: 4 },
  { id: 6, name: 'Печиво з тахіні', brand: 'Трохи тіста', price: 54, detail: 'Без зайвого цукру · 2 шт.', category: 'snacks', emoji: '🍪', color: '#e9dfc7', badge: 'Улюблене', stock: 22 },
  { id: 7, name: 'Паста песто', brand: 'Обід вдома', price: 135, detail: 'Готовий обід · 280 г', category: 'meals', emoji: '🍝', color: '#d7dfcd', badge: 'Готовий обід', stock: 13 },
  { id: 8, name: 'Какао з вівсяним', brand: 'Теплий день', price: 69, detail: 'Вівсяне молоко · 250 мл', category: 'drinks', emoji: '☕', color: '#e9d4bf', badge: 'Зігріває', stock: 9 }
];

const savedProducts = JSON.parse(localStorage.getItem('krykhtaProducts') || 'null');
let products = savedProducts || seedProducts;

let transactions = [];

const categoryNames = {
  snacks: 'Перекуси',
  drinks: 'Напої',
  meals: 'Готові страви'
};

function showAdminToast(message) {
  const toast = document.querySelector('#adminToast');
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(showAdminToast.timer);
  showAdminToast.timer = setTimeout(() => toast.classList.remove('show'), 2400);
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

  document.querySelector('#breadcrumbCurrent').textContent = labels[tabName];
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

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
    processing: 'Обробляється',
    failed: 'Не оплачено',
    expired: 'Час оплати минув',
    refunded: 'Повернено',
    payment_error: 'Не вдалося створити оплату'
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
        ${item.amount > 0 ? '+' : '−'} ₴ ${Math.abs(item.amount).toLocaleString('uk-UA')}
      </td>
      <td><span class="status-tag">${statusNames[item.status] || item.status}</span></td>
    </tr>
  `;
  }).join('') || '<tr><td colspan="6" class="empty-table">Замовлень поки немає.</td></tr>';
}

async function loadTransactionsFromDatabase() {
  try {
    const response = await fetch('/api/admin/transactions');
    if (!response.ok) return;

    const savedTransactions = await response.json();
    transactions = savedTransactions;
    renderTransactions();
  } catch {
    // Якщо сервер недоступний, таблиця лишається порожньою.
  }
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
          ${Number(item.stock || 0) < 5 ? 'Мало' : 'Активний'}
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
    const percentage = Math.min(100, Math.round((stock / Math.max(stock, 10)) * 100));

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
      button.disabled = true;
      try {
        const response = await fetch(`/api/products/${button.dataset.restockId}/restock`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ quantity: 10 })
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'Не вдалося оновити залишок');

        products = products.map(product => product.id === result.id ? result : product);
        localStorage.setItem('krykhtaProducts', JSON.stringify(products));
        renderCatalog();
        renderRestock();
        showAdminToast(`Залишок «${result.name}» збільшено на 10 шт.`);
      } catch (error) {
        button.disabled = false;
        showAdminToast(error.message || 'Сервер недоступний');
      }
    });
  });
}

function formatMoney(amount) {
  return `₴ ${Number(amount || 0).toLocaleString('uk-UA', {
    maximumFractionDigits: 0
  })}`;
}

async function loadFinanceFromDatabase() {
  try {
    const response = await fetch('/api/admin/summary');
    if (!response.ok) return;

    const summary = await response.json();

    document.querySelector('#financeRevenue').textContent = formatMoney(summary.revenue);
    document.querySelector('#financeTransactions').textContent = summary.transactions;
    document.querySelector('#financeAverage').textContent = formatMoney(summary.average);

    const recent = document.querySelector('#recentPayments');

    recent.innerHTML = summary.recent.length
      ? summary.recent.map(payment => `
          <div>
            <span class="recent-icon">↙</span>
            <b>Успішна оплата · ${payment.id.slice(0, 8)}</b>
            <small>${new Date(payment.date).toLocaleString('uk-UA')}</small>
            <strong>+ ${formatMoney(payment.amount)}</strong>
          </div>
        `).join('')
      : '<p>Поки немає успішних оплат. Тестові замовлення тут не рахуються як виторг.</p>';
  } catch {
    document.querySelector('#recentPayments').innerHTML =
      '<p>Не вдалося завантажити оплати. Переконайся, що сервер запущений.</p>';
  }
}

document.querySelectorAll('.side-link').forEach(button => {
  button.addEventListener('click', () => openTab(button.dataset.tab));
});

document.querySelectorAll('[data-open-tab]').forEach(button => {
  button.addEventListener('click', () => openTab(button.dataset.openTab));
});

document.querySelector('#transactionSearch').addEventListener('input', renderTransactions);
document.querySelector('#transactionFilter').addEventListener('change', renderTransactions);
document.querySelector('#catalogSearch').addEventListener('input', renderCatalog);
document.querySelector('#catalogFilter').addEventListener('change', renderCatalog);

const productModal = document.querySelector('#adminModal');

document.querySelector('#openProductModal').addEventListener('click', () => {
  productModal.classList.add('open');
});

document.querySelector('#closeProductModal').addEventListener('click', () => {
  productModal.classList.remove('open');
});

productModal.addEventListener('click', event => {
  if (event.target === productModal) productModal.classList.remove('open');
});

document.querySelector('#adminProductForm').addEventListener('submit', event => {
  event.preventDefault();

  const form = event.currentTarget;
  const formData = new FormData(form);

  const product = {
    name: formData.get('name'),
    brand: 'Наша крамниця',
    price: Number(formData.get('price')),
    detail: `Залишок · ${formData.get('stock')} шт.`,
    category: formData.get('category'),
    emoji: '🍴',
    color: '#e4e5d7',
    badge: 'Нова позиція',
    stock: Number(formData.get('stock'))
  };

  fetch('/api/products', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(product)
  })
    .then(async response => {
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || 'Не вдалося зберегти товар');
      }

      products.unshift(result);
      localStorage.setItem('krykhtaProducts', JSON.stringify(products));
      renderCatalog();
      renderRestock();
      productModal.classList.remove('open');
      form.reset();
      showAdminToast('Товар збережено у базі даних');
    })
    .catch(error => showAdminToast(error.message || 'Сервер недоступний'));
});

renderTransactions();
renderCatalog();
renderRestock();
loadAdminProducts();
loadTransactionsFromDatabase();
loadFinanceFromDatabase();

async function loadAdminProducts() {
  try {
    const response = await fetch('/api/products');
    if (!response.ok) return;

    products = await response.json();
    localStorage.setItem('krykhtaProducts', JSON.stringify(products));
    renderCatalog();
    renderRestock();
  } catch {
    // Якщо сервер недоступний, залишаємо демо-каталог.
  }
}
