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
let currentUser = null;
let liveLockers = [];
let liveOrders = [];

const grid = document.querySelector('#productGrid');
let activeCategory = 'all';

// ==========================================
// 1. SUPABASE AUTH & ACTIVE LOCKER UI
// ==========================================
function mountAuthUI() {
  const style = document.createElement('style');
  style.textContent = `
    .sb-auth-bar {
      display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between;
      gap: 10px; padding: 10px 20px; background: #fffefa; border-bottom: 1px solid #e9e7df;
      font-size: 13px; color: #2b3028;
    }
    .sb-auth-pill { display: flex; align-items: center; gap: 10px; }
    .sb-btn {
      padding: 7px 14px; border-radius: 999px; border: 1px solid #d5d2c7;
      background: #fff; color: #2b3028; font-size: 12px; font-weight: 600; cursor: pointer;
    }
    .sb-btn-primary { background: #4f6d46; color: #fff; border-color: #4f6d46; }
    .sb-active-order {
      display: flex; align-items: center; gap: 10px; padding: 6px 12px;
      border-radius: 8px; background: #e7efdf; color: #2b3028; font-weight: 500;
    }
    .sb-active-order a { color: #36522e; font-weight: 700; text-decoration: underline; }
    .sb-modal-backdrop {
      position: fixed; inset: 0; background: rgba(28, 30, 25, 0.45);
      display: none; place-items: center; z-index: 9999; padding: 16px;
    }
    .sb-modal-backdrop.open { display: grid; }
    .sb-modal-card {
      width: min(100%, 380px); padding: 28px; border-radius: 14px;
      background: #fffefa; border: 1px solid #e9e7df;
    }
    .sb-modal-card h3 { margin: 0 0 6px; font-size: 20px; }
    .sb-modal-card p { margin: 0 0 16px; font-size: 13px; color: #7a7b72; }
    .sb-field { display: flex; flex-direction: column; gap: 4px; margin-bottom: 12px; font-size: 12px; }
    .sb-field input {
      padding: 10px 12px; border: 1px solid #dcd9ce; border-radius: 8px; font-size: 14px;
    }
    .sb-tabs { display: flex; gap: 8px; margin-bottom: 14px; }
  `;
  document.head.appendChild(style);

  const bar = document.createElement('div');
  bar.className = 'sb-auth-bar';
  bar.id = 'sbAuthBar';
  bar.innerHTML = `
    <div class="sb-auth-pill" id="sbUserStatus">Завантаження профілю…</div>
    <div class="sb-auth-pill" id="sbActiveOrderSlot"></div>
    <div class="sb-auth-pill" id="sbAuthActions"></div>
  `;
  document.body.prepend(bar);

  const authModal = document.createElement('div');
  authModal.className = 'sb-modal-backdrop';
  authModal.id = 'sbAuthModal';
  authModal.innerHTML = `
    <div class="sb-modal-card">
      <div class="sb-tabs">
        <button type="button" class="sb-btn sb-btn-primary" id="tabLogin">Вхід</button>
        <button type="button" class="sb-btn" id="tabSignup">Реєстрація</button>
        <button type="button" class="sb-btn" id="closeAuthModal" style="margin-left:auto">✕</button>
      </div>
      <h3 id="authModalTitle">Вхід у Крихту</h3>
      <p id="authModalSub">Увійди, щоб оформити замовлення та відкрити комірку.</p>
      <form id="sbAuthForm">
        <div class="sb-field" id="nameFieldWrap" hidden>
          <label>Ім’я</label>
          <input type="text" name="full_name" placeholder="Олена Коваленко">
        </div>
        <div class="sb-field">
          <label>Email</label>
          <input type="email" name="email" required placeholder="you@example.com">
        </div>
        <div class="sb-field">
          <label>Пароль (мін. 6 символів)</label>
          <input type="password" name="password" required minlength="6" placeholder="••••••">
        </div>
        <button type="submit" class="sb-btn sb-btn-primary" style="width:100%;padding:11px" id="authSubmitBtn">
          Увійти
        </button>
      </form>
    </div>
  `;
  document.body.appendChild(authModal);

  let mode = 'login';
  const tabLogin = document.querySelector('#tabLogin');
  const tabSignup = document.querySelector('#tabSignup');
  const nameFieldWrap = document.querySelector('#nameFieldWrap');
  const authModalTitle = document.querySelector('#authModalTitle');
  const authSubmitBtn = document.querySelector('#authSubmitBtn');

  function setAuthMode(nextMode) {
    mode = nextMode;
    tabLogin.classList.toggle('sb-btn-primary', mode === 'login');
    tabSignup.classList.toggle('sb-btn-primary', mode === 'signup');
    nameFieldWrap.hidden = mode === 'login';
    authModalTitle.textContent = mode === 'login' ? 'Вхід у Крихту' : 'Новий акаунт';
    authSubmitBtn.textContent = mode === 'login' ? 'Увійти' : 'Зареєструватися';
  }

  tabLogin.addEventListener('click', () => setAuthMode('login'));
  tabSignup.addEventListener('click', () => setAuthMode('signup'));
  document.querySelector('#closeAuthModal').addEventListener('click', () => authModal.classList.remove('open'));
  authModal.addEventListener('click', e => {
    if (e.target === authModal) authModal.classList.remove('open');
  });

  document.querySelector('#sbAuthForm').addEventListener('submit', async e => {
    e.preventDefault();
    if (!window.sb) return showToast('Supabase не підключено');

    const fd = new FormData(e.currentTarget);
    const email = String(fd.get('email')).trim();
    const password = String(fd.get('password'));
    const fullName = String(fd.get('full_name') || '').trim();

    authSubmitBtn.disabled = true;
    try {
      if (mode === 'signup') {
        const { data, error } = await window.sb.auth.signUp({
          email,
          password,
          options: { data: { full_name: fullName } }
        });
        if (error) throw error;
        if (!data.session) {
          showToast('Перевір пошту або вимкни Confirm email у Supabase Auth');
        } else {
          showToast('Акаунт створено!');
          authModal.classList.remove('open');
        }
      } else {
        const { error } = await window.sb.auth.signInWithPassword({ email, password });
        if (error) throw error;
        showToast('Вітаємо в Крихті!');
        authModal.classList.remove('open');
      }
    } catch (err) {
      showToast(err.message || 'Помилка авторизації');
    } finally {
      authSubmitBtn.disabled = false;
    }
  });
}

function openAuthModal() {
  document.querySelector('#sbAuthModal')?.classList.add('open');
}

function renderAuthBar() {
  const statusEl = document.querySelector('#sbUserStatus');
  const actionsEl = document.querySelector('#sbAuthActions');
  if (!statusEl || !actionsEl) return;

  if (currentUser) {
    const label = currentUser.user_metadata?.full_name || currentUser.email;
    statusEl.innerHTML = `👤 <b>${label}</b>`;
    actionsEl.innerHTML = `<button type="button" class="sb-btn" id="sbLogoutBtn">Вийти</button>`;
    document.querySelector('#sbLogoutBtn').addEventListener('click', async () => {
      await window.sb.auth.signOut();
      showToast('Ви вийшли з акаунту');
    });
  } else {
    statusEl.textContent = 'Гість · увійди для замовлення в комірку';
    actionsEl.innerHTML = `<button type="button" class="sb-btn sb-btn-primary" id="sbOpenLoginBtn">Увійти / Реєстрація</button>`;
    document.querySelector('#sbOpenLoginBtn').addEventListener('click', openAuthModal);
  }
}

// ==========================================
// 2. PRODUCTS, DASHBOARD & LOCKERS
// ==========================================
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
  const lowStock = [...products]
    .sort((a, b) => (a.stock ?? 0) - (b.stock ?? 0))
    .slice(0, 4);

  document.querySelector('#lowStockList').innerHTML = lowStock.map(item => `
    <div class="stock-item">
      <span class="stock-thumb" style="background:${item.color}">${item.emoji}</span>
      <div class="stock-copy"><b>${item.name}</b><span>Комірка #1</span></div>
      <div class="stock-count">${item.stock ?? '—'} шт.<small>залишилось</small></div>
    </div>
  `).join('');

  if (liveLockers.length) {
    document.querySelector('#locationList').innerHTML = liveLockers.map(locker => {
      const stateText = !locker.is_active
        ? 'Неактивна (очікує підключення)'
        : `${locker.occupancy_status === 'free' ? 'Вільна' : 'Зайнята'} · двері ${locker.door_state === 'open' ? 'відчинені' : 'зачинені'}`;
      const badgeText = !locker.is_active ? 'Резерв' : (locker.occupancy_status === 'free' ? 'Вільна' : 'Зайнята');
      return `
        <div class="location-row">
          <span class="location-ico">${locker.is_active ? '▣' : '▢'}</span>
          <div class="location-copy"><b>${locker.label}</b><span>${stateText}</span></div>
          <span class="location-status"><i></i>${badgeText}</span>
        </div>
      `;
    }).join('');
  } else {
    document.querySelector('#locationList').innerHTML = `
      <div class="location-row">
        <span class="location-ico">⌖</span>
        <div class="location-copy"><b>Комірки 1–4</b><span>Увійди в акаунт, щоб бачити живий статус</span></div>
        <span class="location-status"><i></i>Auth</span>
      </div>
    `;
  }

  if (liveOrders.length) {
    document.querySelector('#orderRows').innerHTML = liveOrders.map(order => `
      <tr>
        <td>${order.order_code}</td>
        <td><span class="order-client"><i class="client-dot">К</i>Клієнт</span></td>
        <td>Комірка #${order.locker_id ?? '—'}</td>
        <td><b>₴ ${order.amount_minor != null ? (order.amount_minor / 100).toFixed(0) : '0'}</b></td>
        <td><span class="status-tag">${order.status}</span></td>
      </tr>
    `).join('');
  } else {
    document.querySelector('#orderRows').innerHTML = `
      <tr><td colspan="5" style="text-align:center;color:#85867d">Замовлень ще немає</td></tr>
    `;
  }

  // Update the 4 KPI metric cards in "Для команди" with live Supabase data
  const metricValues = document.querySelectorAll('#teamView .metric-card .metric-value');
  if (metricValues.length >= 4) {
    const todayKey = new Date().toISOString().slice(0, 10);
    const todayOrders = liveOrders.filter(o => (o.created_at || '').slice(0, 10) === todayKey);
    const todayRevenue = todayOrders.reduce((sum, o) => sum + Number(o.amount_minor || 0) / 100, 0);

    const activeLockers = liveLockers.filter(l => l.is_active);
    const takenLockers = activeLockers.filter(l => l.occupancy_status === 'taken');
    const occupancyPct = activeLockers.length
      ? Math.round((takenLockers.length / activeLockers.length) * 100)
      : 0;

    const lowCount = products.filter(p => Number(p.stock || 0) <= 5).length;

    metricValues[0].textContent = `₴ ${Math.round(todayRevenue).toLocaleString('uk-UA')}`;
    metricValues[1].textContent = String(liveOrders.length);
    metricValues[2].innerHTML = `${occupancyPct}<small>%</small>`;
    metricValues[3].textContent = String(lowCount);

    const progressBar = document.querySelector('#teamView .mini-progress span');
    const progressLabel = document.querySelector('#teamView .progress-label b');
    if (progressBar) progressBar.style.width = `${occupancyPct}%`;
    if (progressLabel) progressLabel.textContent = `${takenLockers.length} / ${activeLockers.length || 1} комірок`;
  }

}

function showToast(message) {
  const toast = document.querySelector('#toast');
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => toast.classList.remove('show'), 2600);
}

async function loadProductsFromDatabase() {
  if (!window.sb) return;
  const { data, error } = await window.sb
    .from('products')
    .select('*')
    .eq('active', true)
    .order('id');

  if (error || !data?.length) return;

  products = data.map(row => ({
    id: row.id,
    name: row.name,
    brand: row.brand,
    price: row.price_minor / 100,
    detail: row.detail,
    category: row.category,
    emoji: row.emoji,
    color: row.color,
    badge: row.badge,
    stock: row.stock
  }));

  localStorage.setItem('krykhtaProducts', JSON.stringify(products));
  renderProducts();
  renderDashboard();
}

async function loadLiveLockersAndOrders() {
  const activeSlot = document.querySelector('#sbActiveOrderSlot');
  if (!window.sb || !currentUser) {
    liveLockers = [];
    liveOrders = [];
    if (activeSlot) activeSlot.innerHTML = '';
    renderDashboard();
    return;
  }

  const [{ data: lockersData }, { data: ordersData }] = await Promise.all([
    window.sb.from('lockers').select('*').order('id'),
    window.sb
      .from('orders')
      .select('id, order_code, locker_id, pickup_pin, status, amount_minor, created_at')
      .order('created_at', { ascending: false })
      .limit(15)
  ]);

  liveLockers = lockersData || [];
  liveOrders = ordersData || [];
  renderDashboard();

  const readyOrder = liveOrders.find(o => o.status === 'ready');
  if (!activeSlot) return;

  if (!readyOrder) {
    activeSlot.innerHTML = '';
    return;
  }

  activeSlot.innerHTML = `
    <div class="sb-active-order">
      <span>🔓 Комірка #${readyOrder.locker_id} · PIN <b>${readyOrder.pickup_pin}</b></span>
      <button type="button" class="sb-btn sb-btn-primary" id="sbQuickUnlockBtn">Відкрити комірку</button>
      <a href="payment-result.html?order_id=${readyOrder.id}">Деталі</a>
    </div>
  `;

  document.querySelector('#sbQuickUnlockBtn').addEventListener('click', async e => {
    const btn = e.currentTarget;
    btn.disabled = true;
    btn.textContent = 'Відкриваємо…';

    const { data, error } = await window.sb.rpc('request_locker_unlock', {
      p_order_id: readyOrder.id,
      p_pin: readyOrder.pickup_pin
    });

    if (error || !data?.ok) {
      showToast(data?.error || error?.message || 'Не вдалося відкрити комірку');
      btn.disabled = false;
      btn.textContent = 'Відкрити комірку';
      return;
    }

    showToast(`Комірку #${data.locker_id} відкрито!`);
    await loadLiveLockersAndOrders();
  });
}

// ==========================================
// 3. NAVIGATION, FILTERS & CART
// ==========================================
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
  loadProductsFromDatabase();
  loadLiveLockersAndOrders();
  showToast('Дані оновлено з Supabase');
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

// ==========================================
// 4. SUPABASE DEMO CHECKOUT (ASSIGNS LOCKER #1)
// ==========================================
document.querySelector('#checkoutButton').addEventListener('click', async event => {
  if (!cart.length) {
    showToast('Спочатку додай товари до кошика');
    return;
  }

  if (!window.sb) {
    showToast('Supabase клієнт не завантажився');
    return;
  }

  if (!currentUser) {
    toggleCart(false);
    openAuthModal();
    showToast('Увійди або зареєструйся, щоб забронювати комірку');
    return;
  }

  const button = event.currentTarget;
  button.disabled = true;
  button.classList.add('loading');
  button.querySelector('span').textContent = '…';

  try {
    const { data, error } = await window.sb.rpc('create_demo_order', {
      p_items: cart.map(item => ({ id: item.id, quantity: item.quantity }))
    });

    if (error) throw new Error(error.message);
    if (!data?.ok) throw new Error(data?.error || 'Не вдалося створити замовлення');

    cart = [];
    renderCart();
    window.location.assign(`payment-result.html?order_id=${encodeURIComponent(data.order_id)}`);
  } catch (error) {
    showToast(error.message || 'Помилка оформлення замовлення');
    button.disabled = false;
    button.classList.remove('loading');
    button.querySelector('span').textContent = '↗';
  }
});

document.querySelector('#dismissDemo')?.addEventListener('click', () => {
  document.querySelector('.demo-banner')?.remove();
});

// ==========================================
// 5. ADD PRODUCT MODAL (STAFF)
// ==========================================
const modal = document.querySelector('#modal');

document.querySelector('#addProductButton')?.addEventListener('click', () => {
  modal.classList.add('open');
});

document.querySelector('#closeModal')?.addEventListener('click', () => {
  modal.classList.remove('open');
});

modal?.addEventListener('click', event => {
  if (event.target === modal) modal.classList.remove('open');
});

document.querySelector('#productForm')?.addEventListener('submit', async event => {
  event.preventDefault();
  if (!window.sb) return;

  const form = event.currentTarget;
  const data = new FormData(form);
  const price = Number(data.get('price'));
  const stock = Number(data.get('stock'));

  const { data: inserted, error } = await window.sb
    .from('products')
    .insert({
      name: String(data.get('name')).trim(),
      price_minor: Math.round(price * 100),
      category: String(data.get('category')),
      emoji: '🍴',
      color: '#e4e5d7',
      badge: 'Нова позиція',
      brand: 'Наша крамниця',
      detail: `Залишок · ${stock} шт.`,
      stock,
      active: true
    })
    .select()
    .single();

  if (error) {
    showToast(error.message || 'Не вдалося зберегти товар (потрібна роль staff)');
    return;
  }

  products.unshift({
    id: inserted.id,
    name: inserted.name,
    brand: inserted.brand,
    price: inserted.price_minor / 100,
    detail: inserted.detail,
    category: inserted.category,
    emoji: inserted.emoji,
    color: inserted.color,
    badge: inserted.badge,
    stock: inserted.stock
  });

  localStorage.setItem('krykhtaProducts', JSON.stringify(products));
  activeCategory = 'all';
  document.querySelectorAll('.filter').forEach((filter, index) => {
    filter.classList.toggle('active', index === 0);
  });

  renderProducts();
  renderDashboard();
  modal.classList.remove('open');
  form.reset();
  showToast('Товар збережено у Supabase');
});

// ==========================================
// 6. INITIALIZE APP & AUTH LISTENER
// ==========================================
mountAuthUI();
renderProducts();
renderDashboard();
renderCart();

if (window.sb) {
  window.sb.auth.getSession().then(({ data: { session } }) => {
    currentUser = session?.user ?? null;
    renderAuthBar();
    loadProductsFromDatabase();
    loadLiveLockersAndOrders();
  });

  window.sb.auth.onAuthStateChange((_event, session) => {
    currentUser = session?.user ?? null;
    renderAuthBar();
    loadLiveLockersAndOrders();
  });

  window.sb
    .channel('storefront-live-sync')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'products' }, () => loadProductsFromDatabase())
    .on('postgres_changes', { event: '*', schema: 'public', table: 'lockers' }, () => loadLiveLockersAndOrders())
    .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => loadLiveLockersAndOrders())
    .subscribe();
}