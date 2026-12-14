const defaultProducts = [
  { id: 1, name: 'Гранола «Ранок»', brand: 'Добра каша', price: 89, detail: 'З журавлиною · 250 г', category: 'snacks', emoji: '🥣', color: '#e9ddc5', badge: 'Хіт продажу' },
  { id: 2, name: 'Матча-лимонад', brand: 'Крапка', price: 75, detail: 'Освіжає і бадьорить · 330 мл', category: 'drinks', emoji: '🍵', color: '#dce5d1', badge: 'Новинка' },
  { id: 3, name: 'Круасан мигдалевий', brand: 'Пекарня 14', price: 68, detail: 'Свіжий сьогодні · 95 г', category: 'snacks', emoji: '🥐', color: '#f1d5bb', badge: 'Щойно спечений' },
  { id: 4, name: 'Боул із фалафелем', brand: 'Зелена миска', price: 149, detail: 'Обід без компромісів · 320 г', category: 'meals', emoji: '🥗', color: '#d5e2cf', badge: 'Веганське' },
  { id: 5, name: 'Комбуча малина', brand: 'Бульбашка', price: 82, detail: 'Ферментований чай · 330 мл', category: 'drinks', emoji: '🧃', color: '#ead3d2', badge: 'Локальний бренд' },
  { id: 6, name: 'Печиво з тахіні', brand: 'Трохи тіста', price: 54, detail: 'Без зайвого цукру · 2 шт.', category: 'snacks', emoji: '🍪', color: '#e9dfc7', badge: 'Улюблене' },
  { id: 7, name: 'Паста песто', brand: 'Обід вдома', price: 135, detail: 'Готовий обід · 280 г', category: 'meals', emoji: '🍝', color: '#d7dfcd', badge: 'Готовий обід' },
  { id: 8, name: 'Какао з вівсяним', brand: 'Теплий день', price: 69, detail: 'Вівсяне молоко · 250 мл', category: 'drinks', emoji: '☕', color: '#e9d4bf', badge: 'Зігріває' }
];

let products = JSON.parse(localStorage.getItem('krykhtaProducts') || 'null') || defaultProducts;
let cart = [];

const inventory = [
  { name: 'Круасан мигдалевий', place: 'Демо-локація', stock: 3, emoji: '🥐', color: '#f1d5bb' },
  { name: 'Комбуча малина', place: 'Демо-локація', stock: 4, emoji: '🧃', color: '#ead3d2' },
  { name: 'Боул із фалафелем', place: 'Демо-локація', stock: 5, emoji: '🥗', color: '#d5e2cf' }
];

const locations = [
  { name: 'Демо-крамниця 1', detail: 'Тестова локація', status: 'Демо', icon: '⌖' },
  { name: 'Демо-крамниця 2', detail: 'Тестова локація', status: 'Демо', icon: '⌖' },
  { name: 'Демо-крамниця 3', detail: 'Тестова локація', status: 'Демо', icon: '⌖' }
];

const orders = [
  ['#KR-2084', 'Демо-клієнт', 'Демо-крамниця', '₴ 214', 'Демо', ''],
  ['#KR-2083', 'Демо-клієнт', 'Демо-крамниця', '₴ 89', 'Демо', 'c2'],
  ['#KR-2082', 'Демо-клієнт', 'Демо-крамниця', '₴ 149', 'Демо', 'c3']
];

const grid = document.querySelector('#productGrid');
let activeCategory = 'all';

function renderProducts() {
  const shown = activeCategory === 'all'
    ? products
    : products.filter(product => product.category === activeCategory);

  grid.innerHTML = shown.map(product => `
    <article class="product-card">
      <div class="product-image" style="background:${product.color}">
        <span class="badge">${product.badge || 'Новинка'}</span>
        <button class="heart" aria-label="Додати в обране">♡</button>
        <span class="product-emoji">${product.emoji || '🍴'}</span>
      </div>
      <div class="product-info">
        <div class="product-brand">${product.brand || 'Локальний виробник'}</div>
        <h3>${product.name}</h3>
        <div class="product-detail">${product.detail || 'Смакує поруч'}</div>
        <div class="product-bottom">
          <span class="product-price">₴ ${Number(product.price).toFixed(0)}</span>
          <button class="add-cart" aria-label="Додати до кошика" data-name="${product.name}">＋</button>
        </div>
      </div>
    </article>
  `).join('');

  grid.querySelectorAll('.heart').forEach(button => {
    button.addEventListener('click', () => {
      button.classList.toggle('liked');
      button.textContent = button.classList.contains('liked') ? '♥' : '♡';
    });
  });

  grid.querySelectorAll('.add-cart').forEach(button => {
    button.addEventListener('click', () => addToCart(button.dataset.name));
  });
}

function renderDashboard() {
  document.querySelector('#lowStockList').innerHTML = inventory.map(item => `
    <div class="stock-item">
      <span class="stock-thumb" style="background:${item.color}">${item.emoji}</span>
      <div class="stock-copy"><b>${item.name}</b><span>${item.place}</span></div>
      <div class="stock-count">${item.stock} шт.<small>залишилось</small></div>
    </div>
  `).join('');

  document.querySelector('#locationList').innerHTML = locations.map(item => `
    <div class="location-row">
      <span class="location-ico">${item.icon}</span>
      <div class="location-copy"><b>${item.name}</b><span>${item.detail}</span></div>
      <span class="location-status"><i></i>${item.status}</span>
    </div>
  `).join('');

  document.querySelector('#orderRows').innerHTML = orders.map(order => `
    <tr>
      <td>${order[0]}</td>
      <td><span class="order-client"><i class="client-dot ${order[5] || ''}">${order[1][0]}</i>${order[1]}</span></td>
      <td>${order[2]}</td>
      <td><b>${order[3]}</b></td>
      <td><span class="status-tag">${order[4]}</span></td>
    </tr>
  `).join('');
}

function showToast(message) {
  const toast = document.querySelector('#toast');
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => toast.classList.remove('show'), 2400);
}

renderProducts();
renderDashboard();
renderCart();
loadProductsFromDatabase();

async function loadProductsFromDatabase() {
  try {
    const response = await fetch('/api/products');
    if (!response.ok) return;

    products = await response.json();
    localStorage.setItem('krykhtaProducts', JSON.stringify(products));
    renderProducts();
  } catch {
    // Якщо сервер ще не запущений, показуємо демо-товари.
  }
}

document.querySelectorAll('.nav-link[data-view]').forEach(button => {
  button.addEventListener('click', () => {
    document.querySelectorAll('.nav-link').forEach(link => {
      link.classList.toggle('active', link === button);
    });

    document.querySelector('#shopView').classList.toggle('active-view', button.dataset.view === 'shop');
    document.querySelector('#teamView').classList.toggle('active-view', button.dataset.view === 'team');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
});

document.querySelectorAll('.filter').forEach(button => {
  button.addEventListener('click', () => {
    activeCategory = button.dataset.category;
    document.querySelectorAll('.filter').forEach(filter => {
      filter.classList.toggle('active', filter === button);
    });
    renderProducts();
  });
});

document.querySelector('#moreButton').addEventListener('click', () => {
  showToast('Тут скоро з’являться нові смаколики');
});

document.querySelector('#inventoryButton').addEventListener('click', () => {
  showToast('Залишки товарів показані у демо-режимі');
});

function addToCart(name) {
  const product = products.find(item => item.name === name);
  if (!product) return;

  const cartItem = cart.find(item => item.id === product.id);
  if (cartItem) {
    cartItem.quantity += 1;
  } else {
    cart.push({ ...product, quantity: 1 });
  }

  renderCart();
  showToast(`${name} додано до кошика`);
}

function renderCart() {
  const totalItems = cart.reduce((sum, item) => sum + item.quantity, 0);
  const totalPrice = cart.reduce((sum, item) => sum + Number(item.price) * item.quantity, 0);

  document.querySelector('#cartCount').textContent = totalItems;
  document.querySelector('#cartHeadingCount').textContent = `(${totalItems})`;
  document.querySelector('#cartTotal').textContent = `₴ ${totalPrice.toFixed(0)}`;
  document.querySelector('#cartEmpty').classList.toggle('visible', totalItems === 0);
  document.querySelector('#cartItems').classList.toggle('hidden', totalItems === 0);

  document.querySelector('#cartItems').innerHTML = cart.map(item => `
    <div class="cart-row">
      <div class="cart-row-image" style="background:${item.color}">${item.emoji || '🍴'}</div>
      <div class="cart-row-copy">
        <b>${item.name}</b>
        <span>${item.brand || 'Локальний виробник'} · ₴ ${Number(item.price).toFixed(0)}</span>
        <div class="quantity-control">
          <button data-action="minus" data-id="${item.id}" aria-label="Зменшити кількість">−</button>
          <span>${item.quantity}</span>
          <button data-action="plus" data-id="${item.id}" aria-label="Збільшити кількість">＋</button>
        </div>
      </div>
      <div class="cart-row-price">
        ₴ ${(Number(item.price) * item.quantity).toFixed(0)}
        <button class="remove-item" data-action="remove" data-id="${item.id}">Прибрати</button>
      </div>
    </div>
  `).join('');

  document.querySelectorAll('#cartItems [data-action]').forEach(button => {
    button.addEventListener('click', () => {
      const item = cart.find(line => String(line.id) === button.dataset.id);
      if (!item) return;

      if (button.dataset.action === 'plus') item.quantity += 1;
      if (button.dataset.action === 'minus') item.quantity -= 1;
      if (button.dataset.action === 'remove' || item.quantity <= 0) {
        cart = cart.filter(line => line.id !== item.id);
      }
      renderCart();
    });
  });
}

const cartDrawer = document.querySelector('#cartDrawer');

function toggleCart(open) {
  cartDrawer.classList.toggle('open', open);
  document.querySelector('#cartBackdrop').classList.toggle('open', open);
  document.body.classList.toggle('cart-open', open);
  cartDrawer.setAttribute('aria-hidden', String(!open));
}

document.querySelector('#cartButton').addEventListener('click', () => toggleCart(true));
document.querySelector('#closeCart').addEventListener('click', () => toggleCart(false));
document.querySelector('#cartBackdrop').addEventListener('click', () => toggleCart(false));

document.querySelector('#checkoutButton').addEventListener('click', async event => {
  if (!cart.length) {
    showToast('Спочатку додай товари до кошика');
    return;
  }

  const button = event.currentTarget;
  button.disabled = true;
  button.classList.add('loading');
  button.querySelector('span').textContent = '…';

  try {
    if (location.protocol === 'file:') {
      throw new Error('Запусти сайт через Python-сервер і відкрий http://127.0.0.1:8000/index.html');
    }

    const response = await fetch('/api/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        items: cart.map(item => ({ id: item.id, quantity: item.quantity }))
      })
    });

    const contentType = response.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      throw new Error('Відкрий сайт через Python-сервер: http://127.0.0.1:8000/index.html');
    }

    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Не вдалося створити оплату');

    const paymentUrl = new URL(result.pageUrl);
    if (paymentUrl.protocol !== 'https:') {
      throw new Error('Сервер повернув некоректне посилання на оплату');
    }
    window.location.assign(paymentUrl.href);
  } catch (error) {
    showToast(error.message || 'Не вдалося підключитися до сервера');
    button.disabled = false;
    button.classList.remove('loading');
    button.querySelector('span').textContent = '↗';
  }
});

document.querySelector('#dismissDemo').addEventListener('click', () => {
  document.querySelector('.demo-banner').remove();
});

const modal = document.querySelector('#modal');

document.querySelector('#addProductButton').addEventListener('click', () => {
  modal.classList.add('open');
});

document.querySelector('#closeModal').addEventListener('click', () => {
  modal.classList.remove('open');
});

modal.addEventListener('click', event => {
  if (event.target === modal) modal.classList.remove('open');
});

document.querySelector('#productForm').addEventListener('submit', event => {
  event.preventDefault();

  const form = event.currentTarget;
  const data = new FormData(form);

  const product = {
    name: data.get('name'),
    price: Number(data.get('price')),
    category: data.get('category'),
    emoji: '🍴',
    color: '#e4e5d7',
    badge: 'Нова позиція',
    brand: 'Наша крамниця',
    detail: `Залишок · ${data.get('stock')} шт.`,
    stock: Number(data.get('stock'))
  };

  fetch('/api/products', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(product)
  })
    .then(async response => {
      if (!response.ok) throw new Error('База даних зараз недоступна');

      products.unshift(await response.json());
      localStorage.setItem('krykhtaProducts', JSON.stringify(products));
      activeCategory = 'all';

      document.querySelectorAll('.filter').forEach((filter, index) => {
        filter.classList.toggle('active', index === 0);
      });

      renderProducts();
      modal.classList.remove('open');
      form.reset();
      showToast('Товар збережено у базі даних');
    })
    .catch(error => showToast(error.message));
});
