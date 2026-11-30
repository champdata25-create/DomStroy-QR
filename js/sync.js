/**
 * DOM STROY — Unified Data & Real-Time Sync Layer
 * Modes:
 *   1. "server"   -> Built-in Node.js backend (/api/* + SSE)
 *   2. "firebase" -> Firebase Realtime Database REST + SSE (for GitHub Pages multi-device sync)
 *   3. "local"    -> localStorage + BroadcastChannel (same-browser demo mode)
 */
(function (global) {
  const LOCAL_KEY = "dom_stroy_state_v1";
  const FB_KEY = "dom_stroy_firebase_url";
  const CART_KEY = "dom_stroy_cart_v1";
  const MY_ORDERS_KEY = "dom_stroy_my_orders_v1";
  const SECTION_KEY = "dom_stroy_active_section_v1";

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatSum(n) {
    const num = Math.round(Number(n) || 0);
    return num.toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ") + " so‘m";
  }

  function formatTime(iso) {
    if (!iso) return "—";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "—";
    return d.toLocaleTimeString("uz-UZ", { hour: "2-digit", minute: "2-digit", hour12: false });
  }

  function compressImageFile(file, maxDim = 640, quality = 0.8) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("Rasm o‘qishda xatolik"));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error("Noto‘g‘ri rasm formati"));
        img.onload = () => {
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            if (width >= height) {
              height = Math.round((height * maxDim) / width);
              width = maxDim;
            } else {
              width = Math.round((width * maxDim) / height);
              height = maxDim;
            }
          }
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          ctx.fillStyle = "#F4F5F7";
          ctx.fillRect(0, 0, width, height);
          ctx.drawImage(img, 0, 0, width, height);
          let out = canvas.toDataURL("image/webp", quality);
          if (!out.startsWith("data:image/webp")) {
            out = canvas.toDataURL("image/jpeg", quality);
          }
          resolve(out);
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function normalizeFirebaseUrl(raw) {
    const trimmed = String(raw || "").trim().replace(/\/+$/, "");
    if (!trimmed) return "";
    if (!/^https:\/\/[a-z0-9-]+\.(firebaseio\.com|firebasedatabase\.app)$/i.test(trimmed)) {
      return trimmed.startsWith("https://") ? trimmed : "";
    }
    return trimmed;
  }

  function defaultState() {
    const seed = global.DOM_STROY_SEED || { sections: [], products: [], orders: [], nextOrderNumber: 1049 };
    const cfg = global.DOM_STROY_CONFIG || {};
    return {
      sections: clone(seed.sections),
      products: clone(seed.products),
      orders: clone(seed.orders),
      nextOrderNumber: seed.nextOrderNumber || 1049,
      settings: {
        storeName: cfg.storeName || "DOM STROY",
        storeSubtitle: cfg.storeSubtitle || "QURILISH MAHSULOTLARI",
        pickupNote: cfg.pickupNote || "Buyurtma tayyor bo‘lgach, kassadan olib, to‘lov qilasiz.",
        publicBaseUrl: ""
      }
    };
  }

  function normalizeState(raw) {
    const base = defaultState();
    if (!raw || typeof raw !== "object") return base;
    const sections = Array.isArray(raw.sections) && raw.sections.length
      ? raw.sections
      : raw.sections && typeof raw.sections === "object"
        ? Object.values(raw.sections)
        : base.sections;
    const products = Array.isArray(raw.products)
      ? raw.products
      : raw.products && typeof raw.products === "object"
        ? Object.values(raw.products)
        : base.products;
    const orders = Array.isArray(raw.orders)
      ? raw.orders
      : raw.orders && typeof raw.orders === "object"
        ? Object.values(raw.orders)
        : [];
    orders.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    return {
      sections,
      products,
      orders,
      nextOrderNumber: Number(raw.nextOrderNumber) || base.nextOrderNumber,
      settings: { ...base.settings, ...(raw.settings || {}) }
    };
  }

  class DomStroyStore {
    constructor() {
      this.mode = "local";
      this.firebaseUrl = "";
      this.state = defaultState();
      this.listeners = new Set();
      this.channel = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("dom-stroy-sync") : null;
      this.sse = null;
      this.pollTimer = null;
      this.networkInfo = null;
    }

    onChange(fn) {
      this.listeners.add(fn);
      return () => this.listeners.delete(fn);
    }

    emit() {
      for (const fn of this.listeners) {
        try { fn(this.state, this.mode); } catch (e) { console.error(e); }
      }
    }

    getFirebaseUrl() {
      const params = new URLSearchParams(window.location.search);
      const urlParam = normalizeFirebaseUrl(params.get("db"));
      if (urlParam) {
        localStorage.setItem(FB_KEY, urlParam);
        return urlParam;
      }
      const saved = normalizeFirebaseUrl(localStorage.getItem(FB_KEY));
      if (saved) return saved;
      const cfg = normalizeFirebaseUrl((global.DOM_STROY_CONFIG || {}).firebaseDbUrl);
      return cfg;
    }

    async setFirebaseUrl(rawUrl) {
      const cleaned = normalizeFirebaseUrl(rawUrl);
      if (cleaned) {
        localStorage.setItem(FB_KEY, cleaned);
      } else {
        localStorage.removeItem(FB_KEY);
      }
      this.teardownWatchers();
      await this.init();
      return this.mode;
    }

    teardownWatchers() {
      if (this.sse) {
        this.sse.close();
        this.sse = null;
      }
      if (this.pollTimer) {
        clearInterval(this.pollTimer);
        this.pollTimer = null;
      }
    }

    async init() {
      this.teardownWatchers();
      // 1. Probe local Node server if running on http/https (not file://)
      if (window.location.protocol.startsWith("http")) {
        try {
          const ctrl = new AbortController();
          const t = setTimeout(() => ctrl.abort(), 1100);
          const res = await fetch("api/health", { signal: ctrl.signal, cache: "no-store" });
          clearTimeout(t);
          if (res.ok) {
            const health = await res.json();
            if (health && health.ok) {
              this.mode = "server";
              this.networkInfo = health;
              await this.refresh();
              this.startServerEvents();
              return this.state;
            }
          }
        } catch (_) {
          // Static host (GitHub Pages, etc.)
        }
      }

      // 2. Check Firebase Realtime DB
      const fbUrl = this.getFirebaseUrl();
      if (fbUrl) {
        this.mode = "firebase";
        this.firebaseUrl = fbUrl;
        await this.refresh();
        this.startFirebaseEvents();
        return this.state;
      }

      // 3. Fallback localStorage + BroadcastChannel
      this.mode = "local";
      this.firebaseUrl = "";
      this.loadLocal();
      this.startLocalWatchers();
      this.emit();
      return this.state;
    }

    loadLocal() {
      try {
        const raw = localStorage.getItem(LOCAL_KEY);
        if (!raw) {
          this.state = defaultState();
          localStorage.setItem(LOCAL_KEY, JSON.stringify(this.state));
        } else {
          this.state = normalizeState(JSON.parse(raw));
        }
      } catch (_) {
        this.state = defaultState();
      }
    }

    saveLocal() {
      localStorage.setItem(LOCAL_KEY, JSON.stringify(this.state));
      if (this.channel) {
        this.channel.postMessage({ type: "state-updated" });
      }
      this.emit();
    }

    startLocalWatchers() {
      if (this.channel && !this._channelBound) {
        this._channelBound = true;
        this.channel.onmessage = () => {
          if (this.mode === "local") {
            this.loadLocal();
            this.emit();
          }
        };
      }
      if (!this._storageBound) {
        this._storageBound = true;
        window.addEventListener("storage", (e) => {
          if (e.key === LOCAL_KEY && this.mode === "local") {
            this.loadLocal();
            this.emit();
          }
        });
      }
    }

    startServerEvents() {
      if (typeof EventSource !== "undefined") {
        this.sse = new EventSource("api/events");
        this.sse.onmessage = (ev) => {
          try {
            const data = JSON.parse(ev.data);
            this.state = normalizeState(data);
            this.emit();
          } catch (_) {}
        };
        this.sse.onerror = () => {
          // Keep fallback poll active
        };
      }
      this.pollTimer = setInterval(() => this.refresh(), 5000);
    }

    startFirebaseEvents() {
      if (typeof EventSource !== "undefined") {
        try {
          this.sse = new EventSource(`${this.firebaseUrl}/domstroy.json`);
          const onFb = () => this.refresh();
          this.sse.addEventListener("put", onFb);
          this.sse.addEventListener("patch", onFb);
        } catch (_) {}
      }
      this.pollTimer = setInterval(() => this.refresh(), 3000);
    }

    async refresh() {
      if (this.mode === "server") {
        const res = await fetch("api/state", { cache: "no-store" });
        if (res.ok) {
          this.state = normalizeState(await res.json());
          this.emit();
        }
        return this.state;
      }
      if (this.mode === "firebase") {
        const res = await fetch(`${this.firebaseUrl}/domstroy.json`, { cache: "no-store" });
        if (!res.ok) throw new Error("Firebase ulanish xatosi");
        const data = await res.json();
        if (!data) {
          this.state = defaultState();
          await this.pushFirebaseFull(this.state);
        } else {
          this.state = normalizeState(data);
        }
        this.emit();
        return this.state;
      }
      this.loadLocal();
      this.emit();
      return this.state;
    }

    async pushFirebaseFull(nextState) {
      const res = await fetch(`${this.firebaseUrl}/domstroy.json`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(nextState)
      });
      if (!res.ok) throw new Error("Firebase yozish xatosi");
      this.state = normalizeState(nextState);
      this.emit();
    }

    async saveProduct(product) {
      const isEdit = Boolean(product.id);
      const record = {
        id: product.id || `p-${product.sectionId}-${Date.now()}`,
        sectionId: product.sectionId,
        subcategory: (product.subcategory || "").trim(),
        brand: (product.brand || "DOM STROY").trim(),
        name: (product.name || "").trim(),
        shortDesc: (product.shortDesc || "").trim(),
        description: (product.description || product.shortDesc || "").trim(),
        price: Math.max(0, Math.round(Number(product.price) || 0)),
        stockStatus: product.stockStatus || "in_stock",
        image: product.image || "assets/images/paint-bucket-10l.png"
      };

      if (this.mode === "server") {
        const res = await fetch(isEdit ? `api/products/${encodeURIComponent(record.id)}` : "api/products", {
          method: isEdit ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(record)
        });
        if (!res.ok) throw new Error("Saqlashda xatolik");
        await this.refresh();
        return record;
      }

      const idx = this.state.products.findIndex((p) => p.id === record.id);
      const products = clone(this.state.products);
      if (idx >= 0) products[idx] = record;
      else products.unshift(record);

      if (this.mode === "firebase") {
        await fetch(`${this.firebaseUrl}/domstroy/products.json`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(products)
        });
        await this.refresh();
        return record;
      }

      this.state.products = products;
      this.saveLocal();
      return record;
    }

    async deleteProduct(productId) {
      if (this.mode === "server") {
        await fetch(`api/products/${encodeURIComponent(productId)}`, { method: "DELETE" });
        await this.refresh();
        return;
      }
      const products = this.state.products.filter((p) => p.id !== productId);
      if (this.mode === "firebase") {
        await fetch(`${this.firebaseUrl}/domstroy/products.json`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(products)
        });
        await this.refresh();
        return;
      }
      this.state.products = products;
      this.saveLocal();
    }

    async createOrder({ sectionId, customerName, customerPhone, note, items }) {
      const total = items.reduce((s, it) => s + it.price * it.qty, 0);
      if (this.mode === "server") {
        const res = await fetch("api/orders", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sectionId, customerName, customerPhone, note, items })
        });
        if (!res.ok) throw new Error("Buyurtma yuborilmadi");
        const order = await res.json();
        await this.refresh();
        return order;
      }

      if (this.mode === "firebase") {
        await this.refresh();
      } else {
        this.loadLocal();
      }

      const orderNumber = this.state.nextOrderNumber || 1049;
      const order = {
        id: `ord-${orderNumber}-${Date.now().toString(36)}`,
        orderNumber,
        sectionId: sectionId || "01",
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        note: (note || "").trim(),
        pickupMethod: "Kassadan olish",
        status: "accepted",
        createdAt: new Date().toISOString(),
        preparingAt: null,
        readyAt: null,
        completedAt: null,
        total,
        items: items.map((it) => ({
          productId: it.productId,
          name: it.name,
          price: it.price,
          qty: it.qty,
          image: it.image,
          checked: false
        }))
      };

      const nextOrders = [order, ...clone(this.state.orders)];
      const nextNum = orderNumber + 1;

      if (this.mode === "firebase") {
        await fetch(`${this.firebaseUrl}/domstroy.json`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ orders: nextOrders, nextOrderNumber: nextNum })
        });
        await this.refresh();
        return order;
      }

      this.state.orders = nextOrders;
      this.state.nextOrderNumber = nextNum;
      this.saveLocal();
      return order;
    }

    async updateOrder(orderId, patch) {
      if (this.mode === "server") {
        const res = await fetch(`api/orders/${encodeURIComponent(orderId)}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(patch)
        });
        if (!res.ok) throw new Error("Buyurtma yangilanmadi");
        await this.refresh();
        return;
      }

      const orders = clone(this.state.orders);
      const target = orders.find((o) => o.id === orderId);
      if (!target) return;

      if (patch.status && patch.status !== target.status) {
        target.status = patch.status;
        const now = new Date().toISOString();
        if (patch.status === "preparing" && !target.preparingAt) target.preparingAt = now;
        if (patch.status === "ready") {
          if (!target.preparingAt) target.preparingAt = now;
          target.readyAt = now;
          target.items.forEach((it) => { it.checked = true; });
        }
        if (patch.status === "completed") target.completedAt = now;
      }
      if (Array.isArray(patch.items)) {
        target.items = patch.items;
      }

      if (this.mode === "firebase") {
        await fetch(`${this.firebaseUrl}/domstroy/orders.json`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(orders)
        });
        await this.refresh();
        return;
      }

      this.state.orders = orders;
      this.saveLocal();
    }

    async saveSettings(settingsPatch) {
      const merged = { ...this.state.settings, ...settingsPatch };
      if (this.mode === "server") {
        await fetch("api/settings", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(merged)
        });
        await this.refresh();
        return;
      }
      if (this.mode === "firebase") {
        await fetch(`${this.firebaseUrl}/domstroy/settings.json`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(merged)
        });
        await this.refresh();
        return;
      }
      this.state.settings = merged;
      this.saveLocal();
    }

    async saveSections(sections) {
      if (this.mode === "server") {
        await fetch("api/sections", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(sections)
        });
        await this.refresh();
        return;
      }
      if (this.mode === "firebase") {
        await fetch(`${this.firebaseUrl}/domstroy/sections.json`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(sections)
        });
        await this.refresh();
        return;
      }
      this.state.sections = sections;
      this.saveLocal();
    }

    async importFullState(data) {
      const normalized = normalizeState(data);
      if (this.mode === "server") {
        await fetch("api/import", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(normalized)
        });
        await this.refresh();
        return;
      }
      if (this.mode === "firebase") {
        await this.pushFirebaseFull(normalized);
        return;
      }
      this.state = normalized;
      this.saveLocal();
    }
  }

  // Client cart & customer order-tracking helpers
  function getCart() {
    try {
      return JSON.parse(localStorage.getItem(CART_KEY) || "[]");
    } catch (_) {
      return [];
    }
  }

  function setCart(items) {
    localStorage.setItem(CART_KEY, JSON.stringify(items));
  }

  function getMyOrderIds() {
    try {
      return JSON.parse(localStorage.getItem(MY_ORDERS_KEY) || "[]");
    } catch (_) {
      return [];
    }
  }

  function addMyOrderId(id) {
    const ids = getMyOrderIds().filter((x) => x !== id);
    ids.unshift(id);
    localStorage.setItem(MY_ORDERS_KEY, JSON.stringify(ids.slice(0, 15)));
  }

  function getActiveSectionId() {
    return localStorage.getItem(SECTION_KEY) || "";
  }

  function setActiveSectionId(id) {
    if (id) localStorage.setItem(SECTION_KEY, id);
  }

  global.DOM_STROY_UTILS = {
    escapeHtml,
    formatSum,
    formatTime,
    compressImageFile,
    getCart,
    setCart,
    getMyOrderIds,
    addMyOrderId,
    getActiveSectionId,
    setActiveSectionId
  };

  global.domStroyStore = new DomStroyStore();
})(window);
