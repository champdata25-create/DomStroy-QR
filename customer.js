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
    toastTimer = setTimeout(() => toastEl.classList.add("hidden"), 1800);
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
    if (replace) {
      window.location.replace(hash);
    } else {
      window.location.hash = hash;
    }
  }

  function getCartCount() {
    return U.getCart().reduce((sum, it) => sum + it.qty, 0);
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
    const hBadge = document.getElementById("header-cart-badge");
    const nBadge = document.getElementById("nav-cart-badge");
    const dBadge = document.getElementById("detail-cart-badge");
    if (hBadge) {
      const span = hBadge.querySelector("span") || hBadge;
      span.textContent = count;
      hBadge.classList.toggle("hidden", count === 0);
    }
    if (nBadge) {
      nBadge.textContent = count;
      nBadge.classList.toggle("hidden", count === 0);
    }
    if (dBadge) {
      dBadge.textContent = count;
      dBadge.classList.toggle("hidden", count === 0);
    }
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

  function renderBottomNav(activeTab) {
    const count = getCartCount();
    const activeSec = U.getActiveSectionId();
    const catalogHref = activeSec ? "#catalog" : "#sections";
    const ring = "ring-1 ring-light-inverse-on-surface/35";
    const bold = "font-bold";

    return `
      <nav aria-label="Asosiy navigatsiya" class="fixed bottom-3 left-3 right-3 z-30 max-w-[406px] mx-auto bg-light-inverse-surface rounded-xl p-2.5 grid grid-cols-3 gap-2.5 items-stretch shadow-[0_8px_24px_rgba(32,32,32,0.22)]">
        <a href="${catalogHref}" class="min-h-16 px-2 py-2 rounded-lg bg-light-primary border-t border-light-surface/30 ${activeTab === "catalog" ? ring : ""} text-light-on-primary flex flex-col items-center justify-center gap-1 shadow-[0_3px_0_rgba(32,32,32,0.32),0_4px_10px_rgba(0,0,0,0.18)]">
          <span class="material-symbols-outlined text-[26px] text-light-on-primary" ${activeTab === "catalog" ? "style=\"font-variation-settings: 'FILL' 1;\"" : ""} aria-hidden="true">inventory_2</span>
          <span class="font-label text-label-md ${activeTab === "catalog" ? bold : ""} text-light-on-primary">Katalog</span>
        </a>
        <a href="#cart" class="relative min-h-16 px-2 py-2 rounded-lg bg-light-primary border-t border-light-surface/30 ${activeTab === "cart" ? ring : ""} text-light-on-primary flex flex-col items-center justify-center gap-1 shadow-[0_3px_0_rgba(32,32,32,0.32),0_4px_10px_rgba(0,0,0,0.18)]">
          <span class="material-symbols-outlined text-[26px] text-light-on-primary" ${activeTab === "cart" ? "style=\"font-variation-settings: 'FILL' 1;\"" : ""} aria-hidden="true">shopping_bag</span>
          <span id="nav-cart-badge" class="${count === 0 ? "hidden" : ""} absolute top-1.5 right-3 inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full bg-light-inverse-surface text-light-inverse-on-surface font-label text-label-sm tabular-nums">${count}</span>
          <span class="font-label text-label-md ${activeTab === "cart" ? bold : ""} text-light-on-primary">Savat</span>
        </a>
        <a href="#status" class="min-h-16 px-2 py-2 rounded-lg bg-light-primary border-t border-light-surface/30 ${activeTab === "status" ? ring : ""} text-light-on-primary flex flex-col items-center justify-center gap-1 shadow-[0_3px_0_rgba(32,32,32,0.32),0_4px_10px_rgba(0,0,0,0.18)]">
          <span class="material-symbols-outlined text-[26px] text-light-on-primary" ${activeTab === "status" ? "style=\"font-variation-settings: 'FILL' 1;\"" : ""} aria-hidden="true">receipt_long</span>
          <span class="font-label text-label-md ${activeTab === "status" ? bold : ""} text-light-on-primary">Buyurtmalar</span>
        </a>
      </nav>
    `;
  }

  function renderSectionsLanding(state) {
    const sections = state.sections || [];
    app.innerHTML = `
      <div class="min-h-screen max-w-[430px] mx-auto bg-light-surface flex flex-col px-gutter-lg py-6 justify-between gap-6">
        <div class="flex flex-col gap-6">
          <header class="flex items-center justify-between">
            <div class="flex items-center gap-3">
              <div class="w-11 h-11 rounded-md bg-brand-orange flex items-center justify-center shrink-0">
                <svg viewBox="0 0 24 24" class="w-6 h-6 text-light-on-primary fill-current" aria-hidden="true">
                  <path d="M12 3L2 11h3v9h6v-6h2v6h6v-9h3L12 3zm0 2.6L17 9.6V18h-2v-6H9v6H7V9.6l5-4z"></path>
                </svg>
              </div>
              <div>
                <div class="font-headline text-headline-md text-light-on-surface leading-none">${U.escapeHtml(state.settings.storeName)}</div>
                <div class="font-label text-label-sm text-light-on-surface-variant mt-1">${U.escapeHtml(state.settings.storeSubtitle)}</div>
              </div>
            </div>
            <a href="admin.html" class="px-3.5 py-2 rounded-full bg-light-inverse-surface text-light-inverse-on-surface font-label text-label-md">Sotuvchi paneli</a>
          </header>

          <section class="flex flex-col gap-2">
            <h1 class="font-headline text-display-lg-mobile text-light-on-surface">QR bo‘limni tanlang</h1>
            <p class="font-body text-body-lg text-light-on-surface-variant">Do‘kondagi bo‘lim QR kodini skanerlaganda mijoz to‘g‘ridan-to‘g‘ri o‘sha bo‘lim katalogiga kiradi.</p>
          </section>

          <div class="flex flex-col gap-3.5">
            ${sections.map((sec) => {
              const count = state.products.filter((p) => p.sectionId === sec.id).length;
              return `
                <a href="?bolim=${encodeURIComponent(sec.id)}" class="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-5 shadow-[0_6px_24px_rgba(36,36,36,0.05)] flex items-center justify-between gap-4 active:scale-[0.99] transition-transform">
                  <div class="flex flex-col gap-1">
                    <span class="inline-flex w-fit px-2.5 py-1 rounded-full bg-light-primary-container text-light-on-primary-container font-mono text-label-sm">${U.escapeHtml(sec.code)}</span>
                    <span class="font-headline text-headline-md text-light-on-surface mt-1">${U.escapeHtml(sec.name)}</span>
                    <span class="font-body text-body-md text-light-on-surface-variant">${count} ta mahsulot</span>
                  </div>
                  <span class="w-12 h-12 rounded-full bg-light-primary text-light-on-primary inline-flex items-center justify-center shrink-0">
                    <span class="material-symbols-outlined text-[24px]">arrow_forward</span>
                  </span>
                </a>
              `;
            }).join("")}
          </div>
        </div>

        <footer class="text-center text-body-sm text-light-on-surface-variant">
          Kassadan olish · To‘lov kassada
        </footer>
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
    const activeSearchFocused = document.activeElement && document.activeElement.id === "product-search";

    app.innerHTML = `
      <div class="min-h-screen max-w-[430px] mx-auto bg-light-surface flex flex-col pb-32">
        <header class="sticky top-0 z-30 bg-light-surface/95 backdrop-blur-md px-gutter-lg pt-4 pb-3 flex flex-col gap-3.5">
          <div class="flex items-center justify-between gap-3">
            <div class="flex items-center gap-2.5">
              <span class="font-headline text-headline-md text-light-on-surface tracking-tight">${U.escapeHtml(state.settings.storeName || "DOM STROY")}</span>
              <span class="px-2.5 py-1 rounded-full bg-light-surface-container-highest text-light-on-surface font-mono text-label-sm">${U.escapeHtml(section.code)}</span>
            </div>

            <a href="#cart" aria-label="Savat" class="relative inline-flex items-center justify-center w-12 h-12 rounded-full bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface shadow-[0_2px_10px_rgba(36,36,36,0.05)] shrink-0">
              <span class="material-symbols-outlined text-[24px]" aria-hidden="true">shopping_bag</span>
              <span id="header-cart-badge" role="status" class="${cartCount === 0 ? "hidden" : ""} absolute -top-1 -right-1 inline-flex items-center justify-center min-w-6 h-6 px-1.5 rounded-full bg-light-primary text-light-on-primary font-label text-label-sm tabular-nums">
                <span>${cartCount}</span>
              </span>
            </a>
          </div>

          <label class="relative flex items-center w-full">
            <span class="material-symbols-outlined text-[22px] text-light-outline absolute left-4 pointer-events-none" aria-hidden="true">search</span>
            <input id="product-search" type="search" value="${U.escapeHtml(searchQuery)}" placeholder="Mahsulot qidirish..." class="w-full min-h-[52px] pl-12 pr-4 py-3 rounded-full bg-light-surface-container-lowest border border-light-outline-variant text-body-lg text-light-on-surface placeholder:text-light-outline shadow-[0_2px_12px_rgba(36,36,36,0.04)] focus:border-light-primary focus:ring-1 focus:ring-light-primary">
          </label>
        </header>

        <main class="flex-1 px-gutter-lg pt-2 pb-6 flex flex-col gap-4">
          <section aria-label="Bo‘lim" class="flex flex-col gap-3">
            <div class="flex items-baseline justify-between gap-2">
              <h1 class="font-headline text-display-lg-mobile text-light-on-surface leading-tight">${U.escapeHtml(section.name)}</h1>
              <span id="product-count" class="font-label text-label-md text-light-on-surface-variant shrink-0 tabular-nums">${filtered.length} ta</span>
            </div>

            ${subcats.length > 0 ? `
              <div id="subfilter-bar" class="flex items-center gap-2.5 overflow-x-auto no-scrollbar py-0.5">
                ${["Barchasi", ...subcats].map((sub) => {
                  const isAct = activeSubfilter === sub;
                  const cls = isAct
                    ? "bg-light-primary text-light-on-primary shadow-[0_2px_10px_rgba(255,157,66,0.28)]"
                    : "bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface";
                  return `<button type="button" data-filter="${U.escapeHtml(sub)}" aria-pressed="${isAct}" class="filter-pill min-h-12 px-5 py-2.5 rounded-full font-label text-label-lg shrink-0 ${cls}">${U.escapeHtml(sub)}</button>`;
                }).join("")}
              </div>
            ` : ""}
          </section>

          ${filtered.length === 0 ? `
            <div class="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-8 text-center flex flex-col items-center gap-2">
              <span class="material-symbols-outlined text-[40px] text-light-outline">search_off</span>
              <p class="font-title text-title-md text-light-on-surface">Mahsulot topilmadi</p>
              <p class="font-body text-body-md text-light-on-surface-variant">Qidiruv so‘zini o‘zgartirib ko‘ring.</p>
            </div>
          ` : `
            <section id="product-grid" class="grid grid-cols-2 gap-3.5 items-stretch">
              ${filtered.map((p) => {
                const st = stockBadgeInfo(p.stockStatus);
                const disabled = p.stockStatus === "out_of_stock";
                return `
                  <article class="product-card h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-2.5 shadow-[0_6px_24px_rgba(36,36,36,0.05)] flex flex-col justify-between gap-2.5">
                    <a href="#product/${encodeURIComponent(p.id)}" class="flex flex-col gap-2.5">
                      <div class="w-full aspect-square rounded-lg bg-light-surface-container-low overflow-hidden">
                        <img src="${U.escapeHtml(p.image)}" alt="${U.escapeHtml(p.name)}" class="w-full h-full object-cover" loading="lazy">
                      </div>
                      <div class="px-1 flex flex-col gap-1">
                        <span class="font-label text-label-sm text-light-on-surface-variant uppercase tracking-wider">${U.escapeHtml(p.brand)}</span>
                        <h2 class="font-title text-title-md text-light-on-surface leading-snug">${U.escapeHtml(p.name)}</h2>
                        <p class="font-body text-body-md text-light-on-surface-variant leading-snug">${U.escapeHtml(p.shortDesc)}</p>
                      </div>
                    </a>
                    <div class="px-1 pb-1 pt-1 flex flex-col gap-2.5">
                      <span class="font-headline text-title-lg font-bold text-light-on-surface tabular-nums">${U.formatSum(p.price)}</span>
                      <div class="flex items-center justify-between gap-2">
                        <span class="inline-flex items-center gap-1.5 font-label text-label-md ${st.text}">
                          <span class="w-2.5 h-2.5 rounded-full ${st.dot} shrink-0" aria-hidden="true"></span>
                          <span>${st.label}</span>
                        </span>
                        <button type="button" data-add-id="${U.escapeHtml(p.id)}" ${disabled ? "disabled" : ""} aria-label="${U.escapeHtml(p.name)} savatga qo‘shish" class="add-btn inline-flex items-center justify-center w-12 h-12 rounded-full ${disabled ? "bg-light-surface-container-highest text-light-outline opacity-60 cursor-not-allowed" : "bg-light-primary text-light-on-primary shadow-[0_4px_12px_rgba(255,157,66,0.35)] active:scale-95"} shrink-0 transition-transform duration-state-change">
                          <span class="material-symbols-outlined text-[26px]" aria-hidden="true">add</span>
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
      <div class="min-h-screen max-w-[430px] mx-auto bg-light-surface flex flex-col">
        <header class="px-gutter-lg pt-4 pb-3 bg-light-surface flex items-center justify-between gap-3">
          <button id="back-catalog-btn" type="button" aria-label="Orqaga" class="inline-flex items-center justify-center w-11 h-11 rounded-full bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface shadow-sm shrink-0">
            <span class="material-symbols-outlined text-[22px]" aria-hidden="true">arrow_back</span>
          </button>
          <span class="font-title text-title-md text-light-on-surface text-center truncate">${U.escapeHtml(section ? section.shortName : "Katalog")}</span>
          <a href="#cart" aria-label="Savat" class="relative inline-flex items-center justify-center w-11 h-11 rounded-full bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface shadow-sm shrink-0">
            <span class="material-symbols-outlined text-[22px]" aria-hidden="true">shopping_bag</span>
            <span id="detail-cart-badge" class="${cartCount === 0 ? "hidden" : ""} absolute -top-1 -right-1 inline-flex items-center justify-center min-w-6 h-6 px-1.5 rounded-full bg-light-primary text-light-on-primary font-label text-label-sm tabular-nums">${cartCount}</span>
          </a>
        </header>

        <div class="mx-gutter-lg h-[330px] rounded-xl bg-light-surface-container-low overflow-hidden flex items-center justify-center">
          <img src="${U.escapeHtml(product.image)}" alt="${U.escapeHtml(product.name)}" class="w-full h-full object-cover">
        </div>

        <main class="relative z-10 -mt-5 flex-1 bg-light-inverse-surface text-light-inverse-on-surface rounded-t-xl px-gutter-xl pt-7 pb-8 flex flex-col justify-between gap-6 shadow-[0_-8px_28px_rgba(32,32,32,0.16)]">
          <div class="flex flex-col gap-3.5">
            <div class="flex items-center justify-between gap-2">
              <span class="font-label text-label-lg text-light-inverse-on-surface/75 uppercase tracking-wider">${U.escapeHtml(product.brand)}</span>
              <span role="status" class="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full ${st.pillBg} ${st.text} font-label text-label-md">
                <span class="w-2.5 h-2.5 rounded-full ${st.dot}" aria-hidden="true"></span>
                <span>${st.label}</span>
              </span>
            </div>

            <h1 class="font-headline text-display-lg-mobile text-light-inverse-on-surface leading-tight text-balance">${U.escapeHtml(product.name)}</h1>

            <span class="font-headline text-headline-lg text-light-inverse-primary tabular-nums">${U.formatSum(product.price)}</span>

            <p class="font-body text-body-lg text-light-inverse-on-surface/80 leading-relaxed text-pretty">
              ${U.escapeHtml(product.description || product.shortDesc)}
            </p>
          </div>

          <div class="flex flex-col gap-5 pt-5 border-t border-light-inverse-on-surface/15">
            <div class="flex items-center justify-between">
              <span class="font-title text-title-lg text-light-inverse-on-surface">Miqdori</span>
              <div class="flex items-center gap-4">
                <button id="qty-minus" type="button" ${disabled ? "disabled" : ""} aria-label="Kamaytirish" class="inline-flex items-center justify-center w-14 h-14 rounded-full bg-light-inverse-on-surface/15 border border-light-inverse-on-surface/20 text-light-inverse-on-surface active:scale-95 transition-transform">
                  <span class="material-symbols-outlined text-[26px]" aria-hidden="true">remove</span>
                </button>
                <span id="qty-val" class="font-headline text-headline-lg text-light-inverse-on-surface w-10 text-center tabular-nums">${detailQty}</span>
                <button id="qty-plus" type="button" ${disabled ? "disabled" : ""} aria-label="Oshirish" class="inline-flex items-center justify-center w-14 h-14 rounded-full bg-light-primary text-light-surface shadow-[0_3px_10px_rgba(255,155,61,0.32)] active:scale-95 transition-transform">
                  <span class="material-symbols-outlined text-[28px]" aria-hidden="true">add</span>
                </button>
              </div>
            </div>

            <button id="add-to-cart-btn" type="button" ${disabled ? "disabled" : ""} class="w-full inline-flex items-center justify-center gap-2.5 min-h-16 px-5 py-4 rounded-full ${disabled ? "bg-light-outline text-light-surface cursor-not-allowed" : "bg-light-primary text-light-on-primary shadow-[0_4px_14px_rgba(255,155,61,0.34)] active:scale-[0.99]"} font-label text-title-md transition-transform duration-state-change">
              <span class="material-symbols-outlined text-[24px]" aria-hidden="true">add_shopping_cart</span>
              <span id="cta-label">${disabled ? "Hozircha mavjud emas" : `Savatga qo‘shish · ${U.formatSum(detailQty * product.price)}`}</span>
            </button>
          </div>
        </main>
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
      <div class="min-h-screen max-w-[430px] mx-auto bg-light-surface flex flex-col pb-32">
        <header class="sticky top-0 z-30 bg-light-surface/95 backdrop-blur-md px-gutter-lg pt-4 pb-3 flex items-center justify-between gap-3">
          <h1 class="font-headline text-display-lg-mobile text-light-on-surface">Savat</h1>
          <span id="cart-items-pill" class="px-3.5 py-1.5 rounded-full bg-light-surface-container-highest font-label text-label-md text-light-on-surface tabular-nums">${units} dona mahsulot</span>
        </header>

        <main class="flex-1 px-gutter-lg pt-2 pb-6 flex flex-col gap-3.5">
          ${cart.length === 0 ? `
            <section class="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-8 shadow-[0_6px_24px_rgba(36,36,36,0.05)] flex flex-col items-center text-center gap-3 mt-4">
              <div class="w-16 h-16 rounded-full bg-light-surface-container-low flex items-center justify-center text-light-outline">
                <span class="material-symbols-outlined text-[34px]">shopping_bag</span>
              </div>
              <h2 class="font-headline text-headline-md text-light-on-surface">Savatingiz bo‘sh</h2>
              <p class="font-body text-body-md text-light-on-surface-variant">Katalogdan kerakli qurilish mahsulotlarini tanlang.</p>
              <a href="${activeSec ? "#catalog" : "#sections"}" class="mt-2 inline-flex items-center justify-center min-h-12 px-6 py-3 rounded-full bg-light-primary text-light-on-primary font-label text-label-lg">Katalogga o‘tish</a>
            </section>
          ` : `
            ${cart.map((item) => `
              <article class="cart-row bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-3.5 shadow-[0_6px_24px_rgba(36,36,36,0.05)] flex items-center gap-3.5" data-id="${U.escapeHtml(item.productId)}">
                <img src="${U.escapeHtml(item.image)}" alt="${U.escapeHtml(item.name)}" class="w-[88px] h-[88px] rounded-lg bg-light-surface-container-low object-cover shrink-0">
                <div class="flex-1 flex flex-col gap-1.5 min-w-0">
                  <div class="flex items-start justify-between gap-2">
                    <h2 class="font-title text-title-md text-light-on-surface leading-snug">${U.escapeHtml(item.name)}</h2>
                    <button type="button" class="remove-btn text-light-outline hover:text-light-error p-1.5 rounded-full shrink-0" aria-label="O‘chirish">
                      <span class="material-symbols-outlined text-[22px]" aria-hidden="true">delete</span>
                    </button>
                  </div>
                  <span class="font-headline text-title-lg text-light-on-surface tabular-nums">${U.formatSum(item.price)}</span>
                  <div class="flex items-center justify-between gap-2 pt-1">
                    <div class="flex items-center gap-3">
                      <button type="button" aria-label="Kamaytirish" class="row-minus w-12 h-12 rounded-full bg-light-primary text-light-surface inline-flex items-center justify-center shadow-[0_2px_8px_rgba(32,32,32,0.16)] active:scale-95">
                        <span class="material-symbols-outlined text-[24px]" aria-hidden="true">remove</span>
                      </button>
                      <span class="row-qty font-headline text-headline-md w-8 text-center tabular-nums">${item.qty}</span>
                      <button type="button" aria-label="Oshirish" class="row-plus w-12 h-12 rounded-full bg-light-primary text-light-surface inline-flex items-center justify-center active:scale-95">
                        <span class="material-symbols-outlined text-[26px]" aria-hidden="true">add</span>
                      </button>
                    </div>
                    <span class="font-label text-label-md text-light-on-surface-variant tabular-nums">${U.formatSum(item.price * item.qty)}</span>
                  </div>
                </div>
              </article>
            `).join("")}

            <section class="bg-light-inverse-surface text-light-inverse-on-surface rounded-xl p-5 shadow-[0_10px_30px_rgba(36,36,36,0.16)] flex flex-col gap-4 mt-1">
              <div class="flex items-center justify-between gap-2">
                <span class="font-headline text-headline-md text-light-inverse-on-surface">Jami</span>
                <span id="total-val" class="font-headline text-display-lg-mobile text-light-inverse-primary tabular-nums">${U.formatSum(total)}</span>
              </div>
              <a href="#checkout" class="w-full inline-flex items-center justify-center gap-2 min-h-16 px-6 py-4 rounded-full bg-light-primary text-light-on-primary font-label text-title-lg shadow-[0_6px_20px_rgba(255,157,66,0.38)]">
                <span>Buyurtma berish</span>
              </a>
            </section>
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
      <div class="min-h-screen max-w-[430px] mx-auto bg-light-surface flex flex-col">
        <header class="sticky top-0 z-30 bg-light-surface/95 backdrop-blur-md px-gutter-lg pt-4 pb-3 flex items-center gap-3.5">
          <a href="#cart" aria-label="Savatga qaytish" class="inline-flex items-center justify-center w-12 h-12 rounded-full bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface shadow-sm shrink-0">
            <span class="material-symbols-outlined text-[22px]" aria-hidden="true">arrow_back</span>
          </a>
          <h1 class="font-headline text-display-lg-mobile text-light-on-surface">Buyurtma berish</h1>
        </header>

        <main class="flex-1 px-gutter-lg pt-2 pb-8 flex flex-col gap-4">
          <form id="checkout-form" class="flex flex-col gap-4" novalidate>
            <section class="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-5 shadow-[0_6px_24px_rgba(36,36,36,0.05)] flex flex-col gap-4">
              <label class="flex flex-col gap-2">
                <span class="font-title text-title-md text-light-on-surface">Ism</span>
                <input id="cust-name" type="text" required value="${U.escapeHtml(savedProfile.name)}" placeholder="Ismingiz" class="w-full min-h-[52px] px-4 py-3 rounded-md bg-light-surface-container-low border border-light-outline-variant text-body-lg text-light-on-surface placeholder:text-light-outline focus:border-light-primary focus:ring-1 focus:ring-light-primary">
              </label>

              <label class="flex flex-col gap-2">
                <span class="font-title text-title-md text-light-on-surface">Telefon raqam</span>
                <input id="cust-phone" type="tel" required inputmode="tel" value="${U.escapeHtml(savedProfile.phone)}" placeholder="+998 XX XXX XX XX" class="w-full min-h-[52px] px-4 py-3 rounded-md bg-light-surface-container-low border border-light-outline-variant text-body-lg text-light-on-surface tabular-nums placeholder:text-light-outline focus:border-light-primary focus:ring-1 focus:ring-light-primary">
              </label>

              <label class="flex flex-col gap-2">
                <span class="font-title text-title-md text-light-on-surface">Izoh (ixtiyoriy)</span>
                <textarea id="cust-note" rows="2" placeholder="Masalan: Bo‘yoqni tekshirib bering" class="w-full px-4 py-3 rounded-md bg-light-surface-container-low border border-light-outline-variant text-body-lg text-light-on-surface placeholder:text-light-outline focus:border-light-primary focus:ring-1 focus:ring-light-primary"></textarea>
              </label>

              <p id="checkout-error" class="hidden text-body-md text-light-error font-semibold"></p>
            </section>

            <section class="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-5 shadow-[0_6px_24px_rgba(36,36,36,0.05)] flex flex-col gap-3">
              <div class="flex items-start gap-3.5 p-4 rounded-lg border-2 border-light-primary bg-light-primary-container">
                <span class="w-4 h-4 mt-1 rounded-full bg-brand-orange shrink-0" aria-hidden="true"></span>
                <div class="flex flex-col gap-1">
                  <span class="font-headline text-title-lg text-light-on-primary-container">Kassadan olish</span>
                  <p class="font-body text-body-lg text-light-on-primary-container/85 text-pretty">${U.escapeHtml(state.settings.pickupNote)}</p>
                </div>
              </div>
            </section>

            <section class="bg-light-inverse-surface text-light-inverse-on-surface rounded-xl p-5 shadow-[0_10px_30px_rgba(36,36,36,0.16)] flex flex-col gap-4">
              <div class="flex items-center justify-between gap-2">
                <div class="flex flex-col">
                  <span class="font-body text-body-md text-light-inverse-on-surface/75">${units} ta mahsulot</span>
                  <span class="font-headline text-headline-md text-light-inverse-on-surface">Jami</span>
                </div>
                <span class="font-headline text-display-lg-mobile text-light-inverse-primary tabular-nums">${U.formatSum(total)}</span>
              </div>

              <button id="submit-order-btn" type="submit" class="w-full inline-flex items-center justify-center gap-2 min-h-16 px-6 py-4 rounded-full bg-light-primary text-light-on-primary font-label text-title-lg shadow-[0_6px_20px_rgba(255,157,66,0.38)] active:scale-[0.99] transition-transform duration-state-change">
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
        <div class="min-h-screen max-w-[430px] mx-auto bg-light-surface flex flex-col pb-36">
          <header class="sticky top-0 z-30 bg-light-surface/95 backdrop-blur-md px-gutter-lg pt-4 pb-3">
            <h1 class="font-headline text-display-lg-mobile text-light-on-surface">Buyurtma holati</h1>
          </header>
          <main class="flex-1 px-gutter-lg pt-4">
            <section class="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-8 text-center flex flex-col items-center gap-3 shadow-[0_6px_24px_rgba(36,36,36,0.05)]">
              <div class="w-16 h-16 rounded-full bg-light-surface-container-low flex items-center justify-center text-light-outline">
                <span class="material-symbols-outlined text-[32px]">receipt_long</span>
              </div>
              <h2 class="font-headline text-headline-md text-light-on-surface">Hozircha buyurtma yo‘q</h2>
              <p class="font-body text-body-md text-light-on-surface-variant">Mahsulotlarni savatga qo‘shib buyurtma bering, holatini shu yerdan real vaqtda kuzatasiz.</p>
              <a href="${activeSec ? "#catalog" : "#sections"}" class="mt-2 inline-flex items-center justify-center min-h-12 px-6 py-3 rounded-full bg-light-primary text-light-on-primary font-label text-label-lg">Katalogga qaytish</a>
            </section>
          </main>
          ${renderBottomNav("status")}
        </div>
      `;
      return;
    }

    const st = order.status; // accepted | preparing | ready | completed
    let bannerIcon = "receipt_long";
    let bannerWrap = "bg-light-primary text-light-on-primary shadow-[0_4px_14px_rgba(255,157,66,0.35)]";
    let bannerTitle = "Buyurtmangiz qabul qilindi!";
    let bannerSub = "Buyurtmangiz omborga yuborildi.";

    if (st === "preparing") {
      bannerIcon = "inventory_2";
      bannerWrap = "bg-warning-container text-on-warning-container";
      bannerTitle = "Buyurtmangiz tayyorlanmoqda";
      bannerSub = "Omborchi mahsulotlaringizni yig‘moqda.";
    } else if (st === "ready" || st === "completed") {
      bannerIcon = "check_circle";
      bannerWrap = "bg-success-container text-on-success-container";
      bannerTitle = st === "completed" ? "Buyurtma topshirildi!" : "Buyurtmangiz tayyor!";
      bannerSub = st === "completed"
        ? "Xaridingiz uchun rahmat!"
        : "Mahsulotlaringizni kassadan oling va to‘lov qiling.";
    }

    const step1Active = st === "accepted";
    const step2Active = st === "preparing";
    const step2Done = st === "ready" || st === "completed";
    const step3Active = st === "ready" || st === "completed";

    const idleCls = "bg-light-surface-container-low border border-light-outline-variant text-light-on-surface";
    const s1Cls = step1Active
      ? "bg-light-primary text-light-on-primary shadow-[0_4px_14px_rgba(255,157,66,0.28)]"
      : "bg-light-primary-container border border-light-primary text-light-on-primary-container";
    const s2Cls = step2Active
      ? "bg-warning-container border border-warning text-on-warning-container"
      : step2Done
        ? "bg-warning-container/60 border border-warning/50 text-on-warning-container"
        : idleCls;
    const s3Cls = step3Active
      ? "bg-success-container border border-success text-on-success-container"
      : idleCls;

    app.innerHTML = `
      <div class="min-h-screen max-w-[430px] mx-auto bg-light-surface flex flex-col pb-36">
        <header class="sticky top-0 z-30 bg-light-surface/95 backdrop-blur-md px-gutter-lg pt-4 pb-3 flex items-center justify-between gap-3">
          <h1 class="font-headline text-display-lg-mobile text-light-on-surface">Buyurtma holati</h1>
          <span class="px-3.5 py-1.5 rounded-full bg-light-surface-container-highest font-mono text-mono-md text-light-on-surface tabular-nums">№${order.orderNumber}</span>
        </header>

        <main class="flex-1 px-gutter-lg pt-2 pb-6 flex flex-col gap-4">
          ${myOrders.length > 1 ? `
            <div class="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5">
              ${myOrders.map((o) => `
                <a href="#status/${encodeURIComponent(o.id)}" class="px-3.5 py-1.5 rounded-full font-mono text-label-md shrink-0 ${o.id === order.id ? "bg-light-inverse-surface text-light-inverse-on-surface" : "bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface"}">№${o.orderNumber}</a>
              `).join("")}
            </div>
          ` : ""}

          <section class="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-6 shadow-[0_6px_24px_rgba(37,37,37,0.05)] flex flex-col items-center text-center gap-2.5">
            <div class="w-16 h-16 rounded-full ${bannerWrap} flex items-center justify-center mb-1">
              <span class="material-symbols-outlined text-[32px]" aria-hidden="true">${bannerIcon}</span>
            </div>
            <h2 class="font-headline text-headline-lg text-light-on-surface">${bannerTitle}</h2>
            <span class="font-mono text-title-lg text-light-on-surface tabular-nums">Buyurtma №${order.orderNumber}</span>
            <p class="font-body text-body-lg text-light-on-surface-variant text-pretty">${bannerSub}</p>
          </section>

          <section class="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-5 shadow-[0_6px_24px_rgba(37,37,37,0.05)] flex flex-col gap-3.5">
            <div class="flex items-center justify-between">
              <h3 class="font-headline text-title-lg text-light-on-surface">Holat</h3>
              <span class="inline-flex items-center gap-1.5 font-label text-label-sm text-success">
                <span class="w-2 h-2 rounded-full bg-success animate-pulse"></span>
                Jonli kuzatuv
              </span>
            </div>

            <div class="flex flex-col gap-2.5">
              <div class="flex items-center justify-between p-4 rounded-lg ${s1Cls}">
                <div class="flex items-center gap-3">
                  <span class="w-3.5 h-3.5 rounded-full bg-light-on-primary shrink-0"></span>
                  <span class="font-title text-title-md">Qabul qilindi</span>
                </div>
                <span class="font-label text-label-md tabular-nums">${U.formatTime(order.createdAt)}</span>
              </div>

              <div class="flex items-center justify-between p-4 rounded-lg ${s2Cls}">
                <div class="flex items-center gap-3">
                  <span class="w-3.5 h-3.5 rounded-full bg-warning shrink-0"></span>
                  <span class="font-title text-title-md">Tayyorlanmoqda</span>
                </div>
                <span class="font-label text-label-md tabular-nums">${order.preparingAt ? U.formatTime(order.preparingAt) : "Kutilmoqda"}</span>
              </div>

              <div class="flex items-center justify-between p-4 rounded-lg ${s3Cls}">
                <div class="flex items-center gap-3">
                  <span class="w-3.5 h-3.5 rounded-full bg-success shrink-0"></span>
                  <span class="font-title text-title-md">${st === "completed" ? "Topshirildi" : "Tayyor"}</span>
                </div>
                <span class="font-label text-label-md tabular-nums">${order.readyAt ? U.formatTime(order.readyAt) : "—"}</span>
              </div>
            </div>
          </section>

          <section class="bg-light-inverse-surface text-light-inverse-on-surface rounded-xl p-5 shadow-[0_10px_30px_rgba(36,36,36,0.16)] flex flex-col gap-3">
            <div class="flex items-center justify-between">
              <h3 class="font-headline text-title-lg text-light-inverse-on-surface">Buyurtma tarkibi</h3>
              <span class="font-label text-label-md text-light-inverse-primary">${U.escapeHtml(order.pickupMethod)}</span>
            </div>
            <ul class="flex flex-col gap-2 text-body-lg text-light-inverse-on-surface/85 border-t border-light-inverse-on-surface/15 pt-3">
              ${order.items.map((it) => `
                <li class="flex justify-between gap-2">
                  <span>${U.escapeHtml(it.name)}</span>
                  <span class="tabular-nums shrink-0">${it.qty} dona</span>
                </li>
              `).join("")}
            </ul>
            ${order.note ? `
              <div class="text-body-sm text-light-inverse-on-surface/75 border-t border-light-inverse-on-surface/10 pt-2">
                Izoh: ${U.escapeHtml(order.note)}
              </div>
            ` : ""}
            <div class="flex items-center justify-between pt-3 border-t border-light-inverse-on-surface/15">
              <span class="font-headline text-headline-md text-light-inverse-on-surface">Jami</span>
              <span class="font-headline text-headline-lg text-light-inverse-primary tabular-nums">${U.formatSum(order.total)}</span>
            </div>
          </section>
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
  }).catch((error) => {
    // Do not leave the customer screen stuck on "Yuklanmoqda..."
    // when Firebase is unavailable or its read rules are not published.
    console.error("DOM STROY Firebase initialization failed:", error);
    store.mode = "local";
    store.loadLocal();
    render();
    showToast("Firebase ulanmagan. Vaqtincha lokal rejim.");
  });
})();
