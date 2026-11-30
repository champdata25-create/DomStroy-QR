/**
 * DOM STROY — Customer QR Ordering App
 */
(function () {
  const store = window.domStroyStore;
  const U = window.DOM_STROY_UTILS;
  const app = document.getElementById("app");
  const toastEl = document.getElementById("toast");
  const toastTextEl = document.getElementById("toast-text");

  let toastTimer = null;
  let searchQuery = "";
  let activeSubfilter = "Barchasi";
  let detailQty = 1;
  let isSubmitting = false;

  const CUSTOMER_PROFILE_KEY = "dom_stroy_customer_profile_v1";

  function showToast(msg) {
    toastTextEl.textContent = msg;
    toastEl.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.add("hidden"), 2000);
  }

  function getUrlSectionParam() {
    const p = new URLSearchParams(window.location.search);
    return (p.get("bolim") || p.get("section") || "").trim();
  }

  function parseRoute() {
    const hash = window.location.hash || "";
    if (hash.startsWith("#product/")) {
      return { view: "product", id: decodeURIComponent(hash.slice(9)) };
    }
    if (hash === "#cart") return { view: "cart" };
    if (hash === "#checkout") return { view: "checkout" };
    if (hash.startsWith("#status")) {
      const id = hash.includes("/") ? decodeURIComponent(hash.split("/")[1]) : "";
      return { view: "status", id };
    }
    if (hash === "#sections") return { view: "sections" };

    const urlSec = getUrlSectionParam();
    if (urlSec) {
      U.setActiveSectionId(urlSec);
      return { view: "catalog", sectionId: urlSec };
    }
    const savedSec = U.getActiveSectionId();
    if (savedSec) {
      return { view: "catalog", sectionId: savedSec };
    }
    return { view: "sections" };
  }

  function go(hash, replace = false) {
    if (document.activeElement && typeof document.activeElement.blur === "function") {
      document.activeElement.blur();
    }
    if (replace) {
      window.location.replace(hash);
    } else {
      window.location.hash = hash;
    }
  }

  function getCartCount() {
    return U.getCart().reduce((sum, it) => sum + it.qty, 0);
  }

  function getCartQtyMap() {
    const map = {};
    for (const it of U.getCart()) {
      map[it.productId] = (map[it.productId] || 0) + it.qty;
    }
    return map;
  }

  function addToCart(product, qty = 1) {
    if (!product || product.stockStatus === "out_of_stock") return;
    const cart = U.getCart();
    const existing = cart.find((c) => c.productId === product.id);
    if (existing) {
      existing.qty += qty;
      existing.price = product.price;
      existing.name = product.name;
      existing.image = product.image;
    } else {
      cart.push({
        productId: product.id,
        name: product.name,
        price: product.price,
        qty,
        image: product.image
      });
    }
    U.setCart(cart);
    updateCartBadgesOnly();
  }

  function updateCartBadgesOnly() {
    const count = getCartCount();
    ["header-cart-badge", "nav-cart-badge", "detail-cart-badge", "desktop-cart-badge"].forEach((id) => {
      const el = document.getElementById(id);
      if (!el) return;
      const span = el.querySelector("span") || el;
      span.textContent = count;
      el.classList.toggle("hidden", count === 0);
    });
  }

  function stockBadgeInfo(status) {
    if (status === "low_stock") {
      return { label: "Kam qoldi", dot: "bg-warning", text: "text-on-warning-container", pillBg: "bg-warning-container" };
    }
    if (status === "out_of_stock") {
      return { label: "Mavjud emas", dot: "bg-light-error", text: "text-light-on-error-container", pillBg: "bg-light-error-container" };
    }
    return { label: "Mavjud", dot: "bg-success", text: "text-on-success-container", pillBg: "bg-success-container" };
  }

  function renderBrandMark(sizeCls = "w-9 h-9") {
    return `
      <div class="${sizeCls} rounded-xl bg-brand-orange flex items-center justify-center shrink-0 shadow-[0_3px_10px_rgba(255,155,61,0.32)]">
        <svg viewBox="0 0 24 24" class="w-5 h-5 text-light-on-primary fill-current" aria-hidden="true">
          <path d="M12 3L2 11h3v9h6v-6h2v6h6v-9h3L12 3zm0 2.6L17 9.6V18h-2v-6H9v6H7V9.6l5-4z"></path>
        </svg>
      </div>
    `;
  }

  function renderDesktopNav(activeTab) {
    const count = getCartCount();
    const activeSec = U.getActiveSectionId();
    const catalogHref = activeSec ? "#catalog" : "#sections";
    const tabs = [
      { id: "catalog", href: catalogHref, icon: "inventory_2", label: "Katalog" },
      { id: "cart", href: "#cart", icon: "shopping_bag", label: "Savat", badge: count },
      { id: "status", href: "#status", icon: "receipt_long", label: "Buyurtmalar" }
    ];

    return `
      <nav aria-label="Yuqori navigatsiya" class="hidden md:flex items-center gap-1.5 bg-light-surface-container-low/80 border border-light-outline-variant/60 rounded-xl p-1">
        ${tabs.map((tab) => {
          const isAct = activeTab === tab.id;
          const cls = isAct
            ? "bg-brand-orange text-light-on-primary font-semibold shadow-sm"
            : "text-light-on-surface-variant hover:text-light-on-surface hover:bg-light-surface-container-lowest/70 font-medium";
          return `
            <a href="${tab.href}" class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg font-label text-label-md whitespace-nowrap transition-all ${cls}">
              <span class="material-symbols-outlined text-[18px]" ${isAct ? "style=\"font-variation-settings: 'FILL' 1;\"" : ""} aria-hidden="true">${tab.icon}</span>
              <span>${tab.label}</span>
              ${tab.id === "cart" ? `<span id="desktop-cart-badge" class="${count === 0 ? "hidden" : ""} inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-light-inverse-surface text-light-inverse-on-surface text-[11px] font-bold tabular-nums">${count}</span>` : ""}
            </a>
          `;
        }).join("")}
      </nav>
    `;
  }

  function renderAdminLinkBtn() {
    return `
      <a href="admin.html" class="inline-flex items-center gap-1.5 h-10 px-3 sm:px-3.5 rounded-xl bg-light-inverse-surface text-light-inverse-on-surface font-label text-label-sm sm:text-label-md font-medium whitespace-nowrap shrink-0 shadow-sm hover:opacity-90 transition-opacity" title="Sotuvchi va Ombor paneliga o‘tish">
        <span class="material-symbols-outlined text-[18px] text-brand-orange" aria-hidden="true">admin_panel_settings</span>
        <span class="hidden sm:inline">Sotuvchi paneli</span>
        <span class="sm:hidden">Admin</span>
      </a>
    `;
  }

  function renderBottomNav(activeTab) {
    const count = getCartCount();
    const activeSec = U.getActiveSectionId();
    const catalogHref = activeSec ? "#catalog" : "#sections";

    const tabs = [
      { id: "catalog", href: catalogHref, icon: "inventory_2", label: "Katalog" },
      { id: "cart", href: "#cart", icon: "shopping_bag", label: "Savat", badge: count },
      { id: "status", href: "#status", icon: "receipt_long", label: "Buyurtmalar" }
    ];

    return `
      <nav aria-label="Asosiy navigatsiya" class="md:hidden fixed bottom-3 inset-x-3 z-30 max-w-[406px] mx-auto ds-safe-bottom">
        <div class="bg-light-inverse-surface/95 backdrop-blur-md rounded-2xl p-1.5 grid grid-cols-3 gap-1.5 items-stretch shadow-[0_12px_32px_rgba(32,32,32,0.28)] border border-white/10">
          ${tabs.map((tab) => {
            const isAct = activeTab === tab.id;
            const tabCls = isAct
              ? "bg-brand-orange text-light-on-primary shadow-[0_4px_12px_rgba(255,155,61,0.34)] font-semibold"
              : "text-light-inverse-on-surface/75 hover:text-light-inverse-on-surface hover:bg-white/5 font-medium";
            const badgeCls = isAct
              ? "bg-light-inverse-surface text-light-inverse-on-surface"
              : "bg-brand-orange text-light-on-primary";

            return `
              <a href="${tab.href}" class="relative min-h-[54px] px-2 py-2 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-all duration-150 active:scale-[0.97] ${tabCls}">
                <span class="material-symbols-outlined text-[22px]" ${isAct ? "style=\"font-variation-settings: 'FILL' 1;\"" : ""} aria-hidden="true">${tab.icon}</span>
                ${tab.id === "cart" ? `
                  <span id="nav-cart-badge" class="${count === 0 ? "hidden" : ""} absolute top-1.5 right-3 inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full font-label text-[11px] font-bold tabular-nums leading-none ${badgeCls}">${count}</span>
                ` : ""}
                <span class="font-label text-[12px] leading-tight whitespace-nowrap">${tab.label}</span>
              </a>
            `;
          }).join("")}
        </div>
      </nav>
    `;
  }

  function renderSectionsLanding(state) {
    const sections = state.sections || [];
    app.innerHTML = `
      <div class="min-h-[100dvh] w-full bg-light-surface flex flex-col">
        <header class="sticky top-0 z-30 bg-light-surface/95 backdrop-blur-md border-b border-light-outline-variant/50">
          <div class="max-w-5xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3">
            <div class="flex items-center gap-3 min-w-0">
              ${renderBrandMark("w-10 h-10")}
              <div class="min-w-0">
                <div class="font-headline text-headline-md text-light-on-surface leading-none truncate">${U.escapeHtml(state.settings.storeName)}</div>
                <div class="font-label text-[11px] tracking-wider text-light-on-surface-variant mt-1 truncate">${U.escapeHtml(state.settings.storeSubtitle)}</div>
              </div>
            </div>
            <div class="flex items-center gap-2 shrink-0">
              ${renderDesktopNav("")}
              ${renderAdminLinkBtn()}
            </div>
          </div>
        </header>

        <main class="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 py-6 flex flex-col justify-between gap-6">
          <div class="flex flex-col gap-6">
            <section class="ds-card-dark rounded-2xl p-6 sm:p-8 flex flex-col gap-2.5">
              <span class="inline-flex w-fit items-center gap-1.5 px-2.5 py-1 rounded-full bg-brand-orange/20 text-brand-orange font-label text-[11px] font-semibold uppercase tracking-wider">
                <span class="material-symbols-outlined text-[15px]" aria-hidden="true">qr_code_scanner</span>
                QR Tezkor Buyurtma
              </span>
              <h1 class="font-headline text-display-lg-mobile sm:text-display-lg text-light-inverse-on-surface leading-tight mt-1">Bo‘limni tanlang</h1>
              <p class="font-body text-body-md sm:text-body-lg text-light-inverse-on-surface/75 leading-relaxed max-w-2xl">Do‘kondagi bo‘lim QR kodini skanerlaganda mijoz to‘g‘ridan-to‘g‘ri o‘sha bo‘lim katalogiga kiradi.</p>
            </section>

            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
              ${sections.map((sec) => {
                const count = state.products.filter((p) => p.sectionId === sec.id).length;
                return `
                  <a href="?bolim=${encodeURIComponent(sec.id)}" class="ds-card rounded-2xl p-5 flex items-center justify-between gap-4 hover:border-brand-orange/70 active:scale-[0.99] transition-all">
                    <div class="flex flex-col gap-1 min-w-0">
                      <span class="inline-flex w-fit px-2.5 py-0.5 rounded-full bg-light-primary-container text-light-on-primary-container font-mono text-[11px] font-semibold whitespace-nowrap">${U.escapeHtml(sec.code)}</span>
                      <span class="font-headline text-headline-md text-light-on-surface mt-1 leading-snug">${U.escapeHtml(sec.name)}</span>
                      <span class="font-body text-body-sm text-light-on-surface-variant">${count} ta mahsulot</span>
                    </div>
                    <span class="w-11 h-11 rounded-xl bg-brand-orange text-light-on-primary inline-flex items-center justify-center shrink-0 shadow-[0_3px_10px_rgba(255,155,61,0.3)]">
                      <span class="material-symbols-outlined text-[22px]" aria-hidden="true">arrow_forward</span>
                    </span>
                  </a>
                `;
              }).join("")}
            </div>
          </div>

          <footer class="text-center text-body-sm text-light-on-surface-variant py-2">
            Kassadan olish · To‘lov kassada
          </footer>
        </main>
      </div>
    `;
  }

  function renderCatalog(state, sectionId) {
    const sections = state.sections || [];
    const section = sections.find((s) => s.id === sectionId) || sections[0];
    if (!section) {
      renderSectionsLanding(state);
      return;
    }
    U.setActiveSectionId(section.id);

    const sectionProducts = (state.products || []).filter((p) => p.sectionId === section.id);
    const subcats = Array.isArray(section.subcategories) && section.subcategories.length
      ? section.subcategories
      : Array.from(new Set(sectionProducts.map((p) => p.subcategory).filter(Boolean)));

    if (activeSubfilter !== "Barchasi" && !subcats.includes(activeSubfilter)) {
      activeSubfilter = "Barchasi";
    }

    const q = searchQuery.trim().toLowerCase();
    const filtered = sectionProducts.filter((p) => {
      const matchSub = activeSubfilter === "Barchasi" || p.subcategory === activeSubfilter;
      const matchQ = !q ||
        p.name.toLowerCase().includes(q) ||
        (p.brand || "").toLowerCase().includes(q) ||
        (p.shortDesc || "").toLowerCase().includes(q);
      return matchSub && matchQ;
    });

    const cartCount = getCartCount();
    const qtyMap = getCartQtyMap();
    const activeSearchFocused = document.activeElement && document.activeElement.id === "product-search";

    app.innerHTML = `
      <div class="min-h-[100dvh] w-full bg-light-surface flex flex-col pb-28 md:pb-10">
        <header class="sticky top-0 z-30 bg-light-surface/95 backdrop-blur-md border-b border-light-outline-variant/50">
          <div class="max-w-6xl mx-auto px-4 sm:px-6 pt-3.5 pb-3 flex flex-col gap-3">
            <div class="flex items-center justify-between gap-3">
              <div class="flex items-center gap-2.5 min-w-0">
                <a href="#sections" class="flex items-center gap-2.5 min-w-0 group" title="Barcha bo‘limlar">
                  ${renderBrandMark("w-9 h-9")}
                  <span class="font-headline text-title-lg text-light-on-surface tracking-tight truncate">${U.escapeHtml(state.settings.storeName || "DOM STROY")}</span>
                </a>
                <a href="#sections" title="Bo‘limni almashtirish" class="px-2.5 py-0.5 rounded-full bg-light-primary-container border border-brand-orange/40 text-light-on-primary-container font-mono text-[11px] font-semibold whitespace-nowrap shrink-0 hover:bg-brand-orange/30 transition-colors">${U.escapeHtml(section.code)}</a>
              </div>

              <div class="flex items-center gap-2 shrink-0">
                ${renderDesktopNav("catalog")}
                ${renderAdminLinkBtn()}
                <a href="#cart" aria-label="Savat" class="md:hidden relative inline-flex items-center justify-center w-10 h-10 rounded-xl ds-card text-light-on-surface shrink-0 hover:border-brand-orange/60 transition-colors">
                  <span class="material-symbols-outlined text-[20px]" aria-hidden="true">shopping_bag</span>
                  <span id="header-cart-badge" role="status" class="${cartCount === 0 ? "hidden" : ""} absolute -top-1.5 -right-1.5 inline-flex items-center justify-center min-w-[20px] h-[20px] px-1 rounded-full bg-brand-orange text-light-on-primary font-label text-[11px] font-bold tabular-nums shadow-sm">
                    <span>${cartCount}</span>
                  </span>
                </a>
              </div>
            </div>

            <div class="relative flex items-center w-full max-w-xl">
              <span class="material-symbols-outlined text-[20px] text-light-outline absolute left-3.5 pointer-events-none" aria-hidden="true">search</span>
              <input id="product-search" type="search" value="${U.escapeHtml(searchQuery)}" placeholder="Mahsulot yoki brend qidirish..." class="w-full min-h-[44px] pl-10 ${searchQuery ? "pr-10" : "pr-4"} py-2 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface placeholder:text-light-outline shadow-[0_2px_10px_rgba(32,32,32,0.03)] focus:border-brand-orange focus:ring-1 focus:ring-brand-orange">
              ${searchQuery ? `
                <button id="clear-search-btn" type="button" aria-label="Qidiruvni tozalash" class="absolute right-2.5 w-7 h-7 rounded-full bg-light-surface-container-low text-light-on-surface-variant inline-flex items-center justify-center hover:bg-light-surface-container-high">
                  <span class="material-symbols-outlined text-[16px]" aria-hidden="true">close</span>
                </button>
              ` : ""}
            </div>
          </div>
        </header>

        <main class="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-4 pb-6 flex flex-col gap-4">
          <section aria-label="Bo‘lim" class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div class="flex items-baseline justify-between sm:justify-start gap-3">
              <h1 class="font-headline text-headline-md sm:text-headline-lg text-light-on-surface leading-snug min-w-0">${U.escapeHtml(section.name)}</h1>
              <span id="product-count" class="px-2.5 py-0.5 rounded-full bg-light-surface-container-low font-label text-[12px] text-light-on-surface-variant whitespace-nowrap shrink-0 tabular-nums">${filtered.length} ta</span>
            </div>

            ${subcats.length > 0 ? `
              <div id="subfilter-bar" class="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5">
                ${["Barchasi", ...subcats].map((sub) => {
                  const isAct = activeSubfilter === sub;
                  const cls = isAct
                    ? "bg-brand-orange text-light-on-primary font-semibold shadow-[0_3px_10px_rgba(255,155,61,0.3)]"
                    : "bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface hover:border-brand-orange/50";
                  return `<button type="button" data-filter="${U.escapeHtml(sub)}" aria-pressed="${isAct}" class="filter-pill h-9 px-4 rounded-full font-label text-label-md whitespace-nowrap shrink-0 transition-all ${cls}">${U.escapeHtml(sub)}</button>`;
                }).join("")}
              </div>
            ` : ""}
          </section>

          ${filtered.length === 0 ? `
            <div class="ds-card rounded-2xl p-8 text-center flex flex-col items-center gap-2.5 mt-2">
              <div class="w-14 h-14 rounded-2xl bg-light-surface-container-low flex items-center justify-center text-light-outline">
                <span class="material-symbols-outlined text-[30px]">search_off</span>
              </div>
              <p class="font-headline text-title-md text-light-on-surface">Mahsulot topilmadi</p>
              <p class="font-body text-body-md text-light-on-surface-variant">Qidiruv so‘zini yoki filtrni o‘zgartirib ko‘ring.</p>
            </div>
          ` : `
            <section id="product-grid" class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4 items-stretch">
              ${filtered.map((p) => {
                const st = stockBadgeInfo(p.stockStatus);
                const disabled = p.stockStatus === "out_of_stock";
                const inCartQty = qtyMap[p.id] || 0;
                return `
                  <article class="product-card h-full ds-card rounded-2xl p-2.5 sm:p-3 flex flex-col justify-between gap-2.5 hover:border-brand-orange/60 transition-all duration-150">
                    <a href="#product/${encodeURIComponent(p.id)}" class="flex flex-col gap-2">
                      <div class="relative w-full aspect-square rounded-xl bg-light-surface-container-low/80 overflow-hidden">
                        <img src="${U.escapeHtml(p.image)}" alt="${U.escapeHtml(p.name)}" class="w-full h-full object-cover" loading="lazy">
                        ${inCartQty > 0 ? `
                          <span class="absolute top-2 right-2 px-2 py-0.5 rounded-full bg-light-inverse-surface text-light-inverse-on-surface font-mono text-[11px] font-semibold tabular-nums shadow-sm">${inCartQty}x</span>
                        ` : ""}
                      </div>
                      <div class="px-0.5 flex flex-col gap-1">
                        <span class="font-label text-[10px] font-semibold text-light-on-surface-variant uppercase tracking-wider truncate">${U.escapeHtml(p.brand)}</span>
                        <h2 class="font-title text-[14px] font-semibold text-light-on-surface leading-snug line-clamp-2">${U.escapeHtml(p.name)}</h2>
                        <p class="font-body text-[12px] text-light-on-surface-variant leading-snug line-clamp-2">${U.escapeHtml(p.shortDesc)}</p>
                      </div>
                    </a>
                    <div class="px-0.5 pt-1.5 border-t border-light-outline-variant/45 flex flex-col gap-2">
                      <span class="font-headline text-[15px] font-bold text-light-on-surface tabular-nums whitespace-nowrap">${U.formatSum(p.price)}</span>
                      <div class="flex items-center justify-between gap-1.5">
                        <span class="inline-flex items-center gap-1 font-label text-[11px] font-medium ${st.text} min-w-0">
                          <span class="w-2 h-2 rounded-full ${st.dot} shrink-0" aria-hidden="true"></span>
                          <span class="truncate">${st.label}</span>
                        </span>
                        <button type="button" data-add-id="${U.escapeHtml(p.id)}" ${disabled ? "disabled" : ""} aria-label="${U.escapeHtml(p.name)} savatga qo‘shish" class="add-btn inline-flex items-center justify-center w-10 h-10 rounded-xl ${disabled ? "bg-light-surface-container-highest text-light-outline opacity-60 cursor-not-allowed" : "bg-brand-orange text-light-on-primary shadow-[0_3px_10px_rgba(255,155,61,0.34)] active:scale-95 hover:opacity-95"} shrink-0 transition-all duration-100">
                          <span class="material-symbols-outlined text-[22px]" aria-hidden="true">add</span>
                        </button>
                      </div>
                    </div>
                  </article>
                `;
              }).join("")}
            </section>
          `}
        </main>

        ${renderBottomNav("catalog")}
      </div>
    `;

    const searchInput = document.getElementById("product-search");
    if (searchInput) {
      if (activeSearchFocused) {
        searchInput.focus();
        searchInput.setSelectionRange(searchQuery.length, searchQuery.length);
      }
      searchInput.addEventListener("input", (e) => {
        searchQuery = e.target.value;
        renderCatalog(store.state, section.id);
      });
    }

    const clearBtn = document.getElementById("clear-search-btn");
    if (clearBtn) {
      clearBtn.addEventListener("click", () => {
        searchQuery = "";
        renderCatalog(store.state, section.id);
      });
    }

    document.querySelectorAll(".filter-pill").forEach((pill) => {
      pill.addEventListener("click", () => {
        activeSubfilter = pill.dataset.filter;
        renderCatalog(store.state, section.id);
      });
    });

    document.querySelectorAll(".add-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const prod = store.state.products.find((x) => x.id === btn.dataset.addId);
        if (!prod) return;
        addToCart(prod, 1);
        showToast(`${prod.name} savatga qo‘shildi`);
        renderCatalog(store.state, section.id);
      });
    });
  }

  function renderProductDetail(state, productId) {
    const product = (state.products || []).find((p) => p.id === productId);
    if (!product) {
      go("#catalog", true);
      return;
    }
    const section = (state.sections || []).find((s) => s.id === product.sectionId);
    const st = stockBadgeInfo(product.stockStatus);
    const disabled = product.stockStatus === "out_of_stock";
    const cartCount = getCartCount();

    app.innerHTML = `
      <div class="min-h-[100dvh] w-full bg-light-surface flex flex-col">
        <header class="sticky top-0 z-30 bg-light-surface/95 backdrop-blur-md border-b border-light-outline-variant/50">
          <div class="max-w-4xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
            <button id="back-catalog-btn" type="button" aria-label="Orqaga" class="inline-flex items-center justify-center w-10 h-10 rounded-xl ds-card text-light-on-surface shrink-0 active:scale-95 transition-transform">
              <span class="material-symbols-outlined text-[20px]" aria-hidden="true">arrow_back</span>
            </button>
            <span class="font-title text-title-md text-light-on-surface text-center truncate min-w-0">${U.escapeHtml(section ? section.shortName : "Katalog")}</span>
            <div class="flex items-center gap-2 shrink-0">
              ${renderAdminLinkBtn()}
              <a href="#cart" aria-label="Savat" class="relative inline-flex items-center justify-center w-10 h-10 rounded-xl ds-card text-light-on-surface shrink-0">
                <span class="material-symbols-outlined text-[20px]" aria-hidden="true">shopping_bag</span>
                <span id="detail-cart-badge" class="${cartCount === 0 ? "hidden" : ""} absolute -top-1.5 -right-1.5 inline-flex items-center justify-center min-w-[20px] h-[20px] px-1 rounded-full bg-brand-orange text-light-on-primary font-label text-[11px] font-bold tabular-nums">${cartCount}</span>
              </a>
            </div>
          </div>
        </header>

        <div class="flex-1 w-full max-w-4xl mx-auto md:px-6 md:py-8 flex flex-col md:grid md:grid-cols-2 md:gap-6 md:items-stretch">
          <div class="mx-4 mt-3 mb-2 md:m-0 h-[260px] sm:h-[320px] md:h-auto md:min-h-[380px] rounded-2xl bg-light-surface-container-lowest border border-light-outline-variant/60 overflow-hidden flex items-center justify-center shadow-sm">
            <img src="${U.escapeHtml(product.image)}" alt="${U.escapeHtml(product.name)}" class="w-full h-full object-cover">
          </div>

          <main class="relative z-10 mt-2 md:mt-0 flex-1 bg-light-inverse-surface text-light-inverse-on-surface rounded-t-3xl md:rounded-3xl px-5 sm:px-6 pt-6 pb-8 flex flex-col justify-between gap-6 shadow-[0_-10px_30px_rgba(32,32,32,0.16)] md:shadow-[0_12px_36px_rgba(32,32,32,0.16)]">
            <div class="flex flex-col gap-3">
              <div class="flex items-center justify-between gap-2">
                <span class="font-label text-label-md text-light-inverse-on-surface/70 uppercase tracking-wider truncate">${U.escapeHtml(product.brand)}</span>
                <span role="status" class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full ${st.pillBg} ${st.text} font-label text-[12px] font-semibold whitespace-nowrap shrink-0">
                  <span class="w-2 h-2 rounded-full ${st.dot}" aria-hidden="true"></span>
                  <span>${st.label}</span>
                </span>
              </div>

              <h1 class="font-headline text-headline-lg text-light-inverse-on-surface leading-tight">${U.escapeHtml(product.name)}</h1>

              <span class="font-headline text-headline-lg text-brand-orange tabular-nums">${U.formatSum(product.price)}</span>

              <p class="font-body text-body-md text-light-inverse-on-surface/80 leading-relaxed">
                ${U.escapeHtml(product.description || product.shortDesc)}
              </p>
            </div>

            <div class="flex flex-col gap-4 pt-4 border-t border-white/15">
              <div class="flex items-center justify-between gap-3">
                <span class="font-title text-title-md text-light-inverse-on-surface">Miqdori</span>
                <div class="flex items-center gap-3">
                  <button id="qty-minus" type="button" ${disabled ? "disabled" : ""} aria-label="Kamaytirish" class="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-white/15 border border-white/15 text-light-inverse-on-surface active:scale-95 transition-transform">
                    <span class="material-symbols-outlined text-[22px]" aria-hidden="true">remove</span>
                  </button>
                  <span id="qty-val" class="font-headline text-headline-md text-light-inverse-on-surface w-9 text-center tabular-nums">${detailQty}</span>
                  <button id="qty-plus" type="button" ${disabled ? "disabled" : ""} aria-label="Oshirish" class="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-brand-orange text-light-on-primary shadow-[0_3px_10px_rgba(255,155,61,0.32)] active:scale-95 transition-transform">
                    <span class="material-symbols-outlined text-[24px]" aria-hidden="true">add</span>
                  </button>
                </div>
              </div>

              <button id="add-to-cart-btn" type="button" ${disabled ? "disabled" : ""} class="w-full inline-flex items-center justify-center gap-2 min-h-[54px] px-5 py-3.5 rounded-2xl ${disabled ? "bg-light-outline text-light-surface cursor-not-allowed" : "bg-brand-orange text-light-on-primary shadow-[0_6px_18px_rgba(255,155,61,0.35)] active:scale-[0.99]"} font-label text-title-md font-semibold transition-transform">
                <span class="material-symbols-outlined text-[22px]" aria-hidden="true">add_shopping_cart</span>
                <span id="cta-label">${disabled ? "Hozircha mavjud emas" : `Savatga qo‘shish · ${U.formatSum(detailQty * product.price)}`}</span>
              </button>
            </div>
          </main>
        </div>
      </div>
    `;

    document.getElementById("back-catalog-btn").addEventListener("click", () => {
      detailQty = 1;
      U.setActiveSectionId(product.sectionId);
      go("#catalog");
    });

    if (!disabled) {
      const qtyVal = document.getElementById("qty-val");
      const ctaLabel = document.getElementById("cta-label");
      const updateDisplay = () => {
        qtyVal.textContent = detailQty;
        ctaLabel.textContent = `Savatga qo‘shish · ${U.formatSum(detailQty * product.price)}`;
      };
      document.getElementById("qty-minus").addEventListener("click", () => {
        if (detailQty > 1) { detailQty--; updateDisplay(); }
      });
      document.getElementById("qty-plus").addEventListener("click", () => {
        detailQty++; updateDisplay();
      });
      document.getElementById("add-to-cart-btn").addEventListener("click", () => {
        addToCart(product, detailQty);
        ctaLabel.textContent = "Savatga qo‘shildi ✓";
        showToast(`${detailQty} dona savatga qo‘shildi`);
        setTimeout(() => {
          detailQty = 1;
          updateDisplay();
        }, 1000);
      });
    }
  }

  function renderCart(state) {
    const cart = U.getCart();
    const total = cart.reduce((s, it) => s + it.price * it.qty, 0);
    const units = cart.reduce((s, it) => s + it.qty, 0);
    const activeSec = U.getActiveSectionId();

    app.innerHTML = `
      <div class="min-h-[100dvh] w-full bg-light-surface flex flex-col pb-28 md:pb-10">
        <header class="sticky top-0 z-30 bg-light-surface/95 backdrop-blur-md border-b border-light-outline-variant/50">
          <div class="max-w-5xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3">
            <div class="flex items-center gap-3 min-w-0">
              <h1 class="font-headline text-headline-lg text-light-on-surface">Savat</h1>
              <span id="cart-items-pill" class="px-3 py-1 rounded-full bg-light-surface-container-low border border-light-outline-variant/60 font-label text-label-md text-light-on-surface whitespace-nowrap shrink-0 tabular-nums">${units} dona</span>
            </div>
            <div class="flex items-center gap-2 shrink-0">
              ${renderDesktopNav("cart")}
              ${renderAdminLinkBtn()}
            </div>
          </div>
        </header>

        <main class="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 pt-5 pb-6">
          ${cart.length === 0 ? `
            <section class="max-w-md mx-auto ds-card rounded-2xl p-8 flex flex-col items-center text-center gap-3 mt-4">
              <div class="w-16 h-16 rounded-2xl bg-light-surface-container-low flex items-center justify-center text-light-outline">
                <span class="material-symbols-outlined text-[32px]">shopping_bag</span>
              </div>
              <h2 class="font-headline text-headline-md text-light-on-surface">Savatingiz bo‘sh</h2>
              <p class="font-body text-body-md text-light-on-surface-variant max-w-[260px]">Katalogdan kerakli qurilish mahsulotlarini tanlab savatga qo‘shing.</p>
              <a href="${activeSec ? "#catalog" : "#sections"}" class="mt-2 inline-flex items-center justify-center min-h-[48px] px-6 py-2.5 rounded-xl bg-brand-orange text-light-on-primary font-label text-label-lg font-semibold shadow-[0_4px_14px_rgba(255,155,61,0.32)]">Katalogga o‘tish</a>
            </section>
          ` : `
            <div class="flex flex-col lg:grid lg:grid-cols-[1fr_340px] gap-5 items-start">
              <div class="w-full flex flex-col gap-3">
                ${cart.map((item) => `
                  <article class="cart-row ds-card rounded-2xl p-3 sm:p-3.5 flex items-center gap-3.5" data-id="${U.escapeHtml(item.productId)}">
                    <img src="${U.escapeHtml(item.image)}" alt="${U.escapeHtml(item.name)}" class="w-20 h-20 rounded-xl bg-light-surface-container-low object-cover shrink-0">
                    <div class="flex-1 flex flex-col gap-1.5 min-w-0">
                      <div class="flex items-start justify-between gap-2">
                        <h2 class="font-title text-[14px] sm:text-[15px] font-semibold text-light-on-surface leading-snug line-clamp-2">${U.escapeHtml(item.name)}</h2>
                        <button type="button" class="remove-btn text-light-outline hover:text-light-error p-1 rounded-lg shrink-0 transition-colors" aria-label="O‘chirish">
                          <span class="material-symbols-outlined text-[20px]" aria-hidden="true">delete</span>
                        </button>
                      </div>
                      <span class="font-body text-body-sm text-light-on-surface-variant tabular-nums">${U.formatSum(item.price)} / dona</span>
                      <div class="flex items-center justify-between gap-2 pt-1">
                        <div class="flex items-center gap-2">
                          <button type="button" aria-label="Kamaytirish" class="row-minus w-9 h-9 rounded-lg bg-light-surface-container-low border border-light-outline-variant/60 text-light-on-surface inline-flex items-center justify-center active:scale-95">
                            <span class="material-symbols-outlined text-[18px]" aria-hidden="true">remove</span>
                          </button>
                          <span class="row-qty font-headline text-title-md w-6 text-center tabular-nums">${item.qty}</span>
                          <button type="button" aria-label="Oshirish" class="row-plus w-9 h-9 rounded-lg bg-brand-orange text-light-on-primary inline-flex items-center justify-center shadow-sm active:scale-95">
                            <span class="material-symbols-outlined text-[18px]" aria-hidden="true">add</span>
                          </button>
                        </div>
                        <span class="font-headline text-title-md font-bold text-light-on-surface tabular-nums whitespace-nowrap shrink-0">${U.formatSum(item.price * item.qty)}</span>
                      </div>
                    </div>
                  </article>
                `).join("")}
              </div>

              <section class="w-full ds-card-dark rounded-2xl p-5 flex flex-col gap-4 lg:sticky lg:top-24">
                <div class="flex items-center justify-between gap-3">
                  <div class="flex flex-col">
                    <span class="font-body text-body-sm text-light-inverse-on-surface/70">${units} ta mahsulot</span>
                    <span class="font-headline text-headline-md text-light-inverse-on-surface">Jami summa</span>
                  </div>
                  <span id="total-val" class="font-headline text-headline-lg text-brand-orange tabular-nums whitespace-nowrap shrink-0">${U.formatSum(total)}</span>
                </div>
                <a href="#checkout" class="w-full inline-flex items-center justify-center gap-2 min-h-[54px] px-6 py-3.5 rounded-xl bg-brand-orange text-light-on-primary font-label text-title-md font-semibold shadow-[0_6px_18px_rgba(255,155,61,0.35)] active:scale-[0.99] transition-transform">
                  <span>Buyurtma berish</span>
                  <span class="material-symbols-outlined text-[20px]" aria-hidden="true">arrow_forward</span>
                </a>
              </section>
            </div>
          `}
        </main>

        ${renderBottomNav("cart")}
      </div>
    `;

    document.querySelectorAll(".cart-row").forEach((row) => {
      const id = row.dataset.id;
      row.querySelector(".row-minus").addEventListener("click", () => {
        const next = U.getCart();
        const it = next.find((x) => x.productId === id);
        if (it && it.qty > 1) {
          it.qty--;
          U.setCart(next);
          renderCart(store.state);
        }
      });
      row.querySelector(".row-plus").addEventListener("click", () => {
        const next = U.getCart();
        const it = next.find((x) => x.productId === id);
        if (it) {
          it.qty++;
          U.setCart(next);
          renderCart(store.state);
        }
      });
      row.querySelector(".remove-btn").addEventListener("click", () => {
        const next = U.getCart().filter((x) => x.productId !== id);
        U.setCart(next);
        renderCart(store.state);
      });
    });
  }

  function renderCheckout(state) {
    const cart = U.getCart();
    if (cart.length === 0) {
      go("#cart", true);
      return;
    }
    const total = cart.reduce((s, it) => s + it.price * it.qty, 0);
    const units = cart.reduce((s, it) => s + it.qty, 0);
    let savedProfile = { name: "", phone: "+998 " };
    try {
      savedProfile = { ...savedProfile, ...JSON.parse(localStorage.getItem(CUSTOMER_PROFILE_KEY) || "{}") };
    } catch (_) {}

    app.innerHTML = `
      <div class="min-h-[100dvh] w-full bg-light-surface flex flex-col">
        <header class="sticky top-0 z-30 bg-light-surface/95 backdrop-blur-md border-b border-light-outline-variant/50">
          <div class="max-w-3xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3">
            <div class="flex items-center gap-3">
              <a href="#cart" aria-label="Savatga qaytish" class="inline-flex items-center justify-center w-10 h-10 rounded-xl ds-card text-light-on-surface shrink-0">
                <span class="material-symbols-outlined text-[20px]" aria-hidden="true">arrow_back</span>
              </a>
              <h1 class="font-headline text-headline-lg text-light-on-surface">Buyurtma berish</h1>
            </div>
            ${renderAdminLinkBtn()}
          </div>
        </header>

        <main class="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 pt-5 pb-10 flex flex-col gap-4">
          <form id="checkout-form" class="flex flex-col gap-4" novalidate>
            <section class="ds-card rounded-2xl p-4 sm:p-6 flex flex-col gap-4">
              <label class="flex flex-col gap-1.5">
                <span class="font-title text-title-sm text-light-on-surface">Ismingiz</span>
                <input id="cust-name" type="text" required value="${U.escapeHtml(savedProfile.name)}" placeholder="Masalan: Aziz" class="w-full min-h-[48px] px-3.5 py-2.5 rounded-xl bg-light-surface-container-low/70 border border-light-outline-variant text-[16px] text-light-on-surface placeholder:text-light-outline focus:bg-light-surface-container-lowest focus:border-brand-orange focus:ring-1 focus:ring-brand-orange">
              </label>

              <label class="flex flex-col gap-1.5">
                <span class="font-title text-title-sm text-light-on-surface">Telefon raqam</span>
                <input id="cust-phone" type="tel" required inputmode="tel" value="${U.escapeHtml(savedProfile.phone)}" placeholder="+998 XX XXX XX XX" class="w-full min-h-[48px] px-3.5 py-2.5 rounded-xl bg-light-surface-container-low/70 border border-light-outline-variant text-[16px] text-light-on-surface tabular-nums placeholder:text-light-outline focus:bg-light-surface-container-lowest focus:border-brand-orange focus:ring-1 focus:ring-brand-orange">
              </label>

              <label class="flex flex-col gap-1.5">
                <span class="font-title text-title-sm text-light-on-surface">Izoh (ixtiyoriy)</span>
                <textarea id="cust-note" rows="2" placeholder="Masalan: Bo‘yoqni tekshirib bering" class="w-full px-3.5 py-2.5 rounded-xl bg-light-surface-container-low/70 border border-light-outline-variant text-[16px] text-light-on-surface placeholder:text-light-outline focus:bg-light-surface-container-lowest focus:border-brand-orange focus:ring-1 focus:ring-brand-orange"></textarea>
              </label>

              <p id="checkout-error" class="hidden text-body-md text-light-error font-semibold"></p>
            </section>

            <section class="rounded-2xl border border-brand-orange/60 bg-light-primary-container/75 p-4 sm:p-5 flex items-start gap-3">
              <div class="w-10 h-10 rounded-xl bg-brand-orange text-light-on-primary flex items-center justify-center shrink-0">
                <span class="material-symbols-outlined text-[20px]" aria-hidden="true">storefront</span>
              </div>
              <div class="flex flex-col gap-0.5 min-w-0">
                <span class="font-headline text-title-md text-light-on-primary-container">Kassadan olish</span>
                <p class="font-body text-body-md text-light-on-primary-container/85 leading-relaxed">${U.escapeHtml(state.settings.pickupNote)}</p>
              </div>
            </section>

            <section class="ds-card-dark rounded-2xl p-5 flex flex-col gap-4">
              <div class="flex items-center justify-between gap-3">
                <div class="flex flex-col">
                  <span class="font-body text-body-sm text-light-inverse-on-surface/70">${units} ta mahsulot</span>
                  <span class="font-headline text-headline-md text-light-inverse-on-surface">Jami</span>
                </div>
                <span class="font-headline text-headline-lg text-brand-orange tabular-nums whitespace-nowrap shrink-0">${U.formatSum(total)}</span>
              </div>

              <button id="submit-order-btn" type="submit" class="w-full inline-flex items-center justify-center gap-2 min-h-[54px] px-6 py-3.5 rounded-xl bg-brand-orange text-light-on-primary font-label text-title-md font-semibold shadow-[0_6px_18px_rgba(255,155,61,0.35)] active:scale-[0.99] transition-transform">
                <span>Buyurtmani yuborish</span>
              </button>
            </section>
          </form>
        </main>
      </div>
    `;

    const form = document.getElementById("checkout-form");
    const errEl = document.getElementById("checkout-error");
    const submitBtn = document.getElementById("submit-order-btn");

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (isSubmitting) return;
      const name = document.getElementById("cust-name").value.trim();
      const phone = document.getElementById("cust-phone").value.trim();
      const note = document.getElementById("cust-note").value.trim();
      const digits = phone.replace(/\D/g, "");

      if (name.length < 2) {
        errEl.textContent = "Iltimos, ismingizni kiriting.";
        errEl.classList.remove("hidden");
        return;
      }
      if (digits.length < 9) {
        errEl.textContent = "Iltimos, to‘g‘ri telefon raqamingizni kiriting.";
        errEl.classList.remove("hidden");
        return;
      }

      errEl.classList.add("hidden");
      isSubmitting = true;
      submitBtn.disabled = true;
      submitBtn.innerHTML = "<span>Yuborilmoqda...</span>";

      try {
        localStorage.setItem(CUSTOMER_PROFILE_KEY, JSON.stringify({ name, phone }));
        const order = await store.createOrder({
          sectionId: U.getActiveSectionId() || "01",
          customerName: name,
          customerPhone: phone,
          note,
          items: cart
        });
        U.setCart([]);
        U.addMyOrderId(order.id);
        go(`#status/${encodeURIComponent(order.id)}`);
      } catch (err) {
        errEl.textContent = "Buyurtmani yuborishda xatolik yuz berdi. Qayta urinib ko‘ring.";
        errEl.classList.remove("hidden");
        submitBtn.disabled = false;
        submitBtn.innerHTML = "<span>Buyurtmani yuborish</span>";
      } finally {
        isSubmitting = false;
      }
    });
  }

  function renderOrderStatus(state, requestedId) {
    const myIds = U.getMyOrderIds();
    const myOrders = myIds
      .map((id) => state.orders.find((o) => o.id === id))
      .filter(Boolean);

    let order = requestedId
      ? state.orders.find((o) => o.id === requestedId)
      : myOrders[0];

    if (!order && myOrders.length > 0) order = myOrders[0];

    if (!order) {
      const activeSec = U.getActiveSectionId();
      app.innerHTML = `
        <div class="min-h-[100dvh] w-full bg-light-surface flex flex-col pb-28 md:pb-10">
          <header class="sticky top-0 z-30 bg-light-surface/95 backdrop-blur-md border-b border-light-outline-variant/50">
            <div class="max-w-4xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3">
              <h1 class="font-headline text-headline-lg text-light-on-surface">Buyurtmalar</h1>
              <div class="flex items-center gap-2 shrink-0">
                ${renderDesktopNav("status")}
                ${renderAdminLinkBtn()}
              </div>
            </div>
          </header>
          <main class="flex-1 w-full max-w-4xl mx-auto px-4 sm:px-6 pt-6">
            <section class="max-w-md mx-auto ds-card rounded-2xl p-8 text-center flex flex-col items-center gap-3">
              <div class="w-16 h-16 rounded-2xl bg-light-surface-container-low flex items-center justify-center text-light-outline">
                <span class="material-symbols-outlined text-[32px]">receipt_long</span>
              </div>
              <h2 class="font-headline text-headline-md text-light-on-surface">Hozircha buyurtma yo‘q</h2>
              <p class="font-body text-body-md text-light-on-surface-variant max-w-[270px]">Mahsulotlarni savatga qo‘shib buyurtma bering, holatini shu yerdan real vaqtda kuzatasiz.</p>
              <a href="${activeSec ? "#catalog" : "#sections"}" class="mt-2 inline-flex items-center justify-center min-h-[48px] px-6 py-2.5 rounded-xl bg-brand-orange text-light-on-primary font-label text-label-lg font-semibold shadow-[0_4px_14px_rgba(255,155,61,0.32)]">Katalogga qaytish</a>
            </section>
          </main>
          ${renderBottomNav("status")}
        </div>
      `;
      return;
    }

    const st = order.status; // accepted | preparing | ready | completed
    let bannerIcon = "receipt_long";
    let bannerWrap = "bg-light-primary-container text-light-on-primary-container border border-brand-orange/40";
    let bannerTitle = "Buyurtma qabul qilindi";
    let bannerSub = "Buyurtmangiz omborga yuborildi, tez orada yig‘iladi.";

    if (st === "preparing") {
      bannerIcon = "inventory_2";
      bannerWrap = "bg-warning-container text-on-warning-container border border-warning/30";
      bannerTitle = "Buyurtma tayyorlanmoqda";
      bannerSub = "Omborchi mahsulotlaringizni yig‘moqda.";
    } else if (st === "ready" || st === "completed") {
      bannerIcon = "check_circle";
      bannerWrap = "bg-success-container text-on-success-container border border-success/30";
      bannerTitle = st === "completed" ? "Buyurtma topshirildi!" : "Buyurtmangiz tayyor!";
      bannerSub = st === "completed"
        ? "Xaridingiz uchun rahmat!"
        : "Mahsulotlaringizni kassadan oling va to‘lov qiling.";
    }

    const steps = [
      {
        title: "Qabul qilindi",
        desc: "Buyurtma tizimga tushdi",
        time: U.formatTime(order.createdAt),
        state: st === "accepted" ? "active" : "done",
        icon: "check"
      },
      {
        title: "Tayyorlanmoqda",
        desc: order.preparingAt ? "Ombor yig‘ishni boshladi" : "Navbat kutilmoqda",
        time: order.preparingAt ? U.formatTime(order.preparingAt) : "Kutilmoqda",
        state: st === "preparing" ? "active" : (st === "ready" || st === "completed" ? "done" : "idle"),
        icon: st === "ready" || st === "completed" ? "check" : "inventory_2"
      },
      {
        title: st === "completed" ? "Topshirildi" : "Tayyor",
        desc: st === "completed" ? "Kassadan olib ketildi" : (st === "ready" ? "Kassada sizni kutmoqda" : "Yig‘ib bo‘lingach chiqadi"),
        time: order.readyAt ? U.formatTime(order.readyAt) : "—",
        state: st === "ready" || st === "completed" ? "done" : "idle",
        icon: st === "ready" || st === "completed" ? "check_circle" : "storefront"
      }
    ];

    app.innerHTML = `
      <div class="min-h-[100dvh] w-full bg-light-surface flex flex-col pb-28 md:pb-10">
        <header class="sticky top-0 z-30 bg-light-surface/95 backdrop-blur-md border-b border-light-outline-variant/50">
          <div class="max-w-4xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3">
            <div class="flex items-center gap-2.5 min-w-0">
              <h1 class="font-headline text-headline-lg text-light-on-surface truncate">Buyurtma holati</h1>
              <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-success-container text-on-success-container font-label text-[12px] font-semibold whitespace-nowrap shrink-0">
                <span class="w-2 h-2 rounded-full bg-success animate-pulse" aria-hidden="true"></span>
                <span class="hidden sm:inline">Jonli kuzatuv</span>
                <span class="sm:hidden">Jonli</span>
              </span>
            </div>
            <div class="flex items-center gap-2 shrink-0">
              ${renderDesktopNav("status")}
              ${renderAdminLinkBtn()}
            </div>
          </div>
        </header>

        <main class="flex-1 w-full max-w-4xl mx-auto px-4 sm:px-6 pt-4 pb-6 flex flex-col gap-4">
          ${myOrders.length > 1 ? `
            <div class="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5">
              ${myOrders.map((o) => `
                <a href="#status/${encodeURIComponent(o.id)}" class="px-3.5 py-1.5 rounded-full font-mono text-[13px] font-semibold whitespace-nowrap shrink-0 transition-colors ${o.id === order.id ? "bg-light-inverse-surface text-light-inverse-on-surface shadow-sm" : "bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface"}">№${o.orderNumber}</a>
              `).join("")}
            </div>
          ` : ""}

          <div class="flex flex-col md:grid md:grid-cols-2 gap-4 items-start">
            <div class="w-full flex flex-col gap-4">
              <section class="ds-card rounded-2xl p-5 flex flex-col items-center text-center gap-2.5">
                <div class="w-full flex items-center justify-between gap-2 pb-2 border-b border-light-outline-variant/50">
                  <span class="font-mono text-[13px] font-bold text-light-on-surface whitespace-nowrap">Buyurtma №${order.orderNumber}</span>
                  <span class="font-label text-[12px] text-light-on-surface-variant whitespace-nowrap shrink-0">${U.formatTime(order.createdAt)}</span>
                </div>

                <div class="w-14 h-14 rounded-2xl ${bannerWrap} flex items-center justify-center mt-1">
                  <span class="material-symbols-outlined text-[28px]" aria-hidden="true">${bannerIcon}</span>
                </div>
                <h2 class="font-headline text-headline-md text-light-on-surface leading-snug">${bannerTitle}</h2>
                <p class="font-body text-body-md text-light-on-surface-variant leading-relaxed max-w-[290px]">${bannerSub}</p>
              </section>

              <section class="ds-card rounded-2xl p-5 flex flex-col gap-3.5">
                <h3 class="font-headline text-title-md text-light-on-surface">Buyurtma bosqichlari</h3>

                <div class="flex flex-col">
                  ${steps.map((step, idx) => {
                    const isLast = idx === steps.length - 1;
                    let dotCls = "bg-light-surface-container-low border border-light-outline-variant text-light-outline";
                    let titleCls = "text-light-on-surface-variant";
                    let timeCls = "text-light-on-surface-variant bg-light-surface-container-low";
                    let lineCls = "bg-light-outline-variant/60";

                    if (step.state === "done") {
                      dotCls = "bg-success text-on-success shadow-sm";
                      titleCls = "text-light-on-surface font-semibold";
                      timeCls = "text-on-success-container bg-success-container font-semibold";
                      lineCls = "bg-success/50";
                    } else if (step.state === "active") {
                      dotCls = "bg-brand-orange text-light-on-primary shadow-[0_3px_10px_rgba(255,155,61,0.35)]";
                      titleCls = "text-light-on-surface font-semibold";
                      timeCls = "text-light-on-primary-container bg-light-primary-container font-semibold";
                      lineCls = "bg-brand-orange/40";
                    }

                    return `
                      <div class="flex items-stretch gap-3">
                        <div class="flex flex-col items-center shrink-0">
                          <span class="w-8 h-8 rounded-full ${dotCls} inline-flex items-center justify-center">
                            <span class="material-symbols-outlined text-[17px]" aria-hidden="true">${step.icon}</span>
                          </span>
                          ${!isLast ? `<span class="w-0.5 flex-1 min-h-[20px] my-1 rounded-full ${lineCls}"></span>` : ""}
                        </div>
                        <div class="flex-1 min-w-0 ${isLast ? "pb-0" : "pb-4"} flex items-start justify-between gap-3 pt-0.5">
                          <div class="min-w-0">
                            <div class="font-title text-[14px] leading-snug ${titleCls}">${step.title}</div>
                            <div class="font-body text-[12px] text-light-on-surface-variant leading-snug mt-0.5">${step.desc}</div>
                          </div>
                          <span class="px-2.5 py-1 rounded-full font-mono text-[11px] tabular-nums whitespace-nowrap shrink-0 ${timeCls}">${step.time}</span>
                        </div>
                      </div>
                    `;
                  }).join("")}
                </div>
              </section>
            </div>

            <section class="w-full ds-card-dark rounded-2xl p-5 flex flex-col gap-3.5">
              <div class="flex items-center justify-between gap-3">
                <h3 class="font-headline text-title-md text-light-inverse-on-surface">Buyurtma tarkibi</h3>
                <span class="px-2.5 py-1 rounded-full bg-brand-orange/20 text-brand-orange font-label text-[11px] font-semibold whitespace-nowrap shrink-0">${U.escapeHtml(order.pickupMethod)}</span>
              </div>

              <ul class="flex flex-col divide-y divide-white/10 border-t border-white/10">
                ${order.items.map((it) => `
                  <li class="py-2.5 flex items-baseline justify-between gap-3">
                    <span class="font-body text-body-md text-light-inverse-on-surface/90 min-w-0 leading-snug">${U.escapeHtml(it.name)}</span>
                    <span class="font-mono text-[13px] font-semibold text-light-inverse-on-surface tabular-nums whitespace-nowrap shrink-0">${it.qty} dona</span>
                  </li>
                `).join("")}
              </ul>

              ${order.note ? `
                <div class="rounded-xl bg-white/10 px-3.5 py-2.5 text-body-sm text-light-inverse-on-surface/85">
                  <span class="text-brand-orange font-semibold">Izoh:</span> ${U.escapeHtml(order.note)}
                </div>
              ` : ""}

              <div class="flex items-center justify-between gap-3 pt-3 border-t border-white/15">
                <span class="font-headline text-title-lg text-light-inverse-on-surface">Jami</span>
                <span class="font-headline text-headline-md text-brand-orange tabular-nums whitespace-nowrap shrink-0">${U.formatSum(order.total)}</span>
              </div>
            </section>
          </div>
        </main>

        ${renderBottomNav("status")}
      </div>
    `;
  }

  function render() {
    const route = parseRoute();
    if (route.view === "sections") {
      renderSectionsLanding(store.state);
    } else if (route.view === "catalog") {
      renderCatalog(store.state, route.sectionId);
    } else if (route.view === "product") {
      renderProductDetail(store.state, route.id);
    } else if (route.view === "cart") {
      renderCart(store.state);
    } else if (route.view === "checkout") {
      renderCheckout(store.state);
    } else if (route.view === "status") {
      renderOrderStatus(store.state, route.id);
    }
  }

  window.addEventListener("hashchange", () => {
    detailQty = 1;
    if (document.activeElement && typeof document.activeElement.blur === "function") {
      document.activeElement.blur();
    }
    render();
    window.scrollTo(0, 0);
  });

  // Do not re-render the checkout page while the customer is typing.
  // Firebase polling can emit state updates every few seconds; replacing
  // the form DOM would otherwise erase the entered name and phone number.
  store.onChange(() => {
    const route = parseRoute();
    if (route.view === "checkout") return;
    render();
  });

  store.init().then(() => {
    render();
  });
})();
