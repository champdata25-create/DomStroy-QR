const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const vm = require("node:vm");

const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, "data");
const DB_FILE = path.join(DATA_DIR, "db.json");
const PORT = Number(process.env.PORT) || 3000;

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp"
};

function loadSeed() {
  const seedCode = fs.readFileSync(path.join(ROOT, "js", "seed.js"), "utf8");
  const sandbox = { window: {} };
  vm.runInNewContext(seedCode, sandbox);
  const seed = sandbox.window.DOM_STROY_SEED;
  return {
    sections: seed.sections,
    products: seed.products,
    orders: seed.orders,
    nextOrderNumber: seed.nextOrderNumber || 1049,
    settings: {
      storeName: "DOM STROY",
      storeSubtitle: "QURILISH MAHSULOTLARI",
      pickupNote: "Buyurtma tayyor bo‘lgach, kassadan olib, to‘lov qilasiz.",
      publicBaseUrl: ""
    }
  };
}

function readDb() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DB_FILE)) {
    const initial = loadSeed();
    fs.writeFileSync(DB_FILE, JSON.stringify(initial, null, 2), "utf8");
    return initial;
  }
  try {
    return JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
  } catch (_) {
    return loadSeed();
  }
}

let dbState = readDb();
const sseClients = new Set();

function writeDb(nextState) {
  dbState = nextState;
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(DB_FILE, JSON.stringify(dbState, null, 2), "utf8");
  const payload = `data: ${JSON.stringify(dbState)}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(payload);
    } catch (_) {
      sseClients.delete(res);
    }
  }
}

function getLanIp() {
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const iface of nets[name] || []) {
      if (iface.family === "IPv4" && !iface.internal) {
        return iface.address;
      }
    }
  }
  return "localhost";
}

function sendJson(res, status, data) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  res.end(JSON.stringify(data));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on("data", (c) => {
      total += c.length;
      if (total > 5 * 1024 * 1024) {
        reject(new Error("Payload too large"));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on("end", () => {
      try {
        const raw = Buffer.concat(chunks).toString("utf8");
        resolve(raw ? JSON.parse(raw) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on("error", reject);
  });
}

function serveStatic(reqPath, res) {
  let clean = reqPath === "/" ? "/index.html" : reqPath;
  if (clean === "/admin") clean = "/admin.html";

  const allowedExact = new Set(["/index.html", "/admin.html"]);
  const allowedPrefixes = ["/css/", "/js/", "/assets/"];
  const isAllowed =
    allowedExact.has(clean) ||
    allowedPrefixes.some((p) => clean.startsWith(p));

  if (!isAllowed) {
    res.writeHead(404);
    res.end("Not found");
    return;
  }

  const resolved = path.normalize(path.join(ROOT, clean));
  if (!resolved.startsWith(ROOT) || !fs.existsSync(resolved) || fs.statSync(resolved).isDirectory()) {
    res.writeHead(404);
    res.end("Not found");
    return;
  }

  const ext = path.extname(resolved).toLowerCase();
  res.writeHead(200, { "Content-Type": MIME_TYPES[ext] || "application/octet-stream" });
  fs.createReadStream(resolved).pipe(res);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  const pathname = url.pathname;

  try {
    if (req.method === "GET" && pathname === "/api/health") {
      const ip = getLanIp();
      return sendJson(res, 200, {
        ok: true,
        lanIp: ip,
        lanUrl: `http://${ip}:${PORT}`
      });
    }

    if (req.method === "GET" && pathname === "/api/state") {
      return sendJson(res, 200, dbState);
    }

    if (req.method === "GET" && pathname === "/api/events") {
      res.writeHead(200, {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive"
      });
      res.write(`data: ${JSON.stringify(dbState)}\n\n`);
      sseClients.add(res);
      req.on("close", () => sseClients.delete(res));
      return;
    }

    if (req.method === "POST" && pathname === "/api/products") {
      const body = await readBody(req);
      const record = {
        id: body.id || `p-${body.sectionId || "01"}-${Date.now()}`,
        sectionId: body.sectionId || "01",
        subcategory: String(body.subcategory || "").trim(),
        brand: String(body.brand || "DOM STROY").trim(),
        name: String(body.name || "").trim(),
        shortDesc: String(body.shortDesc || "").trim(),
        description: String(body.description || body.shortDesc || "").trim(),
        price: Math.max(0, Math.round(Number(body.price) || 0)),
        stockStatus: body.stockStatus || "in_stock",
        image: body.image || "assets/images/paint-bucket-10l.png"
      };
      const products = [record, ...dbState.products];
      writeDb({ ...dbState, products });
      return sendJson(res, 201, record);
    }

    if (req.method === "PUT" && pathname.startsWith("/api/products/")) {
      const id = decodeURIComponent(pathname.slice("/api/products/".length));
      const body = await readBody(req);
      const products = dbState.products.map((p) => (p.id === id ? { ...p, ...body, id } : p));
      writeDb({ ...dbState, products });
      return sendJson(res, 200, { ok: true });
    }

    if (req.method === "DELETE" && pathname.startsWith("/api/products/")) {
      const id = decodeURIComponent(pathname.slice("/api/products/".length));
      const products = dbState.products.filter((p) => p.id !== id);
      writeDb({ ...dbState, products });
      return sendJson(res, 200, { ok: true });
    }

    if (req.method === "POST" && pathname === "/api/orders") {
      const body = await readBody(req);
      const items = Array.isArray(body.items) ? body.items : [];
      if (!body.customerName || !body.customerPhone || items.length === 0) {
        return sendJson(res, 400, { error: "Ma’lumotlar to‘liq emas" });
      }
      const orderNumber = dbState.nextOrderNumber || 1049;
      const total = items.reduce((s, it) => s + Number(it.price || 0) * Number(it.qty || 1), 0);
      const order = {
        id: `ord-${orderNumber}-${Date.now().toString(36)}`,
        orderNumber,
        sectionId: body.sectionId || "01",
        customerName: String(body.customerName).trim(),
        customerPhone: String(body.customerPhone).trim(),
        note: String(body.note || "").trim(),
        pickupMethod: dbState.settings?.pickupMethod || "Kassadan olish",
        status: "accepted",
        createdAt: new Date().toISOString(),
        preparingAt: null,
        readyAt: null,
        completedAt: null,
        total,
        items: items.map((it) => ({
          productId: it.productId,
          name: it.name,
          price: Number(it.price),
          qty: Number(it.qty),
          image: it.image,
          checked: false
        }))
      };
      writeDb({
        ...dbState,
        orders: [order, ...dbState.orders],
        nextOrderNumber: orderNumber + 1
      });
      return sendJson(res, 201, order);
    }

    if (req.method === "PATCH" && pathname.startsWith("/api/orders/")) {
      const id = decodeURIComponent(pathname.slice("/api/orders/".length));
      const patch = await readBody(req);
      const now = new Date().toISOString();
      const orders = dbState.orders.map((ord) => {
        if (ord.id !== id) return ord;
        const updated = { ...ord };
        if (patch.status && patch.status !== ord.status) {
          updated.status = patch.status;
          if (patch.status === "preparing" && !updated.preparingAt) updated.preparingAt = now;
          if (patch.status === "ready") {
            if (!updated.preparingAt) updated.preparingAt = now;
            updated.readyAt = now;
            updated.items = updated.items.map((it) => ({ ...it, checked: true }));
          }
          if (patch.status === "completed") updated.completedAt = now;
        }
        if (Array.isArray(patch.items)) {
          updated.items = patch.items;
        }
        return updated;
      });
      writeDb({ ...dbState, orders });
      return sendJson(res, 200, { ok: true });
    }

    if (req.method === "PUT" && pathname === "/api/settings") {
      const body = await readBody(req);
      writeDb({ ...dbState, settings: { ...dbState.settings, ...body } });
      return sendJson(res, 200, { ok: true });
    }

    if (req.method === "PUT" && pathname === "/api/sections") {
      const body = await readBody(req);
      if (Array.isArray(body)) writeDb({ ...dbState, sections: body });
      return sendJson(res, 200, { ok: true });
    }

    if (req.method === "POST" && pathname === "/api/import") {
      const body = await readBody(req);
      writeDb({ ...dbState, ...body });
      return sendJson(res, 200, { ok: true });
    }

    return serveStatic(pathname, res);
  } catch (err) {
    console.error(err);
    return sendJson(res, 500, { error: err.message });
  }
});

server.listen(PORT, "0.0.0.0", () => {
  const ip = getLanIp();
  console.log(`DOM STROY QR tizimi ishga tushdi:`);
  console.log(`  Lokal:       http://localhost:${PORT}`);
  console.log(`  Do'kon WiFi: http://${ip}:${PORT}`);
  console.log(`  QR 01:       http://${ip}:${PORT}/index.html?bolim=01`);
  console.log(`  QR 02:       http://${ip}:${PORT}/index.html?bolim=02`);
  console.log(`  Ombor panel: http://localhost:${PORT}/admin.html`);
});
