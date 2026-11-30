/**
 * DOM STROY — Warehouse / Seller & Admin Panel
 */
(function () {
  const store = window.domStroyStore;
  const U = window.DOM_STROY_UTILS;
  const QR = window.DOM_STROY_QR;

  const root = document.getElementById("admin-root");
  const modalRoot = document.getElementById("modal-root");
  const toastEl = document.getElementById("admin-toast");
  const toastTextEl = document.getElementById("admin-toast-text");

  let activeTab = "orders"; // orders | products | categories | settings
  let orderStatusFilter = "active"; // active | accepted | preparing | ready | completed
  let orderSearch = "";
  let productSectionFilter = "all";
  let productSearch = "";
  let mobileMenuOpen = false;
  let soundEnabled = true;
  let knownOrderIds = new Set();
  let initialized = false;
  let toastTimer = null;

  function showToast(msg) {
    toastTextEl.textContent = msg;
    toastEl.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.add("hidden"), 2200);
  }

  function playChime() {
    if (!soundEnabled) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(784, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(1046, ctx.currentTime + 0.14);
      gain.gain.setValueAtTime(0.12, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.36);
    } catch (_) {}
  }

  function getBaseUrlForQr(state) {
    const custom = (state.settings && state.settings.publicBaseUrl || "").trim().replace(/\/+$/, "");
    if (custom) return custom;
    if (store.mode === "server" && store.networkInfo && store.networkInfo.lanUrl) {
      if (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1") {
        return store.networkInfo.lanUrl;
      }
    }
    const url = new URL(window.location.href);
    const basePath = url.pathname.replace(/\/admin\.html$/i, "/").replace(/\/$/, "");
    return `${url.origin}${basePath}`;
  }

  function buildQrLink(state, sectionId) {
    const base = getBaseUrlForQr(state);
    const joiner = base.endsWith(".html") ? "?" : "/index.html?";
    let url = `${base.replace(/\/$/, "")}${joiner}bolim=${encodeURIComponent(sectionId)}`;
    if (store.mode === "firebase" && store.firebaseUrl && !(window.DOM_STROY_CONFIG && window.DOM_STROY_CONFIG.firebaseDbUrl)) {
      url += `&db=${encodeURIComponent(store.firebaseUrl)}`;
    }
    return url;
  }

  function modeBadge() {
    if (store.mode === "server") {
      return { label: "Server API · Jonli", cls: "bg-success-container text-on-success-container", dot: "bg-success" };
    }
    if (store.mode === "firebase") {
      return { label: "Cloud Sync (Firebase) · Jonli", cls: "bg-success-container text-on-success-container", dot: "bg-success" };
    }
    return { label: "Brauzer Demo rejimi", cls: "bg-warning-container text-on-warning-container", dot: "bg-warning" };
  }

  function stockLabel(status) {
    if (status === "low_stock") return { text: "Kam qoldi", cls: "bg-warning-container text-on-warning-container" };
    if (status === "out_of_stock") return { text: "Mavjud emas", cls: "bg-light-error-container text-light-on-error-container" };
    return { text: "Mavjud", cls: "bg-success-container text-on-success-container" };
  }

  function orderStatusMeta(status) {
    if (status === "preparing") return { text: "Tayyorlanmoqda", cls: "bg-warning-container text-on-warning-container" };
    if (status === "ready") return { text: "Tayyor", cls: "bg-success-container text-on-success-container" };
    if (status === "completed") return { text: "Topshirildi", cls: "bg-light-surface-container-highest text-light-on-surface-variant" };
    return { text: "Qabul qilindi", cls: "bg-light-primary-container text-light-on-primary-container" };
  }

  function isToday(iso) {
    if (!iso) return false;
    const d = new Date(iso);
    const now = new Date();
    return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
  }

  function renderSidebar(state, counts) {
    const navItems = [
      { id: "orders", icon: "receipt_long", label: "Buyurtmalar", badge: counts.accepted },
      { id: "products", icon: "inventory_2", label: "Mahsulotlar", badge: state.products.length },
      { id: "categories", icon: "qr_code_2", label: "Kategoriyalar va QR", badge: null },
      { id: "settings", icon: "settings", label: "Do‘kon sozlamalari", badge: null }
    ];

    const navHtml = navItems.map((item) => {
      const act = activeTab === item.id;
      const cls = act
        ? "bg-brand-orange text-light-on-primary font-semibold shadow-[0_4px_12px_rgba(255,155,61,0.3)]"
        : "text-light-inverse-on-surface/80 hover:bg-white/10 hover:text-light-inverse-on-surface";
      const iconCls = act ? "text-light-on-primary" : "text-brand-orange";
      return `
        <button type="button" data-nav="${item.id}" class="nav-tab-btn w-full flex items-center justify-between gap-2 px-3.5 py-3 rounded-xl font-label text-label-md transition-all ${cls}">
          <span class="flex items-center gap-2.5 min-w-0">
            <span class="material-symbols-outlined text-[21px] ${iconCls}" aria-hidden="true">${item.icon}</span>
            <span class="truncate">${item.label}</span>
          </span>
          ${item.badge !== null ? `<span class="px-2 py-0.5 rounded-full ${act ? "bg-light-inverse-surface text-light-inverse-on-surface" : "bg-white/15 text-light-inverse-on-surface"} font-label text-label-sm tabular-nums shrink-0">${item.badge}</span>` : ""}
        </button>
      `;
    }).join("");

    return `
      <!-- Mobile Header -->
      <div class="lg:hidden no-print bg-light-inverse-surface text-light-inverse-on-surface px-4 py-3 flex items-center justify-between gap-2 border-b border-white/10">
        <div class="flex items-center gap-2.5 min-w-0">
          <div class="w-9 h-9 rounded-xl bg-brand-orange flex items-center justify-center shrink-0">
            <svg viewBox="0 0 24 24" class="w-5 h-5 text-light-on-primary fill-current"><path d="M12 3L2 11h3v9h6v-6h2v6h6v-9h3L12 3zm0 2.6L17 9.6V18h-2v-6H9v6H7V9.6l5-4z"></path></svg>
          </div>
          <div class="min-w-0">
            <div class="font-headline text-title-sm leading-none truncate">${U.escapeHtml(state.settings.storeName)}</div>
            <div class="font-label text-[10px] text-brand-orange mt-0.5 tracking-wider">SOTUVCHI PANELI</div>
          </div>
        </div>
        <div class="flex items-center gap-2 shrink-0">
          <button type="button" class="admin-logout-action px-3 py-2 rounded-xl bg-white/10 text-light-inverse-on-surface inline-flex items-center gap-1 font-label text-label-sm whitespace-nowrap hover:bg-white/15">
            <span class="material-symbols-outlined text-[18px]">logout</span>
            <span>Chiqish</span>
          </button>
          <button id="toggle-mobile-menu" type="button" class="px-3 py-2 rounded-xl bg-brand-orange text-light-on-primary inline-flex items-center gap-1 font-label text-label-sm font-semibold whitespace-nowrap">
            <span class="material-symbols-outlined text-[18px]">${mobileMenuOpen ? "close" : "menu"}</span>
            <span>Menyu</span>
          </button>
        </div>
      </div>

      <aside class="no-print ${mobileMenuOpen ? "flex" : "hidden"} lg:flex w-full lg:w-64 shrink-0 bg-light-inverse-surface text-light-inverse-on-surface border-r border-light-inverse-surface p-4 flex-col justify-between gap-6">
        <div class="flex flex-col gap-6">
          <div class="hidden lg:flex items-center gap-3 px-1 pt-1">
            <div class="w-11 h-11 rounded-xl bg-brand-orange flex items-center justify-center shrink-0 shadow-[0_3px_10px_rgba(255,155,61,0.3)]">
              <svg viewBox="0 0 24 24" class="w-6 h-6 text-light-on-primary fill-current" aria-hidden="true">
                <path d="M12 3L2 11h3v9h6v-6h2v6h6v-9h3L12 3zm0 2.6L17 9.6V18h-2v-6H9v6H7V9.6l5-4z"></path>
              </svg>
            </div>
            <div class="flex flex-col min-w-0">
              <span class="font-headline text-title-md text-light-inverse-on-surface leading-none truncate">${U.escapeHtml(state.settings.storeName)}</span>
              <span class="font-label text-[11px] tracking-wider text-brand-orange mt-1">SOTUVCHI PANELI</span>
            </div>
          </div>

          <nav aria-label="Sotuvchi bo‘limlari" class="flex flex-col gap-1.5">
            ${navHtml}
          </nav>
        </div>

        <div class="flex flex-col gap-2 pt-3 border-t border-white/10">
          <a href="index.html?bolim=01" target="_blank" class="flex items-center justify-center gap-2 px-3.5 py-3 rounded-xl bg-brand-orange text-light-on-primary font-label text-label-md font-semibold shadow-sm hover:opacity-95">
            <span class="material-symbols-outlined text-[20px] text-light-on-primary" aria-hidden="true">qr_code_2</span>
            <span>Mijoz QR ko‘rinishi</span>
          </a>
          <button type="button" class="admin-logout-action hidden lg:flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-light-inverse-on-surface font-label text-label-md transition-colors">
            <span class="material-symbols-outlined text-[18px]" aria-hidden="true">logout</span>
            <span>Chiqish</span>
          </button>
        </div>
      </aside>
    `;
  }

  function renderOrdersTab(state, counts) {
    const orders = state.orders || [];
    const todayOrders = orders.filter((o) => isToday(o.createdAt));
    const todaySum = todayOrders.reduce((s, o) => s + (o.total || 0), 0);

    const q = orderSearch.trim().toLowerCase();
    const filtered = orders.filter((o) => {
      const matchTab =
        orderStatusFilter === "active"
          ? o.status !== "completed"
          : o.status === orderStatusFilter;
      if (!matchTab) return false;
      if (!q) return true;
      return (
        String(o.orderNumber).includes(q) ||
        (o.customerName || "").toLowerCase().includes(q) ||
        (o.customerPhone || "").toLowerCase().includes(q) ||
        o.items.some((it) => it.name.toLowerCase().includes(q))
      );
    });

    const filterBtns = [
      { id: "active", label: `Faol (${counts.accepted + counts.preparing + counts.ready})` },
      { id: "accepted", label: `Qabul qilindi (${counts.accepted})` },
      { id: "preparing", label: `Tayyorlanmoqda (${counts.preparing})` },
      { id: "ready", label: `Tayyor (${counts.ready})` },
      { id: "completed", label: `Topshirildi (${counts.completed})` }
    ];

    const mb = modeBadge();
    const activeSearchFocused = document.activeElement && document.activeElement.id === "order-search-input";

    return `
      <header class="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div class="flex flex-wrap items-center gap-2.5">
            <h1 class="font-headline text-headline-lg text-light-on-surface">Real vaqt buyurtmalari</h1>
            <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full ${mb.cls} font-label text-label-sm">
              <span class="w-2 h-2 rounded-full ${mb.dot}"></span>
              ${mb.label}
            </span>
          </div>
          <p class="font-body text-body-md text-light-on-surface-variant mt-0.5">Do‘kon ichidagi QR buyurtmalarni qabul qiling va ombordan tayyorlang</p>
        </div>

        <div class="flex items-center gap-2.5 w-full sm:w-auto">
          <button id="toggle-sound-btn" type="button" title="Ovozli bildirishnoma" class="min-h-11 px-3 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface inline-flex items-center gap-1.5 font-label text-label-sm shrink-0">
            <span class="material-symbols-outlined text-[20px]">${soundEnabled ? "notifications_active" : "notifications_off"}</span>
            <span class="hidden sm:inline">${soundEnabled ? "Ovoz yoniq" : "Ovoz o‘chiq"}</span>
          </button>
          <label class="relative flex items-center flex-1 sm:w-72">
            <span class="material-symbols-outlined text-[20px] text-light-outline absolute left-3 pointer-events-none">search</span>
            <input id="order-search-input" type="search" value="${U.escapeHtml(orderSearch)}" placeholder="Buyurtma № yoki mijoz qidirish..." class="w-full min-h-11 pl-10 pr-3.5 py-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface placeholder:text-light-outline focus:border-light-primary focus:ring-1 focus:ring-light-primary">
          </label>
        </div>
      </header>

      ${store.mode === "local" ? `
        <div class="bg-warning-container/70 border border-warning/40 rounded-md px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div class="text-body-md text-on-warning-container">
            <strong>Eslatma:</strong> Hozir <em>Brauzer Demo rejimi</em>da ishlayapti. Boshqa telefonlardan buyurtmalar kelishi uchun <strong>Do‘kon sozlamalari</strong> bo‘limida Cloud Sync (Firebase) ni ulang yoki <code>node server.js</code> ni ishga tushiring.
          </div>
          <button type="button" data-nav="settings" class="nav-tab-btn px-3.5 py-1.5 rounded-md bg-light-inverse-surface text-light-inverse-on-surface font-label text-label-sm shrink-0">Sozlash</button>
        </div>
      ` : ""}

      <section class="grid grid-cols-2 lg:grid-cols-4 gap-3.5 items-stretch">
        <div class="ds-card rounded-2xl p-4 flex flex-col gap-1">
          <span class="font-label text-label-sm text-light-on-surface-variant">Yangi buyurtmalar</span>
          <span class="font-headline text-headline-lg text-light-on-surface tabular-nums">${counts.accepted}</span>
        </div>
        <div class="ds-card rounded-2xl p-4 flex flex-col gap-1">
          <span class="font-label text-label-sm text-light-on-surface-variant">Tayyorlanmoqda</span>
          <span class="font-headline text-headline-lg text-warning tabular-nums">${counts.preparing}</span>
        </div>
        <div class="ds-card rounded-2xl p-4 flex flex-col gap-1">
          <span class="font-label text-label-sm text-light-on-surface-variant">Bugungi buyurtmalar</span>
          <span class="font-headline text-headline-lg text-light-on-surface tabular-nums">${todayOrders.length}</span>
        </div>
        <div class="ds-card rounded-2xl p-4 flex flex-col gap-1">
          <span class="font-label text-label-sm text-light-on-surface-variant">Kunlik savdo</span>
          <span class="font-headline text-headline-lg text-light-on-surface tabular-nums">${U.formatSum(todaySum)}</span>
        </div>
      </section>

      <div class="flex items-center gap-2 overflow-x-auto no-scrollbar border-b border-light-outline-variant/60 pb-3">
        ${filterBtns.map((b) => {
          const act = orderStatusFilter === b.id;
          return `<button type="button" data-order-filter="${b.id}" class="order-filter-btn px-4 py-2 rounded-full font-label text-label-md whitespace-nowrap shrink-0 transition-all ${act ? "bg-brand-orange text-light-on-primary font-semibold shadow-sm" : "bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface"}">${b.label}</button>`;
        }).join("")}
      </div>

      ${filtered.length === 0 ? `
        <div class="ds-card rounded-2xl p-10 text-center flex flex-col items-center gap-2">
          <span class="material-symbols-outlined text-[40px] text-light-outline">inbox</span>
          <p class="font-headline text-title-lg text-light-on-surface">Buyurtmalar topilmadi</p>
          <p class="font-body text-body-md text-light-on-surface-variant">Yangi mijoz QR buyurtmalari shu yerda avtomatik paydo bo‘ladi.</p>
        </div>
      ` : `
        <section id="orders-board" class="grid grid-cols-1 md:grid-cols-2 gap-5 items-start">
          ${filtered.map((ord) => renderOrderCard(ord)).join("")}
        </section>
      `}
    `;
  }

  function renderOrderCard(ord) {
    const meta = orderStatusMeta(ord.status);
    const totalQty = ord.items.reduce((s, it) => s + it.qty, 0);

    if (ord.status === "preparing") {
      return `
        <article class="ds-card rounded-2xl p-5 flex flex-col gap-4" data-order-id="${U.escapeHtml(ord.id)}">
          <header class="flex items-start justify-between gap-3 pb-3 border-b border-light-outline-variant/60">
            <div class="flex flex-col gap-1 min-w-0">
              <div class="flex flex-wrap items-center gap-2">
                <span class="font-mono text-title-lg font-bold text-light-on-surface tabular-nums whitespace-nowrap">№${ord.orderNumber}</span>
                <span class="px-2 py-0.5 rounded-full bg-light-surface-container-low font-mono text-[11px] font-semibold whitespace-nowrap">QR ${U.escapeHtml(ord.sectionId || "01")}</span>
              </div>
              <span class="font-body text-body-sm text-light-on-surface-variant tabular-nums">${U.escapeHtml(ord.customerName)} · ${U.escapeHtml(ord.customerPhone)} · ${U.formatTime(ord.createdAt)}</span>
            </div>
            <span class="px-2.5 py-1 rounded-full ${meta.cls} font-label text-label-sm whitespace-nowrap shrink-0">${meta.text}</span>
          </header>

          ${ord.note ? `<div class="px-3.5 py-2 rounded-xl bg-light-primary-container/60 text-body-sm text-light-on-surface"><strong>Izoh:</strong> ${U.escapeHtml(ord.note)}</div>` : ""}

          <div class="flex flex-col gap-2">
            ${ord.items.map((it) => `
              <div class="flex items-center justify-between gap-3 p-3 rounded-xl bg-light-surface-container-low/75 border border-light-outline-variant/60">
                <span class="font-title text-title-sm text-light-on-surface min-w-0 leading-snug">${U.escapeHtml(it.name)}</span>
                <span class="font-mono text-label-md text-light-on-surface tabular-nums whitespace-nowrap shrink-0">${it.qty} dona</span>
              </div>
            `).join("")}
          </div>

          <div class="flex items-center justify-between gap-3 pt-1">
            <span class="font-title text-title-md text-light-on-surface">Jami:</span>
            <span class="font-headline text-headline-md text-light-on-surface tabular-nums whitespace-nowrap shrink-0">${U.formatSum(ord.total)}</span>
          </div>

          <button type="button" data-action="ready" data-order-id="${U.escapeHtml(ord.id)}" class="order-action-btn w-full min-h-12 px-4 py-3 rounded-xl bg-success text-on-success font-label text-label-lg font-semibold hover:opacity-95 transition-opacity">Buyurtma tayyor</button>
        </article>
      `;
    }

    return `
      <article class="ds-card rounded-2xl p-5 flex flex-col gap-4" data-order-id="${U.escapeHtml(ord.id)}">
        <header class="flex items-start justify-between gap-3 pb-3 border-b border-light-outline-variant/60">
          <div class="flex flex-col gap-1 min-w-0">
            <div class="flex flex-wrap items-center gap-2">
              <span class="font-mono text-title-lg font-bold text-light-on-surface tabular-nums whitespace-nowrap">№${ord.orderNumber}</span>
              <span class="px-2 py-0.5 rounded-full bg-light-surface-container-low font-mono text-[11px] font-semibold whitespace-nowrap">QR ${U.escapeHtml(ord.sectionId || "01")}</span>
            </div>
            <span class="font-body text-body-sm text-light-on-surface-variant tabular-nums">${U.formatTime(ord.createdAt)} · ${U.escapeHtml(ord.pickupMethod)}</span>
          </div>
          <span class="px-2.5 py-1 rounded-full ${meta.cls} font-label text-label-sm whitespace-nowrap shrink-0">${meta.text}</span>
        </header>

        <div class="flex flex-wrap items-center justify-between gap-2 text-body-md">
          <span class="font-title text-title-sm text-light-on-surface">${U.escapeHtml(ord.customerName)} · ${totalQty} ta mahsulot</span>
          <span class="font-mono text-body-sm text-light-on-surface-variant tabular-nums whitespace-nowrap">${U.escapeHtml(ord.customerPhone)}</span>
        </div>

        ${ord.note ? `<div class="px-3.5 py-2 rounded-xl bg-light-primary-container/60 text-body-sm text-light-on-surface"><strong>Izoh:</strong> ${U.escapeHtml(ord.note)}</div>` : ""}

        <ul class="flex flex-col gap-2 py-2.5 border-y border-light-outline-variant/60 text-body-md">
          ${ord.items.map((it) => `
            <li class="flex justify-between items-baseline gap-3">
              <span class="min-w-0 leading-snug">${U.escapeHtml(it.name)}</span>
              <span class="font-mono text-label-md tabular-nums whitespace-nowrap shrink-0">${it.qty} dona</span>
            </li>
          `).join("")}
        </ul>

        <div class="flex items-center justify-between gap-3">
          <span class="font-title text-title-md text-light-on-surface">Jami:</span>
          <span class="font-headline text-headline-md text-light-on-surface tabular-nums whitespace-nowrap shrink-0">${U.formatSum(ord.total)}</span>
        </div>

        <footer class="grid grid-cols-1 gap-3 pt-1">
          ${ord.status === "accepted" ? `
            <button type="button" data-action="preparing" data-order-id="${U.escapeHtml(ord.id)}" class="order-action-btn min-h-12 px-4 py-2.5 rounded-xl bg-brand-orange text-light-on-primary font-label text-label-lg font-semibold shadow-sm hover:opacity-95 transition-opacity">Buyurtmani tayyorlash</button>
          ` : ord.status === "ready" ? `
            <button type="button" data-action="completed" data-order-id="${U.escapeHtml(ord.id)}" class="order-action-btn min-h-12 px-4 py-2.5 rounded-xl bg-light-inverse-surface text-light-inverse-on-surface font-label text-label-lg font-semibold hover:opacity-95 transition-opacity">Kassadan topshirildi ✓</button>
          ` : `
            <div class="text-center font-label text-label-md text-light-on-surface-variant py-1">Yakunlangan (${U.formatTime(ord.completedAt)})</div>
          `}
        </footer>
      </article>
    `;
  }

  function renderProductsTab(state) {
    const q = productSearch.trim().toLowerCase();
    const filtered = (state.products || []).filter((p) => {
      const matchSec = productSectionFilter === "all" || p.sectionId === productSectionFilter;
      const matchQ = !q ||
        p.name.toLowerCase().includes(q) ||
        (p.brand || "").toLowerCase().includes(q) ||
        (p.subcategory || "").toLowerCase().includes(q);
      return matchSec && matchQ;
    });

    return `
      <header class="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 class="font-headline text-headline-lg text-light-on-surface">Mahsulotlar boshqaruvi</h1>
          <p class="font-body text-body-md text-light-on-surface-variant">Mahsulot nomi, narxi va suratini tez qo‘shing yoki tahrirlang</p>
        </div>
        <button id="add-product-btn" type="button" class="inline-flex items-center gap-2 min-h-12 px-5 py-2.5 rounded-md bg-light-primary text-light-on-primary font-label text-label-lg shadow-sm">
          <span class="material-symbols-outlined text-[22px]">add</span>
          <span>Yangi mahsulot qo‘shish</span>
        </button>
      </header>

      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-2 overflow-x-auto no-scrollbar">
          <button type="button" data-psec="all" class="psec-btn px-4 py-2 rounded-full font-label text-label-md shrink-0 ${productSectionFilter === "all" ? "bg-light-primary text-light-on-primary" : "bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface"}">Barchasi (${state.products.length})</button>
          ${state.sections.map((s) => {
            const cnt = state.products.filter((p) => p.sectionId === s.id).length;
            return `<button type="button" data-psec="${U.escapeHtml(s.id)}" class="psec-btn px-4 py-2 rounded-full font-label text-label-md shrink-0 ${productSectionFilter === s.id ? "bg-light-primary text-light-on-primary" : "bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface"}">${U.escapeHtml(s.name)} (${cnt})</button>`;
          }).join("")}
        </div>

        <label class="relative flex items-center w-full sm:w-72">
          <span class="material-symbols-outlined text-[20px] text-light-outline absolute left-3 pointer-events-none">search</span>
          <input id="product-admin-search" type="search" value="${U.escapeHtml(productSearch)}" placeholder="Mahsulot qidirish..." class="w-full min-h-11 pl-10 pr-3.5 py-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface placeholder:text-light-outline focus:border-light-primary focus:ring-1 focus:ring-light-primary">
        </label>
      </div>

      <section class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        ${filtered.map((p) => {
          const st = stockLabel(p.stockStatus);
          const sec = state.sections.find((s) => s.id === p.sectionId);
          return `
            <article class="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4 flex flex-col justify-between gap-3">
              <div class="flex items-start gap-3.5">
                <img src="${U.escapeHtml(p.image)}" alt="${U.escapeHtml(p.name)}" class="w-20 h-20 rounded-md bg-light-surface-container-low object-cover shrink-0">
                <div class="flex-1 min-w-0 flex flex-col gap-1">
                  <div class="flex items-center justify-between gap-2">
                    <span class="font-label text-label-sm text-light-on-surface-variant uppercase">${U.escapeHtml(p.brand)}</span>
                    <span class="px-2 py-0.5 rounded-full ${st.cls} font-label text-[11px] shrink-0">${st.text}</span>
                  </div>
                  <h3 class="font-title text-title-md text-light-on-surface leading-snug">${U.escapeHtml(p.name)}</h3>
                  <div class="font-body text-body-sm text-light-on-surface-variant">${U.escapeHtml(sec ? sec.shortName : p.sectionId)}${p.subcategory ? ` · ${U.escapeHtml(p.subcategory)}` : ""}</div>
                  <div class="font-headline text-title-lg text-light-on-surface tabular-nums mt-0.5">${U.formatSum(p.price)}</div>
                </div>
              </div>

              <div class="flex items-center justify-between gap-2 pt-2 border-t border-light-outline-variant">
                <select data-quick-stock="${U.escapeHtml(p.id)}" class="quick-stock-sel text-label-md rounded-sm bg-light-surface-container-low border-light-outline-variant py-1.5 px-2.5 focus:border-light-primary focus:ring-light-primary">
                  <option value="in_stock" ${p.stockStatus === "in_stock" ? "selected" : ""}>Mavjud</option>
                  <option value="low_stock" ${p.stockStatus === "low_stock" ? "selected" : ""}>Kam qoldi</option>
                  <option value="out_of_stock" ${p.stockStatus === "out_of_stock" ? "selected" : ""}>Mavjud emas</option>
                </select>
                <div class="flex items-center gap-1.5">
                  <button type="button" data-edit-prod="${U.escapeHtml(p.id)}" class="edit-prod-btn px-3 py-1.5 rounded-sm bg-light-surface-container-low hover:bg-light-surface-container-high font-label text-label-md text-light-on-surface">Tahrirlash</button>
                  <button type="button" data-del-prod="${U.escapeHtml(p.id)}" class="del-prod-btn p-1.5 rounded-sm text-light-outline hover:text-light-error" aria-label="O‘chirish">
                    <span class="material-symbols-outlined text-[20px]">delete</span>
                  </button>
                </div>
              </div>
            </article>
          `;
        }).join("")}
      </section>
    `;
  }

  function renderCategoriesTab(state) {
    return `
      <header class="flex flex-wrap items-center justify-between gap-4 no-print">
        <div>
          <h1 class="font-headline text-headline-lg text-light-on-surface">Kategoriyalar va QR kodlar</h1>
          <p class="font-body text-body-md text-light-on-surface-variant">Har bir bo‘lim uchun tayyor QR kodni chop etib do‘kon devoriga yopishtiring</p>
        </div>
        <button id="print-all-qr-btn" type="button" class="inline-flex items-center gap-2 min-h-11 px-4 py-2 rounded-md bg-light-inverse-surface text-light-inverse-on-surface font-label text-label-md">
          <span class="material-symbols-outlined text-[20px]">print</span>
          <span>Hammasini chop etish</span>
        </button>
      </header>

      <section class="grid grid-cols-1 md:grid-cols-2 gap-6">
        ${state.sections.map((sec) => {
          const url = buildQrLink(state, sec.id);
          const svg = QR.toSVG(url, { size: 220, margin: 2 });
          const count = state.products.filter((p) => p.sectionId === sec.id).length;
          return `
            <article class="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-6 flex flex-col items-center text-center gap-4 shadow-sm">
              <div class="w-full flex items-center justify-between">
                <span class="px-3 py-1 rounded-full bg-light-primary text-light-on-primary font-mono text-label-md font-bold">${U.escapeHtml(sec.code)}</span>
                <span class="font-label text-label-md text-light-on-surface-variant">${count} ta mahsulot</span>
              </div>

              <div class="text-center">
                <div class="font-headline text-label-sm tracking-widest text-light-on-surface-variant uppercase">${U.escapeHtml(state.settings.storeName)}</div>
                <h2 class="font-headline text-headline-md text-light-on-surface mt-1">${U.escapeHtml(sec.name)}</h2>
              </div>

              <div class="p-3 bg-white rounded-md border border-light-outline-variant">
                ${svg}
              </div>

              <p class="font-body text-body-sm text-light-on-surface-variant break-all select-all no-print">${U.escapeHtml(url)}</p>

              <div class="w-full grid grid-cols-3 gap-2 pt-1 no-print">
                <button type="button" data-copy-qr="${U.escapeHtml(url)}" class="copy-qr-btn min-h-10 px-2 py-2 rounded-sm bg-light-surface-container-low hover:bg-light-surface-container-high font-label text-label-sm text-light-on-surface inline-flex items-center justify-center gap-1">
                  <span class="material-symbols-outlined text-[18px]">content_copy</span>
                  <span>Nusxa</span>
                </button>
                <button type="button" data-dl-qr="${U.escapeHtml(sec.id)}" class="dl-qr-btn min-h-10 px-2 py-2 rounded-sm bg-light-primary text-light-on-primary font-label text-label-sm inline-flex items-center justify-center gap-1">
                  <span class="material-symbols-outlined text-[18px]">download</span>
                  <span>PNG</span>
                </button>
                <a href="${U.escapeHtml(url)}" target="_blank" class="min-h-10 px-2 py-2 rounded-sm bg-light-inverse-surface text-light-inverse-on-surface font-label text-label-sm inline-flex items-center justify-center gap-1">
                  <span class="material-symbols-outlined text-[18px]">open_in_new</span>
                  <span>Ochish</span>
                </a>
              </div>
            </article>
          `;
        }).join("")}
      </section>
    `;
  }

  function renderSettingsTab(state) {
    const mb = modeBadge();
    const fbVal = store.firebaseUrl || "";
    const cfgSnippet = `window.DOM_STROY_CONFIG = {\n  firebaseDbUrl: "${fbVal || "https://SIZNING-LOYIHA.firebaseio.com"}",\n  storeName: "${state.settings.storeName}",\n  storeSubtitle: "${state.settings.storeSubtitle}",\n  pickupNote: "${state.settings.pickupNote}"\n};`;

    return `
      <header>
        <h1 class="font-headline text-headline-lg text-light-on-surface">Do‘kon sozlamalari</h1>
        <p class="font-body text-body-md text-light-on-surface-variant">Real-vaqt sinxronizatsiya (GitHub Pages / Cloud Sync) va do‘kon ma’lumotlari</p>
      </header>

      <div class="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        <!-- Cloud Sync Card -->
        <section class="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-4">
          <div class="flex items-center justify-between gap-2">
            <h2 class="font-headline text-title-lg text-light-on-surface">Barcha telefonlar uchun Cloud Sync</h2>
            <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full ${mb.cls} font-label text-label-sm">
              <span class="w-2 h-2 rounded-full ${mb.dot}"></span>
              ${mb.label}
            </span>
          </div>

          <p class="font-body text-body-md text-light-on-surface-variant">
            GitHub Pages statik sayt bo‘lgani uchun har bir mijoz telefoni va omborchi kompyuteri o‘rtasida buyurtmalar real vaqtda almashinishi uchun bepul <strong>Firebase Realtime Database</strong> manzilini ulang:
          </p>

          <form id="firebase-form" class="flex flex-col gap-3">
            <label class="flex flex-col gap-1.5">
              <span class="font-title text-title-sm text-light-on-surface">Firebase Realtime Database URL</span>
              <input id="fb-url-input" type="url" value="${U.escapeHtml(fbVal)}" placeholder="https://dom-stroy-default-rtdb.firebaseio.com" class="w-full min-h-11 px-3.5 py-2 rounded-md bg-light-surface-container-low border border-light-outline-variant text-body-md">
            </label>
            <div class="flex flex-wrap gap-2">
              <button type="submit" class="min-h-11 px-4 py-2 rounded-md bg-light-primary text-light-on-primary font-label text-label-md">Saqlash va ulash</button>
              ${fbVal ? `<button id="fb-clear-btn" type="button" class="min-h-11 px-4 py-2 rounded-md bg-light-surface-container-low border border-light-outline-variant font-label text-label-md">Uzish</button>` : ""}
            </div>
          </form>

          <div class="bg-light-surface-container-low rounded-md p-3.5 text-body-sm text-light-on-surface flex flex-col gap-1.5">
            <strong>GitHub’da doimiy saqlash uchun (1 marta):</strong>
            <span><code>js/config.js</code> faylidagi <code>firebaseDbUrl</code> ga quyidagini qo‘ying:</span>
            <pre class="bg-light-inverse-surface text-light-inverse-on-surface p-2.5 rounded-sm text-[11px] overflow-x-auto">${U.escapeHtml(cfgSnippet)}</pre>
          </div>
        </section>

        <!-- Store Info + Backup -->
        <div class="flex flex-col gap-6">
          <section class="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-4">
            <h2 class="font-headline text-title-lg text-light-on-surface">Do‘kon va QR manzili</h2>
            <form id="store-settings-form" class="flex flex-col gap-3">
              <label class="flex flex-col gap-1.5">
                <span class="font-title text-title-sm">Do‘kon nomi</span>
                <input id="set-store-name" type="text" value="${U.escapeHtml(state.settings.storeName)}" class="w-full min-h-11 px-3.5 py-2 rounded-md bg-light-surface-container-low border border-light-outline-variant text-body-md">
              </label>
              <label class="flex flex-col gap-1.5">
                <span class="font-title text-title-sm">Kassadan olish xabari</span>
                <input id="set-pickup-note" type="text" value="${U.escapeHtml(state.settings.pickupNote)}" class="w-full min-h-11 px-3.5 py-2 rounded-md bg-light-surface-container-low border border-light-outline-variant text-body-md">
              </label>
              <label class="flex flex-col gap-1.5">
                <span class="font-title text-title-sm">QR kodlar uchun asosiy URL (ixtiyoriy)</span>
                <input id="set-public-url" type="url" value="${U.escapeHtml(state.settings.publicBaseUrl || "")}" placeholder="${U.escapeHtml(getBaseUrlForQr({ settings: {} }))}" class="w-full min-h-11 px-3.5 py-2 rounded-md bg-light-surface-container-low border border-light-outline-variant text-body-md">
              </label>
              <button type="submit" class="self-start min-h-11 px-5 py-2 rounded-md bg-light-inverse-surface text-light-inverse-on-surface font-label text-label-md">Saqlash</button>
            </form>
          </section>

          <section class="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-3">
            <h2 class="font-headline text-title-lg text-light-on-surface">Zaxira nusxa (Backup)</h2>
            <div class="flex flex-wrap gap-2.5">
              <button id="export-json-btn" type="button" class="min-h-10 px-4 py-2 rounded-sm bg-light-surface-container-low border border-light-outline-variant font-label text-label-md">JSON yuklab olish</button>
              <label class="min-h-10 px-4 py-2 rounded-sm bg-light-surface-container-low border border-light-outline-variant font-label text-label-md cursor-pointer inline-flex items-center">
                JSON yuklash
                <input id="import-json-input" type="file" accept="application/json" class="hidden">
              </label>
            </div>
          </section>
        </div>
      </div>
    `;
  }

  function openProductModal(product) {
    const isEdit = Boolean(product);
    const p = product || {
      id: "",
      sectionId: productSectionFilter !== "all" ? productSectionFilter : "01",
      subcategory: "Kraska",
      brand: "",
      name: "",
      shortDesc: "",
      description: "",
      price: "",
      stockStatus: "in_stock",
      image: "assets/images/paint-bucket-10l.png"
    };

    modalRoot.classList.remove("hidden");
    modalRoot.innerHTML = `
      <div class="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl max-w-lg w-full p-6 shadow-2xl flex flex-col gap-4 my-6">
        <div class="flex items-center justify-between">
          <h2 class="font-headline text-headline-md text-light-on-surface">${isEdit ? "Mahsulotni tahrirlash" : "Yangi mahsulot qo‘shish"}</h2>
          <button id="close-prod-modal" type="button" class="p-1.5 rounded-full hover:bg-light-surface-container-low">
            <span class="material-symbols-outlined">close</span>
          </button>
        </div>

        <form id="prod-modal-form" class="flex flex-col gap-3.5">
          <!-- Easy Photo Upload -->
          <div class="flex items-center gap-4 p-3 rounded-md bg-light-surface-container-low border border-light-outline-variant">
            <img id="prod-img-preview" src="${U.escapeHtml(p.image)}" alt="Surat" class="w-20 h-20 rounded-md object-cover bg-white border border-light-outline-variant shrink-0">
            <div class="flex-1 flex flex-col gap-2">
              <label class="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-sm bg-light-primary text-light-on-primary font-label text-label-md cursor-pointer w-fit">
                <span class="material-symbols-outlined text-[18px]">photo_camera</span>
                <span>Surat tanlash</span>
                <input id="prod-file-input" type="file" accept="image/*" class="hidden">
              </label>
              <input id="prod-img-url" type="text" value="${U.escapeHtml(p.image)}" placeholder="Yoki rasm havolasi (URL)" class="w-full px-3 py-1.5 rounded-sm bg-light-surface-container-lowest border border-light-outline-variant text-body-sm">
            </div>
          </div>

          <div class="grid grid-cols-2 gap-3">
            <label class="flex flex-col gap-1">
              <span class="font-title text-title-sm">Bo‘lim (QR)</span>
              <select id="prod-section" class="rounded-md bg-light-surface-container-low border border-light-outline-variant text-body-md">
                ${store.state.sections.map((s) => `<option value="${U.escapeHtml(s.id)}" ${p.sectionId === s.id ? "selected" : ""}>${U.escapeHtml(s.name)}</option>`).join("")}
              </select>
            </label>
            <label class="flex flex-col gap-1">
              <span class="font-title text-title-sm">Ichki kategoriya</span>
              <input id="prod-subcat" type="text" value="${U.escapeHtml(p.subcategory)}" placeholder="Kraska / Shpaklyovka" list="subcat-suggestions" class="rounded-md bg-light-surface-container-low border border-light-outline-variant text-body-md">
              <datalist id="subcat-suggestions">
                <option value="Kraska">
                <option value="Shpaklyovka">
              </datalist>
            </label>
          </div>

          <div class="grid grid-cols-2 gap-3">
            <label class="flex flex-col gap-1">
              <span class="font-title text-title-sm">Brend</span>
              <input id="prod-brand" type="text" required value="${U.escapeHtml(p.brand)}" placeholder="Marshall, Knauf..." class="rounded-md bg-light-surface-container-low border border-light-outline-variant text-body-md">
            </label>
            <label class="flex flex-col gap-1">
              <span class="font-title text-title-sm">Narxi (so‘m)</span>
              <input id="prod-price" type="number" min="0" step="500" required value="${U.escapeHtml(p.price)}" placeholder="285000" class="rounded-md bg-light-surface-container-low border border-light-outline-variant text-body-md tabular-nums">
            </label>
          </div>

          <label class="flex flex-col gap-1">
            <span class="font-title text-title-sm">Mahsulot nomi</span>
            <input id="prod-name" type="text" required value="${U.escapeHtml(p.name)}" placeholder="Masalan: Marshall Interior Bo‘yoq 10 L" class="rounded-md bg-light-surface-container-low border border-light-outline-variant text-body-md">
          </label>

          <label class="flex flex-col gap-1">
            <span class="font-title text-title-sm">Qisqa tavsif</span>
            <input id="prod-short" type="text" value="${U.escapeHtml(p.shortDesc)}" placeholder="Ichki devorlar uchun bo‘yoq" class="rounded-md bg-light-surface-container-low border border-light-outline-variant text-body-md">
          </label>

          <label class="flex flex-col gap-1">
            <span class="font-title text-title-sm">Holati</span>
            <select id="prod-stock" class="rounded-md bg-light-surface-container-low border border-light-outline-variant text-body-md">
              <option value="in_stock" ${p.stockStatus === "in_stock" ? "selected" : ""}>Mavjud</option>
              <option value="low_stock" ${p.stockStatus === "low_stock" ? "selected" : ""}>Kam qoldi</option>
              <option value="out_of_stock" ${p.stockStatus === "out_of_stock" ? "selected" : ""}>Mavjud emas</option>
            </select>
          </label>

          <div class="flex items-center justify-end gap-2.5 pt-2">
            <button id="cancel-prod-modal" type="button" class="min-h-11 px-4 py-2 rounded-md bg-light-surface-container-low font-label text-label-md">Bekor qilish</button>
            <button type="submit" class="min-h-11 px-5 py-2 rounded-md bg-light-primary text-light-on-primary font-label text-label-lg">Saqlash</button>
          </div>
        </form>
      </div>
    `;

    const closeModal = () => {
      modalRoot.classList.add("hidden");
      modalRoot.innerHTML = "";
    };
    document.getElementById("close-prod-modal").addEventListener("click", closeModal);
    document.getElementById("cancel-prod-modal").addEventListener("click", closeModal);

    const preview = document.getElementById("prod-img-preview");
    const imgInput = document.getElementById("prod-img-url");
    document.getElementById("prod-file-input").addEventListener("change", async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      try {
        const compressed = await U.compressImageFile(file, 640, 0.8);
        imgInput.value = compressed;
        preview.src = compressed;
        showToast("Rasm siqildi va tayyorlandi");
      } catch (err) {
        showToast("Rasm yuklashda xatolik");
      }
    });
    imgInput.addEventListener("input", () => {
      if (imgInput.value.trim()) preview.src = imgInput.value.trim();
    });

    document.getElementById("prod-modal-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      await store.saveProduct({
        id: p.id || undefined,
        sectionId: document.getElementById("prod-section").value,
        subcategory: document.getElementById("prod-subcat").value,
        brand: document.getElementById("prod-brand").value,
        name: document.getElementById("prod-name").value,
        shortDesc: document.getElementById("prod-short").value,
        description: document.getElementById("prod-short").value,
        price: document.getElementById("prod-price").value,
        stockStatus: document.getElementById("prod-stock").value,
        image: imgInput.value.trim() || "assets/images/paint-bucket-10l.png"
      });
      closeModal();
      showToast(isEdit ? "Mahsulot yangilandi" : "Yangi mahsulot qo‘shildi");
    });
  }

  function downloadQrPosterPng(state, sectionId) {
    const sec = state.sections.find((s) => s.id === sectionId);
    if (!sec) return;
    const url = buildQrLink(state, sec.id);
    const qrCanvas = document.createElement("canvas");
    QR.toCanvas(qrCanvas, url, { scale: 12, margin: 2 });

    const poster = document.createElement("canvas");
    poster.width = 720;
    poster.height = 900;
    const ctx = poster.getContext("2d");

    ctx.fillStyle = "#F6EEDC";
    ctx.fillRect(0, 0, poster.width, poster.height);

    ctx.fillStyle = "#292929";
    ctx.fillRect(0, 0, poster.width, 160);
    ctx.fillStyle = "#FF9B3D";
    ctx.font = "bold 44px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(state.settings.storeName || "DOM STROY", 360, 74);
    ctx.fillStyle = "#F6EEDC";
    ctx.font = "600 24px sans-serif";
    ctx.fillText(sec.name, 360, 124);

    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(110, 210, 500, 500);
    ctx.drawImage(qrCanvas, 130, 230, 460, 460);

    ctx.fillStyle = "#202020";
    ctx.font = "bold 28px sans-serif";
    ctx.fillText("Buyurtma uchun QR kodni skanerlang", 360, 780);
    ctx.fillStyle = "#666666";
    ctx.font = "20px sans-serif";
    ctx.fillText(`${sec.code} · Kassadan olish`, 360, 825);

    const a = document.createElement("a");
    a.href = poster.toDataURL("image/png");
    a.download = `dom-stroy-qr-${sec.id}.png`;
    a.click();
  }

  function render() {
    const state = store.state;
    const orders = state.orders || [];
    const counts = {
      accepted: orders.filter((o) => o.status === "accepted").length,
      preparing: orders.filter((o) => o.status === "preparing").length,
      ready: orders.filter((o) => o.status === "ready").length,
      completed: orders.filter((o) => o.status === "completed").length
    };

    const activeFocusId = document.activeElement ? document.activeElement.id : "";

    let mainHtml = "";
    if (activeTab === "orders") mainHtml = renderOrdersTab(state, counts);
    else if (activeTab === "products") mainHtml = renderProductsTab(state);
    else if (activeTab === "categories") mainHtml = renderCategoriesTab(state);
    else if (activeTab === "settings") mainHtml = renderSettingsTab(state);

    root.innerHTML = `
      ${renderSidebar(state, counts)}
      <main class="flex-1 p-4 sm:p-6 lg:p-8 flex flex-col gap-6 min-w-0">
        ${mainHtml}
      </main>
    `;
    document.querySelectorAll(".admin-logout-action").forEach((btn) => {
      btn.addEventListener("click", () => {
        sessionStorage.removeItem("dom_stroy_admin_auth_v1");
        location.reload();
      });
    });

    // Bind navigation
    const mobBtn = document.getElementById("toggle-mobile-menu");
    if (mobBtn) {
      mobBtn.addEventListener("click", () => {
        mobileMenuOpen = !mobileMenuOpen;
        render();
      });
    }
    document.querySelectorAll(".nav-tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeTab = btn.dataset.nav;
        mobileMenuOpen = false;
        render();
      });
    });

    // Bind Orders events
    const soundBtn = document.getElementById("toggle-sound-btn");
    if (soundBtn) {
      soundBtn.addEventListener("click", () => {
        soundEnabled = !soundEnabled;
        render();
      });
    }
    const oSearch = document.getElementById("order-search-input");
    if (oSearch) {
      if (activeFocusId === "order-search-input") {
        oSearch.focus();
        oSearch.setSelectionRange(orderSearch.length, orderSearch.length);
      }
      oSearch.addEventListener("input", (e) => {
        orderSearch = e.target.value;
        render();
      });
    }
    document.querySelectorAll(".order-filter-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        orderStatusFilter = btn.dataset.orderFilter;
        render();
      });
    });
    document.querySelectorAll(".order-action-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const orderId = btn.dataset.orderId;
        const nextStatus = btn.dataset.action;
        await store.updateOrder(orderId, { status: nextStatus });
        const msg =
          nextStatus === "preparing"
            ? "Buyurtma tayyorlashga olindi"
            : nextStatus === "ready"
              ? "Buyurtma tayyor — mijozga xabar berildi ✓"
              : "Buyurtma topshirildi ✓";
        showToast(msg);
      });
    });


    // Bind Products events
    const addProdBtn = document.getElementById("add-product-btn");
    if (addProdBtn) addProdBtn.addEventListener("click", () => openProductModal(null));
    document.querySelectorAll(".psec-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        productSectionFilter = btn.dataset.psec;
        render();
      });
    });
    const pSearch = document.getElementById("product-admin-search");
    if (pSearch) {
      if (activeFocusId === "product-admin-search") {
        pSearch.focus();
        pSearch.setSelectionRange(productSearch.length, productSearch.length);
      }
      pSearch.addEventListener("input", (e) => {
        productSearch = e.target.value;
        render();
      });
    }
    document.querySelectorAll(".quick-stock-sel").forEach((sel) => {
      sel.addEventListener("change", async () => {
        const prod = store.state.products.find((p) => p.id === sel.dataset.quickStock);
        if (!prod) return;
        await store.saveProduct({ ...prod, stockStatus: sel.value });
        showToast("Holat yangilandi");
      });
    });
    document.querySelectorAll(".edit-prod-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const prod = store.state.products.find((p) => p.id === btn.dataset.editProd);
        if (prod) openProductModal(prod);
      });
    });
    document.querySelectorAll(".del-prod-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!confirm("Ushbu mahsulotni o‘chirishni tasdiqlaysizmi?")) return;
        await store.deleteProduct(btn.dataset.delProd);
        showToast("Mahsulot o‘chirildi");
      });
    });

    // Bind Categories & QR events
    const printBtn = document.getElementById("print-all-qr-btn");
    if (printBtn) printBtn.addEventListener("click", () => window.print());
    document.querySelectorAll(".copy-qr-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        await navigator.clipboard.writeText(btn.dataset.copyQr);
        showToast("Havola nusxalandi");
      });
    });
    document.querySelectorAll(".dl-qr-btn").forEach((btn) => {
      btn.addEventListener("click", () => downloadQrPosterPng(store.state, btn.dataset.dlQr));
    });

    // Bind Settings events
    const fbForm = document.getElementById("firebase-form");
    if (fbForm) {
      fbForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const url = document.getElementById("fb-url-input").value.trim();
        try {
          await store.setFirebaseUrl(url);
          showToast(store.mode === "firebase" ? "Firebase ulandi ✓" : "Rejim yangilandi");
        } catch (err) {
          showToast("Firebase URL ga ulanib bo‘lmadi");
        }
      });
    }
    const fbClear = document.getElementById("fb-clear-btn");
    if (fbClear) {
      fbClear.addEventListener("click", async () => {
        await store.setFirebaseUrl("");
        showToast("Cloud Sync uzildi");
      });
    }
    const stForm = document.getElementById("store-settings-form");
    if (stForm) {
      stForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        await store.saveSettings({
          storeName: document.getElementById("set-store-name").value.trim() || "DOM STROY",
          pickupNote: document.getElementById("set-pickup-note").value.trim(),
          publicBaseUrl: document.getElementById("set-public-url").value.trim()
        });
        showToast("Sozlamalar saqlandi ✓");
      });
    }
    const expBtn = document.getElementById("export-json-btn");
    if (expBtn) {
      expBtn.addEventListener("click", () => {
        const blob = new Blob([JSON.stringify(store.state, null, 2)], { type: "application/json" });
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = `dom-stroy-backup-${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
      });
    }
    const impInput = document.getElementById("import-json-input");
    if (impInput) {
      impInput.addEventListener("change", async (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        const txt = await file.text();
        await store.importFullState(JSON.parse(txt));
        showToast("Ma’lumotlar tiklandi ✓");
      });
    }
  }

  async function firebaseAdminLogin(email, password) {
    const cfg = window.DOM_STROY_CONFIG || {};
    if (!cfg.firebaseApiKey || !cfg.adminUid) throw new Error("Firebase sozlamalari to‘liq emas.");
    const response = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(cfg.firebaseApiKey)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password, returnSecureToken: true })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error?.message === "INVALID_LOGIN_CREDENTIALS"
      ? "Email yoki parol noto‘g‘ri." : "Kirish amalga oshmadi. Ma’lumotlarni tekshiring.");
    if (data.localId !== cfg.adminUid) throw new Error("Bu hisobga DOM STROY admin huquqi berilmagan.");
    const session = { idToken: data.idToken, refreshToken: data.refreshToken, expiresIn: data.expiresIn };
    sessionStorage.setItem("dom_stroy_admin_auth_v1", JSON.stringify(session));
    return session;
  }

  function renderLogin(errorText = "") {
    root.innerHTML = `
      <div class="min-h-[100dvh] w-full flex items-center justify-center p-5 bg-light-surface">
        <form id="admin-login-form" class="w-full max-w-md ds-card rounded-2xl p-6 sm:p-8 flex flex-col gap-5 shadow-[0_12px_36px_rgba(32,32,32,0.08)]">
          <div class="flex items-center gap-3">
            <div class="w-11 h-11 rounded-xl bg-brand-orange flex items-center justify-center shrink-0 shadow-[0_3px_10px_rgba(255,155,61,0.3)]">
              <svg viewBox="0 0 24 24" class="w-6 h-6 text-light-on-primary fill-current" aria-hidden="true">
                <path d="M12 3L2 11h3v9h6v-6h2v6h6v-9h3L12 3zm0 2.6L17 9.6V18h-2v-6H9v6H7V9.6l5-4z"></path>
              </svg>
            </div>
            <div>
              <h1 class="font-headline text-headline-md text-light-on-surface">DOM STROY</h1>
              <p class="text-light-on-surface-variant text-sm">Sotuvchi va ombor paneliga kirish</p>
            </div>
          </div>
          <label class="flex flex-col gap-1.5"><span class="font-label text-sm text-light-on-surface">Admin email</span>
            <input id="admin-login-email" type="email" autocomplete="username" required class="w-full min-h-12 px-3.5 rounded-xl border border-light-outline-variant bg-light-surface-container-low/70 focus:bg-light-surface-container-lowest focus:border-brand-orange focus:ring-1 focus:ring-brand-orange" placeholder="admin@example.com">
          </label>
          <label class="flex flex-col gap-1.5"><span class="font-label text-sm text-light-on-surface">Parol</span>
            <input id="admin-login-password" type="password" autocomplete="current-password" required class="w-full min-h-12 px-3.5 rounded-xl border border-light-outline-variant bg-light-surface-container-low/70 focus:bg-light-surface-container-lowest focus:border-brand-orange focus:ring-1 focus:ring-brand-orange" placeholder="Parolingiz">
          </label>
          ${errorText ? `<p class="text-light-error text-sm font-medium" role="alert">${U.escapeHtml(errorText)}</p>` : ""}
          <button id="admin-login-submit" type="submit" class="min-h-12 rounded-xl bg-brand-orange text-light-on-primary font-label font-semibold shadow-[0_4px_14px_rgba(255,155,61,0.3)] active:scale-[0.99] transition-transform">Kirish</button>
          <p class="text-xs text-light-on-surface-variant">Faqat ruxsat berilgan administrator kira oladi.</p>
        </form>
      </div>`;
    const form = document.getElementById("admin-login-form");
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const button = document.getElementById("admin-login-submit");
      button.disabled = true; button.textContent = "Tekshirilmoqda…";
      try {
        const session = await firebaseAdminLogin(
          document.getElementById("admin-login-email").value.trim(),
          document.getElementById("admin-login-password").value
        );
        await startAdmin(session);
      } catch (error) {
        sessionStorage.removeItem("dom_stroy_admin_auth_v1");
        renderLogin(error.message || "Kirishda xatolik yuz berdi.");
      }
    });
  }

  async function startAdmin(session) {
    store.setAuthSession(session);
    const state = await store.init(session);
    knownOrderIds = new Set((state.orders || []).map((o) => o.id));
    initialized = true;
    render();
  }

  store.onChange((state) => {
    const incomingNew = (state.orders || []).filter((o) => o.status === "accepted" && !knownOrderIds.has(o.id));
    if (initialized && incomingNew.length > 0) {
      playChime();
      showToast(`Yangi buyurtma №${incomingNew[0].orderNumber}!`);
    }
    knownOrderIds = new Set((state.orders || []).map((o) => o.id));
    if (initialized) render();
  });

  (async () => {
    let saved = null;
    try { saved = JSON.parse(sessionStorage.getItem("dom_stroy_admin_auth_v1") || "null"); } catch (_) {}
    if (saved?.idToken && saved?.refreshToken) {
      try { await startAdmin(saved); return; }
      catch (_) { sessionStorage.removeItem("dom_stroy_admin_auth_v1"); }
    }
    renderLogin();
  })();
})();
