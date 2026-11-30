/**
 * DOM STROY — Self-contained QR Code Encoder (Versions 1..10, ECC Level M, Byte Mode)
 * Zero external dependencies. Renders crisp SVG and Canvas PNG.
 */
(function (global) {
  const EXP = new Uint8Array(512);
  const LOG = new Uint8Array(256);
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) {
    EXP[i] = EXP[i - 255];
  }

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return EXP[LOG[a] + LOG[b]];
  }

  function rsGeneratorPoly(degree) {
    let poly = [1];
    for (let i = 0; i < degree; i++) {
      const next = new Array(poly.length + 1).fill(0);
      const factor = EXP[i];
      for (let j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], factor);
      }
      poly = next;
    }
    return poly;
  }

  function rsComputeEC(data, ecLen) {
    const gen = rsGeneratorPoly(ecLen);
    const res = new Uint8Array(data.length + ecLen);
    res.set(data, 0);
    for (let i = 0; i < data.length; i++) {
      const coef = res[i];
      if (coef !== 0) {
        for (let j = 1; j < gen.length; j++) {
          res[i + j] ^= gfMul(gen[j], coef);
        }
      }
    }
    return res.slice(data.length);
  }

  // [version, dataCodewords, ecPerBlock, [[count, dataPerBlock], ...], alignmentCenters]
  const VERSIONS_M = [
    null,
    [1, 16, 10, [[1, 16]], []],
    [2, 28, 16, [[1, 28]], [6, 18]],
    [3, 44, 26, [[1, 44]], [6, 22]],
    [4, 64, 18, [[2, 32]], [6, 26]],
    [5, 86, 24, [[2, 43]], [6, 30]],
    [6, 108, 16, [[4, 27]], [6, 34]],
    [7, 124, 18, [[4, 31]], [6, 22, 38]],
    [8, 154, 22, [[2, 38], [2, 39]], [6, 24, 42]],
    [9, 182, 22, [[3, 36], [2, 37]], [6, 26, 46]],
    [10, 216, 26, [[4, 43], [1, 44]], [6, 28, 50]]
  ];

  // Format info for ECC M (00) + mask 0..7, precomputed BCH(15,5) masked with 0x5412
  const FORMAT_INFO_M = [
    0x5412, 0x5125, 0x5e7c, 0x5b4b, 0x45f9, 0x40ce, 0x4f97, 0x4aa0
  ];
  // Version info BCH(18,6) for versions 7..10
  const VERSION_INFO = {
    7: 0x07c94,
    8: 0x085bc,
    9: 0x09a99,
    10: 0x0a4d3
  };

  function encodeBits(bytes, ver, totalDataBytes) {
    const bits = [];
    const pushBits = (val, len) => {
      for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
    };
    pushBits(0b0100, 4); // Byte mode
    pushBits(bytes.length, ver <= 9 ? 8 : 16);
    for (const b of bytes) pushBits(b, 8);

    const maxBits = totalDataBytes * 8;
    const term = Math.min(4, maxBits - bits.length);
    for (let i = 0; i < term; i++) bits.push(0);
    while (bits.length % 8 !== 0) bits.push(0);

    const out = [];
    for (let i = 0; i < bits.length; i += 8) {
      let byte = 0;
      for (let j = 0; j < 8; j++) byte = (byte << 1) | bits[i + j];
      out.push(byte);
    }
    const padBytes = [0xec, 0x11];
    let p = 0;
    while (out.length < totalDataBytes) {
      out.push(padBytes[p % 2]);
      p++;
    }
    return new Uint8Array(out);
  }

  function interleave(dataBytes, spec) {
    const [, , ecPerBlock, groups] = spec;
    const dataBlocks = [];
    const ecBlocks = [];
    let offset = 0;
    for (const [count, size] of groups) {
      for (let i = 0; i < count; i++) {
        const block = dataBytes.slice(offset, offset + size);
        offset += size;
        dataBlocks.push(block);
        ecBlocks.push(rsComputeEC(block, ecPerBlock));
      }
    }
    const result = [];
    const maxDataLen = Math.max(...dataBlocks.map((b) => b.length));
    for (let i = 0; i < maxDataLen; i++) {
      for (const b of dataBlocks) {
        if (i < b.length) result.push(b[i]);
      }
    }
    for (let i = 0; i < ecPerBlock; i++) {
      for (const b of ecBlocks) {
        if (i < b.length) result.push(b[i]);
      }
    }
    return result;
  }

  function createMatrix(ver, alignCenters) {
    const size = ver * 4 + 17;
    const mod = Array.from({ length: size }, () => new Int8Array(size).fill(-1));
    const reserved = Array.from({ length: size }, () => new Uint8Array(size));

    function setFunc(r, c, v) {
      if (r >= 0 && r < size && c >= 0 && c < size) {
        mod[r][c] = v ? 1 : 0;
        reserved[r][c] = 1;
      }
    }

    function placeFinder(r0, c0) {
      for (let dr = -1; dr <= 7; dr++) {
        for (let dc = -1; dc <= 7; dc++) {
          const r = r0 + dr;
          const c = c0 + dc;
          if (r < 0 || r >= size || c < 0 || c >= size) continue;
          const inBox = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
          const dark =
            inBox &&
            (dr === 0 ||
              dr === 6 ||
              dc === 0 ||
              dc === 6 ||
              (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
          setFunc(r, c, dark);
        }
      }
    }

    placeFinder(0, 0);
    placeFinder(0, size - 7);
    placeFinder(size - 7, 0);

    for (let i = 8; i < size - 8; i++) {
      setFunc(6, i, i % 2 === 0);
      setFunc(i, 6, i % 2 === 0);
    }

    for (const r of alignCenters) {
      for (const c of alignCenters) {
        if (reserved[r][c]) continue;
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
            setFunc(r + dr, c + dc, dark);
          }
        }
      }
    }

    // Reserve format info cells
    for (let i = 0; i <= 8; i++) {
      if (i !== 6) {
        reserved[8][i] = 1;
        reserved[i][8] = 1;
      }
    }
    for (let i = size - 8; i < size; i++) {
      reserved[8][i] = 1;
      reserved[i][8] = 1;
    }
    setFunc(size - 8, 8, true); // Dark module

    // Version info for ver >= 7
    if (ver >= 7) {
      const vBits = VERSION_INFO[ver];
      for (let i = 0; i < 18; i++) {
        const bit = ((vBits >> i) & 1) === 1;
        const r = Math.floor(i / 3);
        const c = (i % 3) + size - 11;
        setFunc(r, c, bit);
        setFunc(c, r, bit);
      }
    }

    return { size, mod, reserved };
  }

  function placeDataAndMask(base, codewords, maskId) {
    const size = base.size;
    const mod = base.mod.map((row) => new Int8Array(row));
    const reserved = base.reserved;

    let bitIdx = 0;
    const totalBits = codewords.length * 8;
    let dirUp = true;

    for (let col = size - 1; col > 0; col -= 2) {
      if (col === 6) col--;
      for (let step = 0; step < size; step++) {
        const r = dirUp ? size - 1 - step : step;
        for (let dc = 0; dc < 2; dc++) {
          const c = col - dc;
          if (reserved[r][c]) continue;
          let bit = 0;
          if (bitIdx < totalBits) {
            bit = (codewords[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1;
            bitIdx++;
          }
          let maskBit = false;
          switch (maskId) {
            case 0: maskBit = (r + c) % 2 === 0; break;
            case 1: maskBit = r % 2 === 0; break;
            case 2: maskBit = c % 3 === 0; break;
            case 3: maskBit = (r + c) % 3 === 0; break;
            case 4: maskBit = (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0; break;
            case 5: maskBit = ((r * c) % 2) + ((r * c) % 3) === 0; break;
            case 6: maskBit = (((r * c) % 2) + ((r * c) % 3)) % 2 === 0; break;
            case 7: maskBit = (((r + c) % 2) + ((r * c) % 3)) % 2 === 0; break;
          }
          mod[r][c] = bit ^ (maskBit ? 1 : 0);
        }
      }
      dirUp = !dirUp;
    }

    // Write format info
    const fmt = FORMAT_INFO_M[maskId];
    for (let i = 0; i < 15; i++) {
      const bit = (fmt >> i) & 1;
      if (i < 6) mod[i][8] = bit;
      else if (i < 8) mod[i + 1][8] = bit;
      else mod[size - 15 + i][8] = bit;

      if (i < 8) mod[8][size - 1 - i] = bit;
      else if (i < 9) mod[8][15 - i] = bit;
      else mod[8][14 - i] = bit;
    }

    return mod;
  }

  function penaltyScore(mod) {
    const n = mod.length;
    let score = 0;
    // Rule 1
    for (let r = 0; r < n; r++) {
      let run = 1;
      for (let c = 1; c < n; c++) {
        if (mod[r][c] === mod[r][c - 1]) run++;
        else { if (run >= 5) score += run - 2; run = 1; }
      }
      if (run >= 5) score += run - 2;
    }
    for (let c = 0; c < n; c++) {
      let run = 1;
      for (let r = 1; r < n; r++) {
        if (mod[r][c] === mod[r - 1][c]) run++;
        else { if (run >= 5) score += run - 2; run = 1; }
      }
      if (run >= 5) score += run - 2;
    }
    // Rule 2 (2x2 blocks)
    for (let r = 0; r < n - 1; r++) {
      for (let c = 0; c < n - 1; c++) {
        const v = mod[r][c];
        if (v === mod[r][c + 1] && v === mod[r + 1][c] && v === mod[r + 1][c + 1]) {
          score += 3;
        }
      }
    }
    // Rule 4 (balance)
    let dark = 0;
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) if (mod[r][c]) dark++;
    }
    const pct = (dark * 100) / (n * n);
    score += Math.floor(Math.abs(pct - 50) / 5) * 10;
    return score;
  }

  function generateMatrix(text) {
    const bytes = new TextEncoder().encode(text);
    let chosen = null;
    for (let v = 1; v <= 10; v++) {
      const spec = VERSIONS_M[v];
      const headerBits = 4 + (v <= 9 ? 8 : 16);
      const maxBytes = Math.floor((spec[1] * 8 - headerBits) / 8);
      if (bytes.length <= maxBytes) {
        chosen = spec;
        break;
      }
    }
    if (!chosen) {
      throw new Error("QR matn juda uzun (maks ~213 bayt)");
    }
    const [ver, totalDataBytes, , , alignCenters] = chosen;
    const dataBytes = encodeBits(bytes, ver, totalDataBytes);
    const codewords = interleave(dataBytes, chosen);
    const base = createMatrix(ver, alignCenters);

    let bestMatrix = null;
    let bestScore = Infinity;
    for (let m = 0; m < 8; m++) {
      const cand = placeDataAndMask(base, codewords, m);
      const sc = penaltyScore(cand);
      if (sc < bestScore) {
        bestScore = sc;
        bestMatrix = cand;
      }
    }
    return bestMatrix;
  }

  function toSVG(text, opts = {}) {
    const matrix = generateMatrix(text);
    const n = matrix.length;
    const margin = opts.margin ?? 2;
    const size = opts.size ?? 240;
    const fg = opts.fg ?? "#202020";
    const bg = opts.bg ?? "#FFFFFF";
    const total = n + margin * 2;
    let paths = "";
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (matrix[r][c]) {
          paths += `<rect x="${c + margin}" y="${r + margin}" width="1" height="1" fill="${fg}"/>`;
        }
      }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="${size}" height="${size}" shape-rendering="crispEdges"><rect width="${total}" height="${total}" fill="${bg}"/>${paths}</svg>`;
  }

  function toCanvas(canvas, text, opts = {}) {
    const matrix = generateMatrix(text);
    const n = matrix.length;
    const margin = opts.margin ?? 3;
    const scale = opts.scale ?? 10;
    const total = (n + margin * 2) * scale;
    canvas.width = total;
    canvas.height = total;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = opts.bg ?? "#FFFFFF";
    ctx.fillRect(0, 0, total, total);
    ctx.fillStyle = opts.fg ?? "#202020";
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (matrix[r][c]) {
          ctx.fillRect((c + margin) * scale, (r + margin) * scale, scale, scale);
        }
      }
    }
    return canvas;
  }

  global.DOM_STROY_QR = { generateMatrix, toSVG, toCanvas };
})(typeof window !== "undefined" ? window : globalThis);
