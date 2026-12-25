// Dibuja la factura en hojas A4 (canvas) y las une en un PDF, sin internet ni librerías.
const TERMS = `Condiciones de pago
Se requiere el pago anticipado del {anticipo} % del total del pedido para procesar la compra. En caso de pagos en moneda nacional (MN), se aplicará la tasa de cambio del USD vigente en el momento de realizar el pago. A la entrega del pedido, el cliente deberá abonar el importe restante, incluyendo el costo correspondiente al peso del pedido, calculado a razón de {libra} USD por libra.

Cálculo del peso
El peso se calculará sobre el peso total del pedido. En aquellos pedidos cuyo peso total sea inferior a {minimo} lb, se cobrará un mínimo de {minimo} lb.

Disponibilidad del producto
Una vez recibido el pago inicial del cliente, contamos con un plazo de hasta 12 horas para completar la compra. No podemos garantizar la disponibilidad de productos con existencias limitadas durante ese periodo.

Exactitud del pedido
El documento reflejará los artículos solicitados para la compra. Es responsabilidad del cliente verificar previamente tallas, colores, cantidades, precios, modelos y demás características. Una vez realizada la compra, no se aceptarán reclamaciones relacionadas con errores en la selección de estos datos.

Política de devoluciones
No se aceptan devoluciones por cambios de opinión, preferencias personales o porque el artículo recibido no cumpla con las expectativas o necesidades del cliente. En estos casos no se realizarán reembolsos ni cambios.

Recepción del pedido
Una vez notificada la llegada del pedido a Cuba, el cliente contará con un plazo de {dias} días para recogerlo. Transcurrido este período sin que el pedido haya sido recogido, perderá el derecho sobre el mismo y sobre el pago anticipado realizado, y podrá ser excluido de nuestro sistema, salvo situaciones excepcionales previamente justificadas.

Artículos dañados
Si un artículo llega dañado, se ofrecerá al cliente la posibilidad de recibir un reembolso correspondiente al producto afectado o realizar nuevamente la compra del mismo artículo. El cliente será contactado para decidir qué opción prefiere. No nos responsabilizamos por daños sufridos durante el transporte de productos especialmente frágiles, como artículos de cristal, espejos u otros productos similares.

Variación de precios
Si, después de efectuado el pago inicial, el precio de un producto aumenta en 0.70 USD o menos, se procederá con la compra para garantizar su adquisición. Si el incremento supera los 0.70 USD, nos comunicaremos con el cliente para confirmar si desea continuar con la compra. Si no se obtiene respuesta, se cancelará la compra de ese producto y se reembolsará el importe anticipado correspondiente al mismo.`;
const loadImg = src => new Promise(r => { if (!src) return r(null); const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = src; });
async function drawInvoice(o, cfg, statusName, withTerms = true) {
  const W = 1240, H = 1754, M = 70, IW = W - 2 * M, G = "#123d39", SAND = "#f7f3e6", TAN = "#e6cfae", LINE = "#dcd9c8", INK = "#16302d";
  const c = calc(o), pages = []; let x, y;
  const page = () => { const k = document.createElement("canvas"); k.width = W; k.height = H; x = k.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, W, H); x.textBaseline = "middle"; pages.push(k); y = 80; };
  const font = (s, w = 400, it = "") => x.font = `${it} ${w} ${s}px Roboto, system-ui, sans-serif`;
  const t = (s, px, py, a = "left", col = INK) => { x.textAlign = a; x.fillStyle = col; x.fillText(s, px, py); };
  const box = (a, b, w, h, col) => { x.fillStyle = col; x.fillRect(a, b, w, h); };
  const wrap = (s, w) => { const out = []; for (const para of String(s || "").split("\n")) { let l = ""; for (let q of para.split(/\s+/)) { while (x.measureText(q).width > w) { let k = q.length; while (k > 1 && x.measureText(q.slice(0, k)).width > w) k--; if (l) { out.push(l); l = ""; } out.push(q.slice(0, k)); q = q.slice(k); } const n = l ? l + " " + q : q; if (x.measureText(n).width > w && l) { out.push(l); l = q; } else l = n; } out.push(l); } return out; };
  const usd = v => (v < 0 ? "-$" : "$") + Math.abs(v).toFixed(2), date = d => d.split("-").reverse().join("/");
  page();
  font(50, 600); t(cfg.name, W / 2, y, "center", G); y += 52;
  font(24, 400, "italic"); t(cfg.sub, W / 2, y, "center", "#71805f"); y += 58;
  font(36, 500, "italic"); t("PEDIDO " + o.code, W / 2, y, "center", G); y += 44;
  const cell = IW / 4;
  [["Cliente", o.client, "Fecha", date(o.date)], ["Teléfono", o.phone, "Plataforma", o.store], ["Estado", statusName, "Código", o.code]].forEach(r => {
    font(23); const ls = r.map((v, i) => wrap(v, cell - 24)), h = Math.max(...ls.map(l => l.length)) * 28 + 22;
    r.forEach((v, i) => { if (i % 2 === 0) box(M + i * cell, y, cell, h, SAND); font(23, i % 2 ? 500 : 400); ls[i].forEach((l, k) => t(l, M + i * cell + cell / 2, y + h / 2 + (k - (ls[i].length - 1) / 2) * 28, "center")); }); y += h;
  });
  y += 52; font(30, 500); t("Detalle del pedido", W / 2, y, "center", G); y += 34;
  const cw = [170, 300, 75, 200, 130, 130, 95], cx = []; cw.reduce((a, v, i) => (cx[i] = a, a + v), M);
  const headRow = () => { box(M, y, IW, 52, G); font(21, 600); ["Foto", "Descripción", "Cant.", "Detalles", "Precio", "Subtotal", "Peso"].forEach((h, i) => t(h, cx[i] + cw[i] / 2, y + 27, "center", "#fff")); y += 52; };
  headRow();
  for (const it of o.items) {
    font(22); const lb = has(it.lbReal) ? num(it.lbReal) : num(it.lb), im = await loadImg(it.photo);
    const v = ["", it.desc || "Artículo de " + o.store, String(num(it.qty)), it.det, usd(num(it.price)), usd(r2(num(it.price) * num(it.qty))), lb ? lb.toFixed(2) + " lb" : "—"].map((s, i) => wrap(s, cw[i] - 16));
    const h = Math.max(im ? 160 : 70, ...v.map(l => l.length * 28 + 28));
    if (y + h > H - 90) { page(); headRow(); }
    box(M, y, IW, h, "#fffdf8"); box(M, y + h - 1, IW, 1, LINE);
    if (im) { const s = Math.min(im.width, im.height); x.drawImage(im, (im.width - s) / 2, (im.height - s) / 2, s, s, cx[0] + 15, y + 10, 140, 140); }
    font(22); v.forEach((ls, i) => ls.forEach((l, k) => t(l, cx[i] + cw[i] / 2, y + h / 2 + (k - (ls.length - 1) / 2) * 28, "center"))); y += h;
  }
  const rows = [["Total de artículos", usd(c.goods)], ["Impuesto de " + o.store, usd(c.tax)], [`Comisión de compra (${num(o.fee)}%)`, usd(c.fee)], [c.weighed ? "Peso real total" : "Peso estimado total", c.lb.toFixed(2) + " lb"]];
  if (c.bill !== c.lb) rows.push(["Peso facturable (mínimo)", c.bill.toFixed(2) + " lb"]);
  rows.push([`Importe por peso (${usd(num(o.lbSell))}/lb)`, usd(c.ship)], ["TOTAL A PAGAR", usd(c.total), 1], [`Anticipo ${num(o.dep)}%`, usd(c.deposit)], ["Pagado", usd(c.paid)], [c.due < 0 ? "Saldo a favor del cliente" : "Saldo pendiente", usd(Math.abs(c.due)), 2]);
  if (y + 90 + rows.length * 48 > H - 60) page();
  y += 48; font(30, 500); t("Resumen del pedido", W / 2, y, "center", G); y += 32;
  const L = M + 150, RW = IW - 300;
  rows.forEach(([a, b, k]) => { box(L, y, k ? RW : RW * .56, 46, k === 1 ? G : k === 2 ? TAN : SAND); font(k ? 26 : 23, k ? 700 : 400); t(a, L + RW * .28, y + 24, "center", k === 1 ? "#fff" : INK); t(b, L + RW - 16, y + 24, "right", k === 1 ? "#fff" : INK); y += 48; });
  const main = pages.length;
  if (withTerms) {
    page(); font(34, 600); t("Términos y condiciones", W / 2, y, "center", G); y += 46;
    const fill = s => s.replace(/\{(\w+)\}/g, (m, k) => ({ anticipo: num(o.dep), libra: num(o.lbSell), minimo: num(o.minLb), dias: num(cfg.days) })[k] ?? m);
    cfg.terms.trim().split(/\n\s*\n/).forEach((b, i) => {
      const [h, ...r] = fill(b).split("\n"); font(23); const ls = r.length ? wrap(r.join("\n"), IW - 20) : [], need = 44 + ls.length * 29 + 24;
      if (y + need > H - 70 && need < H - 200) page();
      box(M, y, IW, 44, SAND); font(24, 600); t(`${i + 1}. ${h}`, M + 14, y + 23, "left", G); y += 62;
      font(23); ls.forEach(l => { if (y > H - 80) page(), font(23); t(l, M + 14, y); y += 29; }); y -= 2;
    });
    if (y + 190 > H - 56) page();
    y += 30; font(28, 600); t("Confirmación del cliente", W / 2, y, "center", G); y += 42; font(22, 400, "italic");
    wrap("Declaro haber revisado los artículos, cantidades, tallas, colores, precios y condiciones descritas en este documento y acepto los términos y condiciones anteriores.", IW - 60).forEach(l => { t(l, W / 2, y, "center"); y += 30; });
    y += 44; font(23); t("Nombre:", M + 120, y); box(M + 215, y + 14, 380, 2, INK); t("Fecha:", M + 650, y); box(M + 725, y + 14, 230, 2, INK);
  }
  pages.forEach((p, i) => { x = p.getContext("2d"); x.textBaseline = "middle"; font(19); t(`${cfg.name} · ${o.code} · ${i + 1} de ${pages.length}`, W / 2, H - 36, "center", "#71805f"); });
  return { pages, main };
}
const toBlob = (k, type, q) => new Promise(r => k.toBlob(r, type, q));
async function toPDF(pages) {
  const enc = new TextEncoder(), parts = [], off = []; let len = 0;
  const add = d => { const b = typeof d === "string" ? enc.encode(d) : d; parts.push(b); len += b.length; }, obj = (n, d) => { off[n] = len; add(`${n} 0 obj\n${d}\nendobj\n`); };
  add("%PDF-1.4\n"); obj(1, "<</Type/Catalog/Pages 2 0 R>>"); obj(2, `<</Type/Pages/Count ${pages.length}/Kids[${pages.map((_, i) => 3 + i * 3 + " 0 R").join(" ")}]>>`);
  for (let i = 0; i < pages.length; i++) {
    const n = 3 + i * 3, k = pages[i], j = new Uint8Array(await (await toBlob(k, "image/jpeg", .9)).arrayBuffer()), s = "q 595 0 0 842 0 0 cm /I Do Q";
    obj(n, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents ${n + 1} 0 R/Resources<</XObject<</I ${n + 2} 0 R>>>>>>`); obj(n + 1, `<</Length ${s.length}>>stream\n${s}\nendstream`);
    off[n + 2] = len; add(`${n + 2} 0 obj\n<</Type/XObject/Subtype/Image/Width ${k.width}/Height ${k.height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${j.length}>>stream\n`); add(j); add("\nendstream\nendobj\n");
  }
  const xr = len; add(`xref\n0 ${off.length}\n0000000000 65535 f \n` + off.slice(1).map(o => String(o).padStart(10, "0") + " 00000 n \n").join("") + `trailer<</Size ${off.length}/Root 1 0 R>>\nstartxref\n${xr}\n%%EOF`);
  return new Blob(parts, { type: "application/pdf" });
}
async function toPNG(pages) { const k = document.createElement("canvas"); k.width = pages[0].width; k.height = pages.reduce((s, p) => s + p.height, 0); const x = k.getContext("2d"); let y = 0; pages.forEach(p => { x.drawImage(p, 0, y); y += p.height; }); return toBlob(k, "image/png"); }
