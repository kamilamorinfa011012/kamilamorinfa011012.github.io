const $ = id => document.getElementById(id), app = $("app"), dlg = $("dlg");
const esc = s => String(s ?? "").replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[m]);
const usd = v => (v < 0 ? "-$" : "$") + Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
const fdate = d => d ? d.split("-").reverse().join("/") : "", days = d => Math.round((new Date(today()) - new Date(d)) / 864e5), uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const ST = { pedido: "Pedido", comprado: "Comprado", camino: "En camino", llego: "Llegó", entregado: "Entregado", cancelado: "Cancelado" };
const LIVE = /(^|\.)github\.io$/.test(location.hostname);
const CFG0 = { name: "Sheyla_Fertes", sub: "Compras online - SHEIN & Amazon", lbSell: 5, lbCost: 2.49, fee: 4, dep: 50, minLb: 1, days: 15, cup: "", preS: "SHE-TE-", nextS: 33, preA: "AMZ-TE-", nextA: 1, terms: TERMS };
let S = { orders: [], cfg: { ...CFG0 }, draft: null, backup: 0 }, view = { tab: "pedidos", f: "activos", q: "", month: "" }, ed = null, DB, saves;

// ---- Guardado en el teléfono (IndexedDB) ----
const openDB = () => new Promise((ok, no) => { const r = indexedDB.open("compras-encargo", 1); r.onupgradeneeded = () => { r.result.createObjectStore("orders", { keyPath: "id" }); r.result.createObjectStore("meta"); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const tx = (st, fn, mode = "readwrite") => new Promise((ok, no) => { if (!DB) return no(new Error("sin base")); const t = DB.transaction(st, mode), r = fn(t.objectStore(st)); t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => no(t.error); });
const fail = () => toast("No se pudo guardar en este teléfono. Haz una copia y revisa el espacio.");
const putOrder = o => tx("orders", s => s.put(o)).then(() => true, () => (fail(), false));
const putMeta = (k, v) => tx("meta", s => s.put(v, k)).then(() => true, () => (fail(), false));
const newOrder = (store = "SHEIN") => ({ id: uid(), code: nextCode(store), client: "", phone: "", date: today(), store, status: "pedido", items: [newItem()], tax: "", fee: S.cfg.fee, lbSell: S.cfg.lbSell, lbCost: S.cfg.lbCost, dep: S.cfg.dep, minLb: S.cfg.minLb, storePaid: "", payments: [], note: "", marks: {} });
const newItem = () => ({ id: uid(), photo: "", desc: "", qty: 1, det: "", link: "", price: "", lb: "", lbReal: "" });
function nextCode(store) { const a = store === "Amazon", p = a ? S.cfg.preA : S.cfg.preS, used = S.orders.filter(o => o.code.startsWith(p)).map(o => parseInt(o.code.slice(p.length), 10) || 0); return p + String(Math.max(num(a ? S.cfg.nextA : S.cfg.nextS) || 1, ...used.map(n => n + 1))).padStart(4, "0"); }
function toast(m) { const t = $("toast"); t.textContent = m; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => t.hidden = true, 3800); }
const head = (t, sub = "", back) => `<div class="head"><div class="w row">${back ? `<button class="back" data-a="${back}" aria-label="Volver">‹</button>` : ""}<div class="g"><h1>${esc(t)}</h1>${sub ? `<p class="soft">${sub}</p>` : ""}</div></div></div>${LIVE ? "" : `<div class="test"><div class="w">Versión de prueba: no guardes aquí pedidos de verdad.</div></div>`}`;
const byNew = (a, b) => b.date.localeCompare(a.date) || b.code.localeCompare(a.code);

// ---- Pendientes ----
function alerts() {
  const out = [];
  for (const o of S.orders) {
    const c = calc(o), who = `${o.client} · ${o.code}`;
    if (o.status === "cancelado") { if (c.paid > 0) out.push([0, o, who, `Devolver ${usd(c.paid)}`]); continue; }
    if (o.status === "pedido") c.paid > 0 && c.paid >= c.deposit - .01 ? out.push([1, o, who, "Anticipo pagado: falta comprar"]) : out.push([4, o, who, `Falta anticipo: ${usd(r2(c.deposit - c.paid))}`]);
    if (o.status === "llego") { const d = num(S.cfg.days) - days(o.marks.llego || today()); out.push([2, o, who, d < 0 ? `Plazo vencido hace ${-d} d` : `Por recoger: ${d} d`]); }
    if (o.status === "entregado" && c.due > .009) out.push([0, o, who, `Entregado y debe ${usd(c.due)}`]);
  }
  return out.sort((a, b) => a[0] - b[0]);
}
const orderRow = o => { const c = calc(o), im = o.items.find(i => i.photo)?.photo; return `<button class="o" data-a="open" data-id="${o.id}">${im ? `<img src="${esc(im)}" alt="">` : `<span class="ph"></span>`}<span><b>${esc(o.client)}</b><span class="soft sm">${esc(o.code)} · ${ST[o.status]}</span></span><span class="r n"><b>${usd(c.total)}</b><span class="sm ${c.due > .009 ? "bad" : "good"}">${o.status === "cancelado" ? "" : c.due > .009 ? "debe " + usd(c.due) : "pagado"}</span></span></button>`; };
function listHTML() {
  const q = view.q.toLowerCase().trim(), L = S.orders.filter(o => (q || view.f === "todos" || (view.f === "activos" ? !(o.status === "cancelado" || (o.status === "entregado" && calc(o).due <= .009)) : o.status === view.f)) && (!q || [o.client, o.code, o.phone, ...o.items.map(i => i.desc)].join(" ").toLowerCase().includes(q))).sort(byNew);
  return L.map(orderRow).join("") || `<p class="soft" style="padding:28px 0">${S.orders.length ? "No hay pedidos aquí." : "Toca «Nuevo» para anotar el primer pedido."}</p>`;
}
const V = {
  pedidos() {
    const A = alerts(), act = S.orders.filter(o => o.status !== "cancelado"), due = r2(act.reduce((s, o) => s + Math.max(0, calc(o).due), 0)), open = act.filter(o => o.status !== "entregado").length;
    return head(S.cfg.name, `${open} en curso · te deben <b class="n">${usd(due)}</b>`) + `<div class="w">
    ${S.draft ? `<button class="al" data-a="draft"><b>Pedido sin terminar</b><span>Continuar</span></button>` : ""}
    ${LIVE && S.orders.length && Date.now() - S.backup > 7 * 864e5 ? `<button class="al" data-a="backup"><b>Haz una copia de seguridad</b><span>Copiar</span></button>` : ""}
    ${A.length ? `<h2>Pendiente</h2>${A.slice(0, view.all ? 999 : 4).map(a => `<button class="al" data-a="open" data-id="${a[1].id}"><b>${esc(a[2])}</b><span class="r">${a[3]}</span></button>`).join("")}${A.length > 4 && !view.all ? `<button class="btn del" data-a="all">Ver los ${A.length}</button>` : ""}` : ""}
    <h2>Pedidos</h2><input id="q" type="search" placeholder="Buscar cliente, código o artículo" aria-label="Buscar" value="${esc(view.q)}">
    <div class="chips">${[["activos", "En curso"], ...Object.entries(ST), ["todos", "Todos"]].map(([k, v]) => `<button data-a="filter" data-v="${k}" aria-pressed="${view.f === k}">${v}</button>`).join("")}</div><div id="list">${listHTML()}</div></div>`;
  },
  clientes() {
    const M = clients();
    return head("Clientes", `${M.length} en total`) + `<div class="w">${M.map(k => `<button class="o" style="grid-template-columns:minmax(0,1fr) auto" data-a="client" data-v="${esc(k.name)}"><span><b>${esc(k.name)}</b><span class="soft sm">${esc(k.phone)} · ${k.n} pedido${k.n === 1 ? "" : "s"}</span></span><span class="r n"><b>${usd(k.total)}</b><span class="sm ${k.due > .009 ? "bad" : "good"}">${k.due > .009 ? "debe " + usd(k.due) : "al día"}</span></span></button>`).join("") || `<p class="soft" style="padding:28px 0">Los clientes aparecen solos al guardar pedidos.</p>`}</div>`;
  },
  ganancias() {
    const months = [...new Set(S.orders.map(o => o.date.slice(0, 7)))].sort().reverse(); if (view.month && !months.includes(view.month)) view.month = "";
    const L = S.orders.filter(o => o.status !== "cancelado" && (!view.month || o.date.startsWith(view.month))).sort(byNew).map(o => [o, calc(o)]), sum = f => r2(L.reduce((s, [o, c]) => s + f(c, o), 0));
    const gain = sum(c => c.gain), done = sum((c, o) => o.status === "entregado" && c.due <= .009 ? c.gain : 0), parts = [["Comisión", sum(c => c.fee)], ["Libras", sum(c => c.gShip)], ["Diferencia en la tienda", sum(c => c.gStore)]], mx = Math.max(1, ...parts.map(p => Math.abs(p[1])));
    const mn = m => { const s = new Date(m + "-15").toLocaleDateString("es", { month: "long", year: "numeric" }); return s[0].toUpperCase() + s.slice(1); };
    return head("Ganancias", "Por fecha del pedido, sin los cancelados") + `<div class="w"><div class="chips"><button data-a="month" data-v="" aria-pressed="${!view.month}">Todo</button>${months.map(m => `<button data-a="month" data-v="${m}" aria-pressed="${view.month === m}">${mn(m)}</button>`).join("")}</div>
    <p class="big n">${usd(gain)}</p><p class="soft">de ${L.length} pedido${L.length === 1 ? "" : "s"}</p>
    <div class="cols" style="margin-top:14px"><p><b class="n good">${usd(done)}</b><br><span class="soft sm">segura: entregado y cobrado</span></p><p><b class="n">${usd(r2(gain - done))}</b><br><span class="soft sm">prevista: pedidos sin cerrar</span></p></div>
    <h2>De dónde sale</h2>${parts.map(([a, v]) => `<div style="margin-bottom:10px"><div class="row"><span class="g">${a}</span><b class="n ${v < 0 ? "bad" : ""}">${usd(v)}</b></div><div class="bar" style="width:${Math.abs(v) / mx * 100}%"></div></div>`).join("")}
    <h2>El dinero</h2><dl><dt>Facturado</dt><dd class="n">${usd(sum(c => c.total))}</dd><dt>Cobrado</dt><dd class="n">${usd(sum(c => c.paid))}</dd><dt>Tiendas (artículos e impuestos)</dt><dd class="n">${usd(sum(c => c.store))}</dd><dt>Envío por libras (${sum(c => c.lb)} lb)</dt><dd class="n">${usd(sum(c => c.shipCost))}</dd></dl>
    <h2>Por pedido</h2><dl>${L.map(([o, c]) => `<dt>${esc(o.client)} <span class="soft sm">${esc(o.code)}</span></dt><dd class="n ${c.gain < 0 ? "bad" : ""}">${usd(c.gain)}</dd>`).join("")}</dl></div>`;
  },
  ajustes() {
    const f = (k, l, d = 1) => `<label class="f">${l}<input id="c-${k}" data-c="${k}" ${d ? 'inputmode="decimal"' : ""} value="${esc(S.cfg[k])}"></label>`;
    return head("Ajustes", "Se guardan solos y valen para los pedidos nuevos") + `<div class="w"><h2>Precios</h2><div class="cols">${f("lbSell", "Cobro por libra ($)")}${f("lbCost", "La página me cobra ($)")}${f("fee", "Comisión (%)")}${f("dep", "Anticipo (%)")}${f("minLb", "Mínimo de libras")}${f("cup", "Tasa CUP por USD")}</div>
    <h2>Factura</h2>${f("name", "Nombre del negocio", 0)}${f("sub", "Texto debajo", 0)}<div class="cols">${f("preS", "Código SHEIN", 0)}${f("nextS", "Empezar en")}${f("preA", "Código Amazon", 0)}${f("nextA", "Empezar en")}</div>${f("days", "Días para recoger")}
    <label class="f">Términos (primera línea de cada bloque = título)<textarea id="c-terms" data-c="terms" rows="12">${esc(S.cfg.terms)}</textarea></label><p class="soft sm">{anticipo}, {libra}, {minimo} y {dias} se cambian solos por los valores del pedido.</p>
    <h2>Copia de seguridad</h2><p class="soft sm">Los datos viven solo en este teléfono.${S.backup ? " Última copia: " + new Date(S.backup).toLocaleDateString("es") + "." : ""}</p><div class="cols" style="margin-top:8px"><button class="btn" data-a="backup">Hacer copia</button><button class="btn two" data-a="restore">Restaurar</button></div></div>`;
  },
  pedido() {
    const o = S.orders.find(o => o.id === view.id), c = calc(o), ks = Object.keys(ST);
    return head(o.client, `${esc(o.code)} · ${o.store} · ${fdate(o.date)}`, "back") + `<div class="w">
    <div class="chips">${ks.map(k => `<button data-a="status" data-v="${k}" aria-pressed="${o.status === k}">${ST[k]}</button>`).join("")}</div>
    <div class="cols"><button class="btn" data-a="invoice">Factura</button><button class="btn two" data-a="pay">Anotar pago</button><button class="btn two" data-a="weigh">Peso al llegar</button><button class="btn two" data-a="msg">Mensaje</button></div>
    <h2>Artículos</h2>${o.items.map(i => `<div class="o">${i.photo ? `<img src="${esc(i.photo)}" alt="">` : `<span class="ph"></span>`}<span><b>${esc(i.desc) || "Artículo"}</b><span class="soft sm">${esc([i.det, "x" + num(i.qty), (has(i.lbReal) ? num(i.lbReal) : num(i.lb)) + " lb"].filter(Boolean).join(" · "))}</span>${/^https?:\/\//.test(i.link) ? ` <a class="sm" style="color:inherit" href="${esc(i.link)}" target="_blank" rel="noopener">Ver en la tienda</a>` : ""}</span><b class="n">${usd(r2(num(i.price) * num(i.qty)))}</b></div>`).join("")}
    <h2>Cuenta del cliente</h2><dl><dt>Artículos</dt><dd class="n">${usd(c.goods)}</dd><dt>Impuesto de ${o.store}</dt><dd class="n">${usd(c.tax)}</dd><dt>Comisión (${num(o.fee)}%)</dt><dd class="n">${usd(c.fee)}</dd><dt>Peso: ${c.bill} lb × ${usd(num(o.lbSell))} ${c.weighed ? "" : `<span class="soft sm">estimado</span>`}</dt><dd class="n">${usd(c.ship)}</dd><dt class="t">Total</dt><dd class="t n">${usd(c.total)}</dd><dt>Anticipo (${num(o.dep)}%)</dt><dd class="n">${usd(c.deposit)}</dd><dt>Pagado</dt><dd class="n">${usd(c.paid)}</dd><dt class="p">${c.due < 0 ? "A favor del cliente" : "Saldo pendiente"}</dt><dd class="p n">${usd(Math.abs(c.due))}</dd></dl>
    ${o.payments.length ? `<h2>Pagos</h2>${o.payments.map(p => `<div class="row" style="border-bottom:1px solid var(--line)"><span class="g">${fdate(p.date)}${p.kind === "dev" ? " · Devolución" : ""}${p.cup ? ` <span class="soft sm">${num(p.cup).toLocaleString("en-US")} CUP a ${num(p.rate)}</span>` : ""}</span><b class="n">${p.kind === "dev" ? "-" : ""}${usd(num(p.usd))}</b><button class="btn del" data-a="delpay" data-id="${p.id}" aria-label="Borrar pago">✕</button></div>`).join("")}` : ""}
    <h2>Tu ganancia</h2><dl><dt>Comisión</dt><dd class="n">${usd(c.fee)}</dd><dt>Libras: cobras ${usd(c.ship)}, pagas ${usd(c.shipCost)}</dt><dd class="n">${usd(c.gShip)}</dd>${c.gStore ? `<dt>Diferencia en la tienda</dt><dd class="n">${usd(c.gStore)}</dd>` : ""}<dt class="t">Ganancia</dt><dd class="t n">${usd(c.gain)}</dd></dl>
    ${o.note ? `<h2>Nota</h2><p>${esc(o.note)}</p>` : ""}<div class="cols" style="margin-top:22px"><button class="btn two" data-a="edit">Editar</button><button class="btn del" data-a="del">Borrar pedido</button></div></div>`;
  },
  editar() {
    const f = (k, l, d, x = "") => `<label class="f">${l}<input id="e-${k}" data-e="${k}" ${d ? 'inputmode="decimal"' : ""} ${x} value="${esc(ed[k])}"></label>`;
    return head(S.orders.some(o => o.id === ed.id) ? "Editar pedido" : "Nuevo pedido", "", "canceledit") + `<div class="w">
    <div class="chips">${["SHEIN", "Amazon"].map(s => `<button data-a="store" data-v="${s}" aria-pressed="${ed.store === s}">${s}</button>`).join("")}</div>
    ${f("client", "Cliente", 0, 'list="cl" autocomplete="off" autocapitalize="words"')}<datalist id="cl">${clients().map(k => `<option value="${esc(k.name)}">`).join("")}</datalist>
    <div class="cols">${f("phone", "Teléfono", 0, 'inputmode="tel"')}${f("date", "Fecha", 0, 'type="date"')}</div>${f("code", "Código")
      .replace("inputmode", "data-x")}
    <h2>Artículos</h2>${ed.items.map((i, n) => { const g = (k, l, d, x = "") => `<label>${l}<input id="i-${i.id}-${k}" data-i="${i.id}" data-k="${k}" ${d ? 'inputmode="decimal"' : ""} ${x} value="${esc(i[k])}"></label>`; return `<div class="it"><div class="row" style="align-items:start"><button class="pic" data-a="pic" data-id="${i.id}">${i.photo ? `<img src="${esc(i.photo)}" alt="Cambiar foto">` : "Poner captura"}</button><div class="g">${g("desc", "Descripción")}</div></div>
      <div class="cols" style="margin-top:10px">${g("det", "Color, talla")}${g("price", "Precio ($)", 1)}${g("qty", "Cantidad", 1)}${g("lb", "Peso total (lb)", 1)}</div><div style="margin-top:10px">${g("link", "Link (opcional)", 0, 'inputmode="url"')}</div>${ed.items.length > 1 ? `<button class="btn del" data-a="delitem" data-id="${i.id}">Quitar artículo ${n + 1}</button>` : ""}</div>`; }).join("")}
    <div class="cols" style="margin-top:14px"><button class="btn" data-a="shots">Añadir capturas</button><button class="btn two" data-a="additem">Añadir a mano</button></div>
    <h2>Cobros</h2><div class="cols">${f("tax", "Impuesto de la tienda ($)", 1)}${f("fee", "Comisión (%)", 1)}${f("lbSell", "Cobro por libra ($)", 1)}${f("lbCost", "Me cobran la libra ($)", 1)}${f("dep", "Anticipo (%)", 1)}${f("minLb", "Mínimo de libras", 1)}</div>
    ${f("storePaid", "Lo que pagaste de verdad en la tienda ($, opcional)", 1)}<p class="soft sm">Si hubo cupón o cambió el precio, ponlo aquí y se ajusta tu ganancia. El cliente no lo ve.</p>${f("note", "Nota privada", 0)}
    <div class="live row" id="live"></div><button class="btn wide" style="margin-top:12px" data-a="save">Guardar pedido</button></div>`;
  }
};
function clients() { const m = new Map(); for (const o of [...S.orders].sort(byNew)) { const k = o.client.trim().toLowerCase(); if (!m.has(k)) m.set(k, { name: o.client.trim(), phone: o.phone, n: 0, total: 0, due: 0 }); const c = calc(o), e = m.get(k); if (!e.phone) e.phone = o.phone; if (o.status !== "cancelado") { e.n++; e.total = r2(e.total + c.total); e.due = r2(e.due + c.due); } } return [...m.values()].sort((a, b) => b.due - a.due || a.name.localeCompare(b.name)); }
function live() { const c = calc(ed); $("live").innerHTML = `<span class="g">Total <b class="n">${usd(c.total)}</b><br><span class="sm">Anticipo ${usd(c.deposit)}</span></span><span style="text-align:end">Ganas <b class="n">${usd(c.gain)}</b><br><span class="sm">${c.bill} lb</span></span>`; }
function draw(top = true) { app.innerHTML = V[view.tab](); if (view.tab === "editar") live(); $("nav").querySelectorAll("[data-v]").forEach(b => b.dataset.v === (view.tab === "pedido" || view.tab === "editar" ? "pedidos" : view.tab) ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current")); if (top) scrollTo(0, 0); }
function go(tab, extra = {}) { Object.assign(view, { tab }, extra); try { history.pushState({ tab, id: view.id }, ""); } catch {} draw(); }
addEventListener("popstate", e => { if (dlg.open) dlg.close(); const s = e.state || { tab: "pedidos" }; if ((s.tab === "editar" && !ed) || (s.tab === "pedido" && !S.orders.some(o => o.id === s.id))) { view.tab = "pedidos"; } else Object.assign(view, s); draw(); });
const keepDraft = () => { S.draft = ed; clearTimeout(saves); saves = setTimeout(() => ed && putMeta("draft", ed), 400); };
const dropDraft = () => { clearTimeout(saves); ed = null; S.draft = null; putMeta("draft", null); };
const cur = () => S.orders.find(o => o.id === view.id);
function sheet(h) { dlg.innerHTML = h; if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0; }
const ask = (t, yes, act) => { sheet(`<h2>${esc(t)}</h2><div class="cols"><button class="btn two" data-a="close">No</button><button class="btn" data-a="yes">${esc(yes)}</button></div>`); ask.f = act; };

// ---- Compartir ----
async function send(blob, name, text) {
  const f = new File([blob], name, { type: blob.type });
  if (navigator.canShare?.({ files: [f] })) try { await navigator.share({ files: [f], ...(text ? { text } : {}) }); return true; } catch (e) { if (e.name === "AbortError") return false; }
  if (window.claude?.use) { const d = await claude.use("downloads"); if (d) try { await d.save({ filename: name, data: blob }); return true; } catch { toast("No se descargó."); return false; } }
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4); return true;
}
let INV = null;
async function invoice() {
  const o = cur(); INV = null; sheet(`<h2>Preparando factura…</h2>`);
  const r = await drawInvoice(o, S.cfg, ST[o.status]); if (!dlg.open) return;
  const nm = (o.code + "_" + o.client).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w-]+/g, "_");
  INV = { nm, pdf: await toPDF(r.pages), png: await toPNG(r.pages.slice(0, r.main)) };
  sheet(`<div class="cols"><button class="btn" data-a="pdf">Enviar PDF</button><button class="btn two" data-a="png">Enviar imagen</button></div><p class="soft sm" style="margin:8px 0 12px">La imagen va sin los términos.</p><div class="pages"></div><button class="btn two wide" data-a="close">Cerrar</button>`);
  dlg.querySelector(".pages").append(...r.pages);
}
const MSG = {
  "Pedir anticipo": (o, c) => `Hola, ${o.client}. Tu pedido ${o.code} queda en ${usd(c.total)}. Para hacer la compra necesitamos el anticipo de ${usd(Math.max(0, r2(c.deposit - c.paid)))}. Revisa en la factura las tallas, colores y cantidades antes de pagar.`,
  "Avisar que llegó": (o, c) => `Hola, ${o.client}. Tu pedido ${o.code} ya llegó. Pesó ${c.lb} lb y te queda por pagar ${usd(Math.max(0, c.due))}. Tienes ${num(S.cfg.days)} días para recogerlo. ¿Cuándo te viene bien?`,
  "Recordar saldo": (o, c) => `Hola, ${o.client}. Te escribo por el pedido ${o.code}: quedan pendientes ${usd(Math.max(0, c.due))}. Si ya lo pagaste, avísame y lo reviso.`
};
const wa = p => { const d = String(p).replace(/\D/g, ""); return d.length === 8 ? "53" + d : d; };

// ---- Foto: encuadre de la captura ----
let C = null, Q = [];
const CF = { desc: "Descripción", det: "Color, talla", price: "Precio ($)", qty: "Cantidad", lb: "Peso total (lb)" };
async function cropOpen(file, id) {
  const url = URL.createObjectURL(file), im = await loadImg(url); URL.revokeObjectURL(url); if (!im) { toast("No se pudo abrir esa imagen."); return nextShot(); }
  const it = ed.items.find(i => i.id === id) || newItem(), blank = !it.photo && !it.desc && !it.price;
  const me = C = { im, id, z: 1, cx: im.width / 2, cy: im.height > im.width * 1.4 ? im.height * .42 : im.height / 2, p: new Map(), f: "desc", own: {} };
  sheet(`<h2>Encuadra el artículo${Q.length ? ` <span class="soft sm">quedan ${Q.length} más</span>` : ""}</h2><canvas id="crop" width="600" height="600"></canvas><label class="f">Acercar<input id="zoom" type="range" min="1" max="6" step=".02" value="1"></label>
  <p id="ocr" class="sm" role="status" style="margin-top:14px"></p>${Object.entries(CF).map(([k, l]) => `<label class="f">${l}<input id="s-${k}" ${k === "desc" || k === "det" ? "" : 'inputmode="decimal"'} value="${esc(blank && k === "qty" ? 1 : it[k])}"></label>`).join("")}
  <div id="coupon"></div><details id="more" hidden><summary>Todo lo que dice la captura</summary><p class="soft sm" id="where"></p><div id="lines"></div></details>
  <div class="cols" style="margin-top:14px"><button class="btn two" data-a="close">Cancelar</button><button class="btn" data-a="cropok">Usar</button></div>${it.photo ? `<button class="btn del wide" data-a="datak">Usar los datos y dejar la foto anterior</button>` : ""}`); cropDraw(); where();
  const say = t => { if (C === me) $("ocr").textContent = t; };
  try {
    const r = await Lector.read(file, say); if (C !== me) return;
    for (const k in CF) if (r[k] && !me.own[k] && (!it[k] || (k === "qty" && blank))) $("s-" + k).value = r[k];
    const miss = [["desc", "el nombre"], ["det", r.det ? "" : "el color o la talla"], ["price", "el precio"], ["lb", "el peso"]].filter(([k]) => !$("s-" + k).value).map(m => m[1]); if (r.det && !r.size) miss.splice(1, 0, "la talla");
    say((r.lines.length ? "Leído: revisa los datos antes de usarlos." : "No encontré texto en esta captura.") + (r.doubt ? " Comprueba el punto del precio." : "") + (miss.length ? " No vi " + miss.join(", ").replace(/, ([^,]*)$/, " ni $1") + "." : ""));
    if (r.from === "search" && $("s-desc").value === r.desc) $("ocr").textContent += " La descripción sale de lo que se buscó en la tienda.";
    if (r.coupon && !it.price) $("coupon").innerHTML = `<button class="al" data-a="coupon" data-v="${esc(r.coupon)}"><b>Con cupón: ${usd(+r.coupon)}</b><span>Usar este precio</span></button>`;
    if (!$("s-desc").value) tipos();
    if (r.lines.length) { $("more").hidden = false; $("lines").innerHTML = r.lines.map(t => `<button data-a="line">${esc(t)}</button>`).join(""); }
  } catch (e) { console.error(e); if (C === me && !$("s-desc").value) tipos(); say("No se pudo leer la captura. La primera vez hace falta internet; puedes escribir los datos."); }
}
const TIPOS = "Vestido,Blusa,Pulóver,Camisa,Pantalón,Short,Saya,Conjunto de ropa,Pijama,Ropa interior,Abrigo,Traje de baño,Ropa de bebé,Zapatos,Sandalias,Tenis,Bolso,Mochila,Cartera,Conjunto de joyería,Collar,Aretes,Reloj,Gafas,Gorra,Accesorio para el cabello,Maquillaje,Artículo de belleza,Artículo para el hogar,Artículo de cocina,Juguete,Accesorio para móvil".split(",");
const where = () => { if ($("where")) $("where").textContent = `Toca una línea para ponerla en «${CF[C.f]}». Para cambiar de campo, tócalo primero.`; };
function tipos() { $("s-desc").closest("label").insertAdjacentHTML("afterend", `<div id="tipos"><p class="soft sm" style="margin-top:8px">La captura no trae descripción. ¿Qué es?</p><div class="chips" style="padding:8px 0">${TIPOS.map(t => `<button data-a="tipo">${t}</button>`).join("")}</div></div>`); }
dlg.addEventListener("focusin", e => { const k = e.target.id?.startsWith("s-") && e.target.id.slice(2); if (C && k) { C.f = k; where(); } });
function shotApply(photo) {
  let i = ed.items.find(i => i.id === C.id) || (Q.auto && ed.items.find(i => !i.photo && !i.desc && !i.price)); if (!i) { i = newItem(); ed.items.push(i); }
  if (photo) { const k = document.createElement("canvas"); k.width = k.height = 360; cropDraw(k); i.photo = k.toDataURL("image/jpeg", .82); }
  for (const k in CF) i[k] = $("s-" + k).value.trim(); C = null; dlg.close(); keepDraft(); draw(false); nextShot();
}
function nextShot() { if (view.tab !== "editar" || !ed) Q = []; const f = Q.shift(); if (f) cropOpen(f, null); }
function shots(files) { Q = [...files]; Q.auto = true; nextShot(); }
dlg.addEventListener("close", () => { if (C && !dlg.open) { C = null; nextShot(); } });
function cropDraw(k = $("crop")) { const s = Math.min(C.im.width, C.im.height) / C.z; C.cx = Math.min(C.im.width - s / 2, Math.max(s / 2, C.cx)); C.cy = Math.min(C.im.height - s / 2, Math.max(s / 2, C.cy)); C.s = s; const x = k.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, k.width, k.height); x.drawImage(C.im, C.cx - s / 2, C.cy - s / 2, s, s, 0, 0, k.width, k.height); }
dlg.addEventListener("pointerdown", e => { if (e.target.id !== "crop") return; e.target.setPointerCapture(e.pointerId); C.p.set(e.pointerId, [e.clientX, e.clientY]); });
dlg.addEventListener("pointermove", e => {
  if (e.target.id !== "crop" || !C?.p.has(e.pointerId)) return; const w = e.target.clientWidth, [ox, oy] = C.p.get(e.pointerId), d = () => { const [a, b] = [...C.p.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); }, d0 = C.p.size === 2 ? d() : 0;
  C.p.set(e.pointerId, [e.clientX, e.clientY]);
  if (d0) { C.z = Math.min(6, Math.max(1, C.z * d() / d0)); $("zoom").value = C.z; } else { C.cx -= (e.clientX - ox) * C.s / w; C.cy -= (e.clientY - oy) * C.s / w; } cropDraw();
});
for (const n of ["pointerup", "pointercancel"]) dlg.addEventListener(n, e => C?.p.delete(e.pointerId));

const A = {
  tab: b => { go(b.dataset.v); }, open: b => go("pedido", { id: b.dataset.id }), back: () => go("pedidos"), all: () => { view.all = 1; draw(false); },
  filter: b => { view.f = b.dataset.v; view.q = ""; draw(false); }, month: b => { view.month = b.dataset.v; draw(false); }, client: b => go("pedidos", { q: b.dataset.v }),
  new() { if (view.tab === "editar") return; if (S.draft) { ask("Tienes un pedido sin terminar", "Continuarlo", A.draft); dlg.querySelector("[data-a=close]").outerHTML = `<button class="btn two" data-a="fresh">Empezar otro</button>`; return; } ed = newOrder(); go("editar"); },
  fresh() { dlg.close(); dropDraft(); ed = newOrder(); go("editar"); },
  draft() { ed = S.draft; go("editar"); }, edit() { ed = structuredClone(cur()); go("editar"); },
  canceledit() { const old = S.orders.some(o => o.id === ed?.id); if (old) { const id = ed.id; dropDraft(); go("pedido", { id }); } else go("pedidos"); },
  store(b) { if (ed.store === b.dataset.v) return; const auto = ed.code === nextCode(ed.store); ed.store = b.dataset.v; if (auto) ed.code = nextCode(ed.store); keepDraft(); draw(false); },
  additem() { const i = newItem(); ed.items.push(i); keepDraft(); draw(false); $(`i-${i.id}-desc`).focus(); }, delitem(b) { ed.items = ed.items.filter(i => i.id !== b.dataset.id); keepDraft(); draw(false); },
  pic(b) { $("file").dataset.id = b.dataset.id; $("file").value = ""; $("file").click(); },
  cropok: () => shotApply(true), datak: () => shotApply(false),
  line(b) { const e = $("s-" + C.f), t = b.textContent, n = C.f === "desc" || C.f === "det"; if (n) e.value = e.value ? e.value + " " + t : t; else { const m = t.match(/\d+(?:[.,]\d+)?/); if (!m) return toast("Esa línea no tiene números."); e.value = m[0]; } C.own[C.f] = 1; toast("Añadido en " + CF[C.f] + "."); },
  coupon(b) { $("s-price").value = b.dataset.v; C.own.price = 1; toast("Precio con cupón puesto."); },
  tipo(b) { $("s-desc").value = b.textContent; C.own.desc = 1; dlg.querySelectorAll("#tipos button").forEach(k => k.setAttribute("aria-pressed", k === b)); },
  shots() { $("files").value = ""; $("files").click(); },
  sharedadd() { dlg.close(); ed = S.draft; go("editar"); shots(SH); }, sharednew() { dlg.close(); if (S.draft) dropDraft(); ed = newOrder(); go("editar"); shots(SH); },
  async save() {
    ed.client = ed.client.trim(); ed.code = ed.code.trim();
    if (!ed.client) { toast("Falta el nombre del cliente."); return $("e-client").focus(); }
    if (!ed.date) { toast("Falta la fecha."); return $("e-date").focus(); }
    if (!ed.code || S.orders.some(o => o.code === ed.code && o.id !== ed.id)) { toast("Ese código está vacío o ya existe."); return $("e-code").focus(); }
    const bad = ed.items.find(i => !(num(i.price) > 0) || !(num(i.qty) > 0)); if (bad) { toast("Hay un artículo sin precio o cantidad."); return $(`i-${bad.id}-price`).focus(); }
    const nd = ed.items.find(i => !i.desc.trim()); if (nd) { toast("Falta la descripción de un artículo: sale en la factura."); return $(`i-${nd.id}-desc`).focus(); }
    if (!(await putOrder(ed))) return; const o = ed; S.orders = S.orders.filter(q => q.id !== o.id).concat(o); dropDraft(); go("pedido", { id: o.id }); toast("Pedido guardado.");
  },
  async status(b) { const o = cur(), k = b.dataset.v; o.status = k; if (k === "llego" && !o.marks.llego) o.marks.llego = today(); await putOrder(o); draw(false); if (k === "llego" && !calc(o).weighed) A.weigh(); },
  weigh() { const o = cur(); sheet(`<h2>Peso al llegar</h2><p class="soft sm">Corrige lo que cambió. La factura y tu ganancia se recalculan.</p>${o.items.map(i => `<label class="f">${esc(i.desc) || "Artículo"} (lb)<input class="lbr" inputmode="decimal" value="${esc(has(i.lbReal) ? i.lbReal : i.lb)}"></label>`).join("")}<div class="cols" style="margin-top:16px"><button class="btn two" data-a="close">Cancelar</button><button class="btn" data-a="weighok">Guardar</button></div>`); },
  async weighok() { const o = cur(), v = [...dlg.querySelectorAll(".lbr")].map(e => e.value); if (v.some(q => !has(q) || num(q) < 0)) return toast("Pon el peso de cada artículo."); o.items.forEach((i, k) => i.lbReal = v[k]); await putOrder(o); dlg.close(); draw(false); },
  pay() { const o = cur(), c = calc(o), sug = c.paid < c.deposit - .009 ? r2(c.deposit - c.paid) : Math.max(0, c.due); sheet(`<h2>Anotar pago</h2><div class="cols"><label>Tipo<select id="p-kind"><option value="pago">Pago del cliente</option><option value="dev">Devolución</option></select></label><label>Moneda<select id="p-cur"><option>USD</option><option>CUP</option></select></label></div><label class="f" id="p-rl" hidden>Tasa (CUP por USD)<input id="p-rate" inputmode="decimal" value="${esc(S.cfg.cup)}"></label><label class="f">Cantidad<input id="p-amt" inputmode="decimal" value="${sug.toFixed(2)}" data-usd="${sug}"></label><p id="p-eq" class="soft sm"></p><label class="f">Fecha<input id="p-date" type="date" value="${today()}"></label><div class="cols" style="margin-top:16px"><button class="btn two" data-a="close">Cancelar</button><button class="btn" data-a="payok">Guardar</button></div>`); },
  async payok() { const cup = $("p-cur").value === "CUP", a = num($("p-amt").value), r = num($("p-rate").value); if (!(a > 0) || (cup && !(r > 0)) || !$("p-date").value) return toast(cup && !(r > 0) ? "Falta la tasa." : "Revisa la cantidad y la fecha."); const o = cur(); o.payments.push({ id: uid(), kind: $("p-kind").value, date: $("p-date").value, usd: cup ? r2(a / r) : a, ...(cup ? { cup: a, rate: r } : {}) }); if (cup) { S.cfg.cup = r; putMeta("cfg", S.cfg); } await putOrder(o); dlg.close(); draw(false); },
  delpay(b) { ask("¿Borrar este pago?", "Borrar", async () => { const o = cur(); o.payments = o.payments.filter(p => p.id !== b.dataset.id); await putOrder(o); draw(false); }); },
  del() { ask(`¿Borrar ${cur().code}? No se puede deshacer.`, "Borrar", async () => { const id = view.id; try { await tx("orders", s => s.delete(id)); } catch { return fail(); } S.orders = S.orders.filter(o => o.id !== id); go("pedidos"); }); },
  msg() { const o = cur(), c = calc(o); sheet(`<h2>Mensaje para ${esc(o.client)}</h2>${Object.entries(MSG).map(([k, f]) => `<button class="al" data-a="msgpick" data-v="${k}"><b>${k}</b></button>`).join("")}<button class="btn del" data-a="close">Cerrar</button>`); },
  msgpick(b) { const o = cur(); sheet(`<h2>${b.dataset.v}</h2><textarea id="m" rows="6" aria-label="Mensaje">${esc(MSG[b.dataset.v](o, calc(o)))}</textarea><div class="cols" style="margin-top:12px"><button class="btn two" data-a="copy">Copiar</button><a class="btn" id="wa" target="_blank" rel="noopener">Abrir WhatsApp</a></div>`); waLink(); },
  async copy() { try { await navigator.clipboard.writeText($("m").value); toast("Copiado."); } catch { $("m").select(); toast("Mantén pulsado el texto para copiarlo."); } },
  invoice, pdf: () => INV && send(INV.pdf, INV.nm + ".pdf"), png: () => INV && send(INV.png, INV.nm + ".png"),
  close: () => dlg.close(), yes() { dlg.close(); ask.f?.(); },
  async backup() { const b = new Blob([JSON.stringify({ app: "compras-encargo", v: 1, orders: S.orders, cfg: S.cfg })], { type: "application/json" }); if (await send(b, `copia_compras_${today()}.json`)) { S.backup = Date.now(); putMeta("backup", S.backup); draw(false); } },
  restore() { $("restore").value = ""; $("restore").click(); }
};
const waLink = () => { $("wa").href = `https://wa.me/${wa(cur().phone)}?text=${encodeURIComponent($("m").value)}`; };
document.addEventListener("click", e => { const b = e.target.closest("[data-a]"); if (b) Promise.resolve(A[b.dataset.a](b)).catch(err => { console.error(err); toast("Algo falló. Inténtalo otra vez."); }); });
document.addEventListener("input", e => {
  const t = e.target, d = t.dataset;
  if (C && t.id?.startsWith("s-")) C.own[t.id.slice(2)] = 1;
  else if (d.e) { ed[d.e] = t.value; if (d.e === "client" && !ed.phone) { const k = clients().find(k => k.name.toLowerCase() === t.value.trim().toLowerCase()); if (k?.phone) $("e-phone").value = ed.phone = k.phone; } live(); keepDraft(); }
  else if (d.i) { ed.items.find(i => i.id === d.i)[d.k] = t.value; live(); keepDraft(); }
  else if (d.c) { S.cfg[d.c] = t.value; clearTimeout(A.ct); A.ct = setTimeout(() => putMeta("cfg", S.cfg), 300); }
  else if (t.id === "q") { view.q = t.value; $("list").innerHTML = listHTML(); }
  else if (t.id === "zoom") { C.z = +t.value; cropDraw(); } else if (t.id === "m") waLink();
  else if (t.id?.startsWith("p-")) { const cup = $("p-cur").value === "CUP", r = num($("p-rate").value), a = $("p-amt"); $("p-rl").hidden = !cup; if (t.id === "p-cur" || (t.id === "p-rate" && !a.dataset.own)) { a.value = cup ? (r ? Math.round(a.dataset.usd * r) : "") : (+a.dataset.usd).toFixed(2); delete a.dataset.own; } if (t.id === "p-amt") a.dataset.own = 1; $("p-eq").textContent = cup && r ? "Son " + usd(r2(num(a.value) / r)) : ""; }
});
$("file").addEventListener("change", e => e.target.files[0] && cropOpen(e.target.files[0], e.target.dataset.id));
$("files").addEventListener("change", e => e.target.files.length && shots(e.target.files));
$("restore").addEventListener("change", async e => {
  let d; try { d = JSON.parse(await e.target.files[0].text()); if (d.app !== "compras-encargo" || !Array.isArray(d.orders) || !d.orders.every(o => o.id && o.code && Array.isArray(o.items) && Array.isArray(o.payments))) throw 0; } catch { return toast("Ese archivo no es una copia de esta app."); }
  ask(`La copia trae ${d.orders.length} pedidos. Los que tengan el mismo registro se reemplazan; los demás se quedan.`, "Restaurar", async () => { try { await tx("orders", s => { d.orders.forEach(o => s.put(o)); }); } catch { return fail(); } S.orders = [...new Map([...S.orders, ...d.orders].map(o => [o.id, o])).values()]; S.cfg = { ...CFG0, ...d.cfg }; await putMeta("cfg", S.cfg); draw(); toast("Copia restaurada."); });
});
function demo() {
  const pic = (bg, fg, path) => { const k = document.createElement("canvas"); k.width = k.height = 200; const x = k.getContext("2d"); x.fillStyle = bg; x.fillRect(0, 0, 200, 200); x.fillStyle = fg; x.fill(new Path2D(path)); return k.toDataURL("image/jpeg", .85); };
  const it = (desc, det, price, lb, photo) => ({ ...newItem(), desc, det, price, lb, photo }), mk = o => ({ ...newOrder(), ...o }), ago = n => { const d = new Date(); d.setDate(d.getDate() - n); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
  const dress = pic("#f3d9d3", "#a8321f", "M80 40h40l-6 36 40 88H46l40-88z"), sh = pic("#dfe6e4", "#122b28", "M50 60h100l10 90h-50l-10-46-10 46H40z"), sq = pic("#e8d0ae", "#fff", "M50 70h100v70H50z");
  return [
    mk({ code: "SHE-TE-0033", client: "Clienta de ejemplo", date: ago(20), status: "llego", marks: { llego: ago(3) }, tax: 5.02, items: [it("Conjunto de joyería", "Plateado", 2.9, .3, sq), it("Pijama de niña", "Multicolor / 5Y", 14.59, .9, dress), it("Pantalones cortos deportivos", "Negro / M", 12.49, .5, sh)], payments: [{ id: uid(), kind: "pago", date: ago(19), usd: 22.35 }] }),
    mk({ code: "SHE-TE-0034", client: "Otra clienta de ejemplo", date: ago(1), tax: 1.6, items: [it("Vestido", "Rojo / S", 18.5, .7, dress)] })
  ];
}
// Capturas que llegan con «Compartir» desde WhatsApp, SHEIN o la galería.
let SH = [];
async function shared() {
  const c = await caches.open("compras-compartido"); SH = []; for (const k of await c.keys()) { SH.push(await (await c.match(k)).blob()); await c.delete(k); }
  if (!SH.length) return toast("No llegó ninguna imagen."); if (!S.draft) return A.sharednew();
  sheet(`<h2>Tienes un pedido sin terminar${S.draft.client ? " de " + esc(S.draft.client) : ""}</h2><div class="cols"><button class="btn two" data-a="sharednew">Descartarlo y empezar otro</button><button class="btn" data-a="sharedadd">Añadir ahí</button></div>`);
}
(async () => {
  try {
    DB = await openDB(); navigator.storage?.persist?.().catch(() => {});
    S.orders = await tx("orders", s => s.getAll(), "readonly"); const g = k => tx("meta", s => s.get(k), "readonly");
    S.cfg = { ...CFG0, ...(await g("cfg")) }; S.draft = await g("draft") || null; S.backup = await g("backup") || 0;
    if (!LIVE && !S.orders.length && !(await g("demo"))) { S.orders = demo(); for (const o of S.orders) await putOrder(o); await putMeta("demo", 1); }
  } catch (e) { console.error(e); if (!LIVE && !S.orders.length) S.orders = demo(); toast("Este navegador no deja guardar datos."); }
  const got = LIVE && new URLSearchParams(location.search).has("compartido"); history.replaceState({ tab: "pedidos" }, "", got ? "./" : undefined); draw(); if (got) shared().catch(console.error);
  if (LIVE && "serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
})();
