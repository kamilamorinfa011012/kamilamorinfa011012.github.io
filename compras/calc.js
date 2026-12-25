// Cuentas del negocio. Todo en USD.
const r2 = x => Math.round((x + Number.EPSILON * Math.sign(x)) * 100) / 100;
const num = v => { const n = typeof v === "number" ? v : parseFloat(String(v ?? "").replace(/\s/g, "").replace(",", ".")); return Number.isFinite(n) ? n : 0; };
const has = v => v !== "" && v != null && Number.isFinite(parseFloat(String(v).replace(",", ".")));
function calc(o) {
  const items = o.items.reduce((s, i) => s + r2(num(i.price) * num(i.qty)), 0);
  const est = o.items.reduce((s, i) => s + num(i.lb), 0);
  const lb = r2(o.items.reduce((s, i) => s + (has(i.lbReal) ? num(i.lbReal) : num(i.lb)), 0));
  const weighed = o.items.length > 0 && o.items.every(i => has(i.lbReal));
  const bill = lb > 0 ? Math.max(lb, num(o.minLb)) : 0;
  const goods = r2(items), tax = r2(num(o.tax)), fee = r2(goods * num(o.fee) / 100), ship = r2(bill * num(o.lbSell));
  const total = r2(goods + tax + fee + ship), deposit = r2(total * num(o.dep) / 100);
  const paid = r2(o.payments.reduce((s, p) => s + (p.kind === "dev" ? -1 : 1) * num(p.usd), 0));
  const store = has(o.storePaid) ? num(o.storePaid) : r2(goods + tax);
  const shipCost = r2(lb * num(o.lbCost));
  const gShip = r2(ship - shipCost), gStore = r2(goods + tax - store);
  const off = o.status === "cancelado";
  return { goods, tax, fee, est: r2(est), lb, bill, weighed, ship, total, deposit, paid, due: r2(total - paid), store, shipCost, cost: r2(store + shipCost), gShip, gStore, gain: off ? 0 : r2(fee + gShip + gStore) };
}
if (typeof module !== "undefined") module.exports = { calc, r2, num, has };
