// Lee capturas de SHEIN y Amazon en el propio teléfono y saca nombre, color, talla, precio, cantidad y peso.
const STOP = /vendid[oa]s?\b|ahorra|env[ií]os?\b|descuento|\bdto\b|opinion|reseñ|valoraci|añadir|agregar|carrito|compra(r|s)?\b|oferta|black friday|\bclub\b|devoluci|disponib|\bpagar?\b|paypal|\bprime\b|cup[oó]n|buscar|responder|justo ahora|gu[ií]a de|entrega|gratis|pedidos?\b|t[eé]rminos|tienda|seguidores|recomend|\bshein\b|amazon|\bvisita|estrellas|calificac|puntos|\bstock\b|unirte|patrocinad|\bfecha\b|\bcupones|\b(add to|buy now|free|delivery|shipping|reviews?|ratings?|sold by|in stock|save|deal|coupon|visit the|returns?|bought in|list price)\b/i;
const SIZE = "(?:talla [uú]nica|one[- ]?size|unitalla|\\d?X{0,4}[SL]|M|\\d{1,3}(?:[.,]5)?\\s?(?:Y|M|T|cm)?|EUR?\\s?\\d+|US\\s?\\d+(?:[.,]5)?)";
const LABEL = /\b(colou?r|talla|tamaño|size|estilo|style|material|cantidad|cant\.|qty)\s*[:.]?\s*/gi;
const SHORT = new Set("a al alta alto azul baño bebé boho café cama cara casa con cuir de del día dos e el en es fina fino gala gato gel gran gris gym hogar kit la las lana lazo lino lisa liso los luz más maxi mesa midi mini moda mano ni niña niño nude o ojos para pelo piel pies pack polo por que rojo rosa ropa seda sexy set sin sol sobre su sus tela tipo top tres tul tu un una uñas uso y yoga".split(" "));
const TAIL = /[\s,;–-]+(?:a|al|con|de|del|e|el|en|es|la|las|los|muy|o|para|por|que|sin|su|sus|toda?s?|tipo|un|una|y|and|for|with|the|of|adecuad[oa]s?|ideal(?:es)?|perfect[oa]s?)$/i;
// Une las líneas del título (SHEIN parte palabras: «Gor|ros») y quita el final cortado.
function joinTitle(ls) {
  let t = ""; ls.forEach((l, i) => { const s = l.replace(/\s+\S{0,2}\s*\d\.\d{1,2}\s*[>›]?\s*$/, "").replace(/\s+[|v€>›]+$/i, "").trim(); const last = (t.match(/(\p{L}+)$/u) || [])[1]; t += !i ? s : (last && last.length < 5 && !SHORT.has(last.toLowerCase()) && /^\p{Ll}/u.test(s) && !/\d/.test(s.split(" ")[0]) ? "" : " ") + s; });
  t = t.replace(/^[^\p{L}\d]+/u, "");
  const word = (t.match(/(\p{L}*)[^\p{L}\d)]*$/u) || [])[1] || "", cut = /(\.\.|…|[|€])\s*$/.test(t) || (ls.length > 1 && (word.length < 4 && !/\d$/.test(t)) || TAIL.test(t));
  t = t.replace(/[\s.…|€>›]+$/g, "");
  if (cut) { if (word.length < 4 && !TAIL.test(t)) t = t.replace(/\s+\S*$/, ""); const k = t.lastIndexOf(","); if (k > 34) t = t.slice(0, k); while (TAIL.test(t)) t = t.replace(TAIL, ""); }
  if (t.length > 110) t = t.slice(0, 110).replace(/[\s,]+\S*$/, "");
  return t.replace(/[\s,;-]+$/, "");
}
function parseShot(lines, W, H, orange = [], picked = "") {
  const L = lines.map(l => ({ ...l, t: l.t.replace(/\s+/g, " ").trim() })).filter(l => l.c >= 25 && /[\p{L}\d]{2}/u.test(l.t)).sort((a, b) => a.y - b.y || a.x - b.x);
  const out = { desc: "", det: "", price: "", coupon: "", from: "", lb: "", qty: "", doubt: false }, h = l => l.y2 - l.y;
  // Precio: el de letra más grande que no sea ahorro ni cupón.
  let best = null;
  for (const l of L) {
    if (/ahorra|descuento|cup[oó]n|env[ií]o|save|coupon|shipping|off\b|-\s?\$|list price|precio (de lista|anterior|t[ií]pico)|\bwas\b|total|pagos? de|cada |semanas|payments|\/mo\b|pedidos|[uú]nete|obt[eé]n|afterpay|klarna/i.test(l.t)) continue;
    let m = l.t.match(/\$\s?(\d{1,4}(?:,\d{3})*)\s?[.,]\s?(\d{2})(?!\d)/), v, d = false;
    if (m) v = m[1].replace(/,/g, "") + "." + m[2];
    else if ((m = l.t.match(/\$\s?(\d{1,3})\s?(\d{2})(?![\d.,%])/)) && !/\$\s?\d{1,2}(?!\d)/.test(l.t.replace(/(\d)\s(\d)/g, "$1$2"))) { v = m[1] + "." + m[2]; d = true; }
    else if ((m = l.t.match(/\$\s?(\d{1,2})\s(\d{2})(?!\d)/))) { v = m[1] + "." + m[2]; d = true; }
    if (v && (!best || h(l) > best.h * 1.12)) best = { h: h(l), v, d, l };
  }
  // En SHEIN el precio va en naranja: ese repaso manda. El de cupón se guarda aparte.
  // El lector a veces toma el signo $ por una «s» o un «5»: en ese caso se marca como dudoso.
  const amt = t => { const m = t.replace(/^([$Ss5]\s?\d)\s(\d[.,])/, "$1$2").match(/^\W{0,2}?([$Ss5])\s?(\d{1,4})\s?[.,]\s?(\d{2})(?!\d)/); return m ? { v: +(m[2] + "." + m[3]), d: m[1] === "5" } : null; };
  const O = orange.map(l => ({ ...l, t: l.t.trim() })).map(l => ({ ...l, a: l.x < W * .09 && amt(l.t) })).filter(l => l.a && l.a.v > 0).sort((a, b) => a.y - b.y);
  const near = l => /cup[oó]n/i.test(l.t) || L.some(k => /cup[oó]n/i.test(k.t) && Math.abs((k.y + k.y2) / 2 - (l.y + l.y2) / 2) < h(l)), main = O.find(l => !near(l)), cp = O.find(near);
  if (main) best = { h: h(main), v: String(main.a.v), d: main.a.d, l: main }; else if (cp && best && /cup[oó]n/i.test(best.l.t)) best = null;
  const ck = cp || L.map(l => ({ t: l.t, a: /con cup[oó]n/i.test(l.t) && amt(l.t) })).find(l => l.a); if (ck && !(main && ck.a.v >= main.a.v)) out.coupon = String(ck.a.v);
  if (best && !main && /con cup[oó]n/i.test(best.l.t)) best = null;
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
  if (/^(us|eur?|uk|cn|mx|es|br|jp|local|[uú]nica?)$/i.test(got.talla || "") && !/nic/i.test(got.talla)) delete got.talla;
  if (picked) got.talla = picked;
  if (!got.talla) { const l = L.find(l => /^\d{1,2}\s?-\s?\d{1,2}\s?(años|meses|years|months)$/i.test(l.t)); if (l) { got.talla = l.t; used.add(l); } }
  if (!got.color && !got.talla) { const l = L.find(l => l.c > 45 && new RegExp(`^[\\p{L} ]{3,24}\\s?/\\s?${SIZE}\\)?\\s*[>›v]?$`, "iu").test(l.t)); if (l) { got.color = l.t.replace(/\s*[>›v]$/, "").replace(/\s?\/\s?/, " / "); used.add(l); } }
  out.det = [got.color, got.talla && (got.color || /unidad|pieza|pcs|pack|años|meses/i.test(got.talla) ? got.talla : "Talla " + got.talla), got.estilo, got.material].filter(Boolean).join(" / ");
  out.size = !!got.talla || / \/ /.test(got.color || "");
  if (got.cant) out.qty = got.cant; else { const l = L.find(l => /^[x×]\s?\d{1,2}$/i.test(l.t)); if (l) out.qty = l.t.replace(/\D/g, ""); }
  // Nombre: la frase más larga y clara, con sus líneas de continuación.
  const top = H / W > 1.7 ? H * .115 : 0, words = s => (s.match(/\p{L}{3,}/gu) || []).length, bare = l => l.t.replace(/^SHEIN\s+/i, ""), ok = l => l.c >= 70 && l.y >= top && !used.has(l) && !STOP.test(bare(l)) && !/\$|%|:\s*$|^(peso|dimensi|material|item weight|weight)/i.test(l.t);
  let name = null;
  for (const strict of [true, false]) if (!name) L.forEach((l, i) => {
    if (!(ok(l) || (!strict && l.c >= 85 && words(l.t) > 2 && /\s\p{Ll}{4,}/u.test(l.t) && !used.has(l) && !STOP.test(l.t) && !/\$|%|^(peso|dimensi|material|item weight|weight)/i.test(l.t))) || words(l.t) < 2 || l.t.length < 10) return;
    const g = [l]; let p = l;
    for (const q of L.slice(i + 1)) { if (g.length > 3 || q.y - p.y2 > h(p) * 1.3) break; if (q.y > p.y && ok(q) && Math.abs(q.x - l.x) < W * .04 && Math.abs(h(q) - h(l)) < h(l) * .5) g.push(p = q); }
    const t = g.map(q => q.t).join("\n"), near = best && l.y > best.l.y ? Math.max(0, 25 - (l.y - best.l.y2) / H * 100) : 0, s = Math.min(t.length, 90) + near + l.c / 5;
    if (!name || s > name.s) name = { s, t };
  });
  if (name) out.desc = joinTitle(name.t.split("\n").map((t, i) => i ? t : t.replace(/^SHEIN\s+/i, "")));
  // Sin título visible: sirve lo que se escribió en el buscador de la tienda.
  if (!out.desc && top) { const l = L.find(l => l.y < top && l.y > H * .035 && l.c >= 85 && l.x > W * .08 && l.x < W * .3 && words(l.t) > 1 && !STOP.test(l.t) && !L.some(k => k.y > l.y2 - 5 && k.y < l.y2 + h(l) * 1.5 && /ahora|hoy|ayer|en l[ií]nea|visto/i.test(k.t))); if (l) { out.desc = l.t[0] + l.t.slice(1).toLowerCase(); out.from = "search"; } }
  out.lines = L.filter(l => l.c >= 55 && l.t.length > 2 && l.y >= top).map(l => l.t);
  return out;
}
// Franjas con texto naranja pegadas al margen izquierdo.
function priceRows(d, w, h) {
  const out = []; let a = -1, gap = 0; const x0 = Math.round(w * .03), x1 = Math.round(w * .5);
  for (let y = 0; y <= h; y++) { let n = 0; if (y < h) for (let x = x0; x < x1; x++) if (d[(y * w + x) * 4] < 110) n++; const on = n > 2 && n < (x1 - x0) * .75; if (on) { if (a < 0) a = y; gap = 0; } else if (a >= 0 && (++gap > 3 || y === h)) { const b = y - gap + 1; if (b - a > 20 && b - a < w * .25) out.push([a, b]); a = -1; gap = 0; } }
  return out.slice(-6);
}
function darkBoxes(im, W, H) {
  const s = 4, w = Math.floor(im.width / s), h = Math.floor(im.height / s), m = new Uint8Array(w * h), out = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * s * im.width + x * s) * 4; m[y * w + x] = im.data[i] < 45 && im.data[i + 1] < 45 && im.data[i + 2] < 45 ? 1 : 0; }
  for (let i = 0; i < m.length; i++) if (m[i] === 1) { const st = [i]; m[i] = 2; let n = 0, a = w, b = h, e = 0, f = 0; while (st.length) { const p = st.pop(), x = p % w, y = p / w | 0; n++; a = Math.min(a, x); e = Math.max(e, x); b = Math.min(b, y); f = Math.max(f, y); for (const q of [x ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) if (q >= 0 && q < m.length && m[q] === 1) { m[q] = 2; st.push(q); } } const bw = (e - a + 1) * s, bh = (f - b + 1) * s; if (bw > W * .06 && bw < W * .6 && bh > H * .018 && bh < H * .07 && n > (e - a + 1) * (f - b + 1) * .55) out.push([a * s, b * s, bw, bh]); }
  return out;
}
const Lector = (() => {
  let w = null, q = Promise.resolve(); const base = new URL("lector/", location.href).href;
  const load = () => window.Tesseract ? Promise.resolve() : new Promise((ok, no) => { const s = document.createElement("script"); s.src = base + "tesseract.min.js"; s.onload = ok; s.onerror = () => { s.remove(); no(new Error("sin lector")); }; document.head.append(s); });
  async function run(file, say) {
    if (!w) { say("Preparando el lector. La primera vez descarga unos 6 MB…"); await load(); w = await Tesseract.createWorker("spa", 1, { workerPath: base + "worker.min.js", corePath: base + "tesseract-core-simd-lstm.wasm.js", langPath: base.replace(/\/$/, ""), workerBlobURL: false, gzip: true }); await w.setParameters({ tessedit_pageseg_mode: "11" }); }
    say("Leyendo la captura…");
    const im = await createImageBitmap(file), k = Math.min(2, Math.max(1, 1080 / im.width)), c = document.createElement("canvas"); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
    const rd = async (k, dy = 0) => ((await w.recognize(k, {}, { blocks: true })).data.blocks || []).flatMap(b => b.paragraphs.flatMap(p => p.lines)).map(l => ({ t: l.text, c: l.confidence, x: l.bbox.x0, y: l.bbox.y0 + dy, y2: l.bbox.y1 + dy }));
    const W = c.width, H = c.height, x = c.getContext("2d"), L = await rd(c);
    // Repaso 1: solo lo naranja (el precio de SHEIN), a la izquierda y por debajo de la foto.
    const y0 = Math.round(H * .3), o = document.createElement("canvas"); o.width = Math.round(W * .42); o.height = H - y0;
    const px = x.getImageData(0, y0, o.width, o.height), d = px.data; for (let i = 0; i < d.length; i += 4) { const v = 255 - Math.max(0, Math.min(255, (Math.min(d[i] - d[i + 1], d[i] - d[i + 2] * .9) - 20) * 2.2)); d[i] = d[i + 1] = d[i + 2] = v; }
    o.getContext("2d").putImageData(px, 0, 0); const rows = priceRows(d, o.width, o.height), orange = [];
    for (const [a, b] of rows) { const p = 14, k = document.createElement("canvas"), z = 2; k.width = o.width * z; k.height = (b - a + 2 * p) * z; const g = k.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, k.width, k.height); g.drawImage(o, 0, a - p, o.width, b - a + 2 * p, 0, 0, k.width, k.height); await w.setParameters({ tessedit_pageseg_mode: "7" }); for (const l of await rd(k)) orange.push({ ...l, x: l.x / z, y: y0 + a, y2: y0 + b }); }
    // Repaso 2: la talla elegida, que SHEIN marca como botón negro con letra blanca.
    let picked = ""; const T = L.find(l => /^(talla|tamaño|size)\b/i.test(l.t.trim()));
    if (T) for (const [a, b, e, f] of darkBoxes(x.getImageData(0, T.y2, W, Math.min(H - T.y2, Math.round(H * .16))), W, H)) { const k = document.createElement("canvas"), m = 6; k.width = (e - 2 * m) * 2; k.height = (f - 2 * m) * 2; const g = k.getContext("2d"); g.filter = "invert(1)"; g.drawImage(c, a + m, T.y2 + b + m, e - 2 * m, f - 2 * m, 0, 0, k.width, k.height); await w.setParameters({ tessedit_pageseg_mode: "7" }); const t = (await rd(k)).filter(l => l.c > 60).map(l => l.t.trim()).join(" "); if (t && t.length < 30 && !STOP.test(t)) { picked = t; break; } }
    await w.setParameters({ tessedit_pageseg_mode: "11" });
    return parseShot(L, W, H, orange, picked);
  }
  const safe = async (f, say) => { try { return await run(f, say); } catch (e) { try { await w?.terminate(); } catch {} w = null; throw e; } };
  return { read: (f, say) => { const p = q.then(() => safe(f, say)); q = p.catch(() => {}); return p; } };
})();
if (typeof module !== "undefined") module.exports = { parseShot };
