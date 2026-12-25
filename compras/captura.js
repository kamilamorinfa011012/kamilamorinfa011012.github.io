// Lee capturas de SHEIN y Amazon en el propio teléfono y saca nombre, color, talla, precio, cantidad y peso.
const STOP = /vendid[oa]s?\b|ahorra|env[ií]os?\b|descuento|\bdto\b|opinion|reseñ|valoraci|añadir|agregar|carrito|compra(r|s)?\b|oferta|black friday|\bclub\b|devoluci|disponib|\bpagar?\b|paypal|\bprime\b|cup[oó]n|buscar|responder|justo ahora|gu[ií]a de|entrega|gratis|pedidos?\b|t[eé]rminos|tienda|seguidores|recomend|\bshein\b|amazon|\bvisita|estrellas|calificac|puntos|\bstock\b|unirte|patrocinad|\bfecha\b|\bcupones|\b(add to|buy now|free|delivery|shipping|reviews?|ratings?|sold by|in stock|save|deal|coupon|visit the|returns?|bought in|list price)\b/i;
const SIZE = "(?:talla [uú]nica|one[- ]?size|unitalla|\\d?X{0,4}[SL]|M|\\d{1,3}(?:[.,]5)?\\s?(?:Y|M|T|cm)?|EUR?\\s?\\d+|US\\s?\\d+(?:[.,]5)?)";
const LABEL = /\b(colou?r|talla|tamaño|size|estilo|style|material|cantidad|cant\.|qty)\s*[:.]?\s*/gi;
function parseShot(lines, W, H) {
  const L = lines.map(l => ({ ...l, t: l.t.replace(/\s+/g, " ").trim() })).filter(l => l.c >= 25 && /[\p{L}\d]{2}/u.test(l.t)).sort((a, b) => a.y - b.y || a.x - b.x);
  const out = { desc: "", det: "", price: "", lb: "", qty: "", doubt: false }, h = l => l.y2 - l.y;
  // Precio: el de letra más grande que no sea ahorro ni cupón.
  let best = null;
  for (const l of L) {
    if (/ahorra|descuento|cup[oó]n|env[ií]o|save|coupon|shipping|off\b|-\s?\$|list price|precio (de lista|anterior|t[ií]pico)|\bwas\b|total/i.test(l.t)) continue;
    let m = l.t.match(/\$\s?(\d{1,4}(?:,\d{3})*)\s?[.,]\s?(\d{2})(?!\d)/), v, d = false;
    if (m) v = m[1].replace(/,/g, "") + "." + m[2];
    else if ((m = l.t.match(/\$\s?(\d{1,3})\s?(\d{2})(?![\d.,%])/)) && !/\$\s?\d{1,2}(?!\d)/.test(l.t.replace(/(\d)\s(\d)/g, "$1$2"))) { v = m[1] + "." + m[2]; d = true; }
    else if ((m = l.t.match(/\$\s?(\d{1,2})\s(\d{2})(?!\d)/))) { v = m[1] + "." + m[2]; d = true; }
    if (v && (!best || h(l) > best.h * 1.12)) best = { h: h(l), v, d, l };
  }
  if (best) { out.price = String(+best.v); out.doubt = best.d; }
  // Peso, convertido a libras.
  for (const l of L) {
    const label = /peso|weight/i.test(l.t) || L.some(k => k !== l && /peso|weight/i.test(k.t) && Math.abs((k.y + k.y2) / 2 - (l.y + l.y2) / 2) < h(l) && k.x < l.x);
    const m = l.t.match(/(\d+(?:[.,]\d+)?)\s?([lI1|]bs?|libras?|pounds?|kg|kilogramos?|g|gr|gramos|grams?|oz|onzas?|ounces?)\b/i); if (!m) continue;
    const u = m[2].toLowerCase(), n = +m[1].replace(",", "."), k = /^([li1|]b|libra|pound)/.test(u) ? 1 : /^k/.test(u) ? 2.20462 : /^g/.test(u) ? 1 / 453.592 : 1 / 16;
    if (n > 0 && (label || k === 1)) { out.lb = String(Math.max(.01, Math.round(n * k * 100) / 100)); if (label) break; }
  }
  // Color, talla y demás etiquetas, en la misma línea o en la que tiene al lado o debajo.
  const got = {}, used = new Set();
  const key = s => /^col/i.test(s) ? "color" : /^(talla|tam|size)/i.test(s) ? "talla" : /^(est|sty)/i.test(s) ? "estilo" : /^mat/i.test(s) ? "material" : "cant";
  for (const l of L) {
    const ms = [...l.t.matchAll(LABEL)]; if (!ms.length || ms[0].index > 2 || STOP.test(l.t)) continue;
    ms.forEach((m, i) => {
      const k = key(m[1]); let v = l.t.slice(m.index + m[0].length, ms[i + 1]?.index).replace(/[>›|,;:]+\s*$/, "").trim();
      if (!v && ms.length === 1) { const n = L.find(q => q !== l && q.x > l.x && Math.abs(q.y - l.y) < h(l) * .7) || L.find(q => q.y > l.y2 - 3 && q.y - l.y2 < h(l) * 1.6 && Math.abs(q.x - l.x) < W * .08); if (n && n.t.length < 32 && !/\$/.test(n.t) && !STOP.test(n.t)) { v = n.t; used.add(n); } }
      if (v && v.length < 40 && !got[k] && (k !== "cant" || /^\d{1,2}$/.test(v))) { got[k] = v; used.add(l); }
    });
  }
  if (!got.color && !got.talla) { const l = L.find(l => l.c > 45 && new RegExp(`^[\\p{L} ]{3,24}\\s?/\\s?${SIZE}\\)?\\s*[>›v]?$`, "iu").test(l.t)); if (l) { got.color = l.t.replace(/\s*[>›v]$/, "").replace(/\s?\/\s?/, " / "); used.add(l); } }
  out.det = [got.color, got.talla && (got.color ? got.talla : "Talla " + got.talla), got.estilo, got.material].filter(Boolean).join(" / ");
  out.size = !!got.talla || / \/ /.test(got.color || "");
  if (got.cant) out.qty = got.cant; else { const l = L.find(l => /^[x×]\s?\d{1,2}$/i.test(l.t)); if (l) out.qty = l.t.replace(/\D/g, ""); }
  // Nombre: la frase más larga y clara, con sus líneas de continuación.
  const top = H / W > 1.7 ? H * .115 : 0, words = s => (s.match(/\p{L}{3,}/gu) || []).length, ok = l => l.c >= 70 && l.y >= top && !used.has(l) && !STOP.test(l.t) && !/\$|%|:\s*$|^(peso|dimensi|material|item weight|weight)/i.test(l.t);
  let name = null;
  for (const strict of [true, false]) if (!name) L.forEach((l, i) => {
    if (!(ok(l) || (!strict && l.c >= 85 && words(l.t) > 2 && /\s\p{Ll}{4,}/u.test(l.t) && !used.has(l) && !STOP.test(l.t) && !/\$|%|^(peso|dimensi|material|item weight|weight)/i.test(l.t))) || words(l.t) < 2 || l.t.length < 10) return;
    const g = [l]; let p = l;
    for (const q of L.slice(i + 1)) { if (g.length > 3 || q.y - p.y2 > h(p) * 1.3) break; if (q.y > p.y && ok(q) && Math.abs(q.x - l.x) < W * .04 && Math.abs(h(q) - h(l)) < h(l) * .5) g.push(p = q); }
    const t = g.map(q => q.t).join(" "), near = best && l.y > best.l.y ? Math.max(0, 25 - (l.y - best.l.y2) / H * 100) : 0, s = Math.min(t.length, 90) + near + l.c / 5;
    if (!name || s > name.s) name = { s, t };
  });
  if (name) { let t = name.t.replace(/^[^\p{L}\d]+|[\s.…>›]+$/gu, ""); if (t.length > 90) t = t.slice(0, 90).replace(/[\s,]+\S*$/, ""); out.desc = t; }
  out.lines = L.filter(l => l.c >= 55 && l.t.length > 2 && l.y >= top).map(l => l.t);
  return out;
}
const Lector = (() => {
  let w = null, q = Promise.resolve(); const base = new URL("lector/", location.href).href;
  const load = () => window.Tesseract ? Promise.resolve() : new Promise((ok, no) => { const s = document.createElement("script"); s.src = base + "tesseract.min.js"; s.onload = ok; s.onerror = () => { s.remove(); no(new Error("sin lector")); }; document.head.append(s); });
  async function run(file, say) {
    if (!w) { say("Preparando el lector. La primera vez descarga unos 6 MB…"); await load(); w = await Tesseract.createWorker("spa", 1, { workerPath: base + "worker.min.js", corePath: base + "tesseract-core-simd-lstm.wasm.js", langPath: base.replace(/\/$/, ""), workerBlobURL: false, gzip: true }); await w.setParameters({ tessedit_pageseg_mode: "11" }); }
    say("Leyendo la captura…");
    const im = await createImageBitmap(file), k = Math.min(2, Math.max(1, 1080 / im.width)), c = document.createElement("canvas"); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
    const { data } = await w.recognize(c, {}, { blocks: true });
    return parseShot((data.blocks || []).flatMap(b => b.paragraphs.flatMap(p => p.lines)).map(l => ({ t: l.text, c: l.confidence, x: l.bbox.x0, y: l.bbox.y0, y2: l.bbox.y1 })), c.width, c.height);
  }
  const safe = async (f, say) => { try { return await run(f, say); } catch (e) { try { await w?.terminate(); } catch {} w = null; throw e; } };
  return { read: (f, say) => { const p = q.then(() => safe(f, say)); q = p.catch(() => {}); return p; } };
})();
if (typeof module !== "undefined") module.exports = { parseShot };
