// Statistiques calculées côté navigateur à partir des données RÉELLES déjà
// chargées par l'administrateur (commandes, catalogue, zones de vente,
// journal des visites). Aucune donnée fictive : chaque fonction agrège
// uniquement ce qui lui est passé, et renvoie des zéros / listes vides
// quand il n'y a encore rien à montrer.

const pad = (n) => String(n).padStart(2, '0');

export function dayKey(date) {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return null;
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function dayLabel(key) {
  const [y, m, d] = String(key || '').split('-').map(Number);
  if (!y || !m || !d) return '';
  return `${pad(d)}/${pad(m)}`;
}

/** Série journalière (nombre de commandes + chiffre d'affaires hors annulées). */
export function computeDailySeries(orders = [], days = 14, now = new Date()) {
  const series = [];
  const byKey = new Map();
  for (let i = days - 1; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    const key = dayKey(d);
    const entry = { key, label: dayLabel(key), orders: 0, revenue: 0 };
    series.push(entry);
    byKey.set(key, entry);
  }
  for (const order of orders || []) {
    const entry = byKey.get(dayKey(order.createdAt));
    if (!entry) continue;
    entry.orders += 1;
    if (order.status !== 'cancelled') entry.revenue += Number(order.total || 0);
  }
  return series;
}

export const ORDER_STATUS_META = [
  { id: 'pending', label: 'Nouvelles / à vérifier', color: '#F59E0B' },
  { id: 'preparing', label: 'En préparation', color: '#2F80ED' },
  { id: 'shipped', label: 'En livraison', color: '#7C5CBF' },
  { id: 'delivered', label: 'Livrées', color: '#1F9D66' },
  { id: 'cancelled', label: 'Annulées', color: '#E05252' },
];

/** Répartition des commandes chargées par statut. */
export function computeStatusBreakdown(orders = []) {
  const counts = new Map();
  for (const order of orders || []) {
    const status = ORDER_STATUS_META.some((s) => s.id === order.status) ? order.status : 'pending';
    counts.set(status, (counts.get(status) || 0) + 1);
  }
  return ORDER_STATUS_META.map((meta) => ({
    ...meta,
    value: counts.get(meta.id) || 0,
  })).filter((row) => row.value > 0);
}

const itemRevenue = (item) =>
  Number(item.netLineTotal ?? item.lineTotal ?? (Number(item.unitPrice || 0) * Number(item.quantity || 1)) ?? 0) || 0;

function productMaps(products = []) {
  const byId = new Map();
  const byName = new Map();
  for (const p of products || []) {
    if (p?.id != null) byId.set(String(p.id), p);
    if (p?.name) byName.set(String(p.name).toLowerCase(), p);
  }
  return { byId, byName };
}

function findProduct(item, maps) {
  return (
    maps.byId.get(String(item.productId ?? item.id ?? '')) ||
    maps.byName.get(String(item.name || '').toLowerCase()) ||
    null
  );
}

/** Top produits vendus (hors commandes annulées) : quantités + revenu. */
export function computeTopProducts(orders = [], products = [], limit = 6) {
  const maps = productMaps(products);
  const agg = new Map();
  for (const order of orders || []) {
    if (order.status === 'cancelled') continue;
    for (const item of order.items || []) {
      const product = findProduct(item, maps);
      const key = String(item.productId ?? product?.id ?? item.name ?? 'Article inconnu');
      const row =
        agg.get(key) || {
          id: key,
          label: product?.name || item.name || 'Article inconnu',
          category: product?.category || '',
          quantity: 0,
          revenue: 0,
        };
      row.quantity += Number(item.quantity || 1) || 1;
      row.revenue += itemRevenue(item);
      agg.set(key, row);
    }
  }
  return [...agg.values()].sort((a, b) => b.revenue - a.revenue || b.quantity - a.quantity).slice(0, limit);
}

/** Chiffre d'affaires par rayon (catégorie catalogue du produit vendu). */
export function computeCategorySales(orders = [], products = [], categories = []) {
  const labelOf = new Map((categories || []).map((c) => [c.id, c.shortLabel || c.label || c.id]));
  const maps = productMaps(products);
  const agg = new Map();
  for (const order of orders || []) {
    if (order.status === 'cancelled') continue;
    for (const item of order.items || []) {
      const product = findProduct(item, maps);
      const catId = product?.category || 'autre';
      const row = agg.get(catId) || { id: catId, label: labelOf.get(catId) || 'Autre rayon', value: 0, quantity: 0 };
      row.value += itemRevenue(item);
      row.quantity += Number(item.quantity || 1) || 1;
      agg.set(catId, row);
    }
  }
  return [...agg.values()].filter((r) => r.value > 0).sort((a, b) => b.value - a.value);
}

/** Répartition par moyen de paiement (hors annulées). */
export function computePaymentBreakdown(orders = []) {
  const agg = new Map();
  for (const order of orders || []) {
    if (order.status === 'cancelled') continue;
    const raw = order.paymentMethod || order.paymentProvider || 'Non renseigné';
    const label = String(raw).replace(/_/g, ' ').trim();
    agg.set(label, (agg.get(label) || 0) + 1);
  }
  return [...agg.entries()]
    .map(([label, value]) => ({ label, value }))
    .sort((a, b) => b.value - a.value);
}

/** Articles par rayon + état des stocks (onglet Catalogue). */
export function computeCategoryStock(products = [], categories = []) {
  const labelOf = new Map((categories || []).map((c) => [c.id, c.shortLabel || c.label || c.id]));
  const agg = new Map();
  for (const p of products || []) {
    const catId = p.category || 'autre';
    const row = agg.get(catId) || {
      id: catId,
      label: labelOf.get(catId) || 'Autre rayon',
      count: 0,
      stock: 0,
      lowStock: 0,
      inactive: 0,
    };
    row.count += 1;
    row.stock += Number(p.stock || 0);
    if (Number(p.stock || 0) <= 5) row.lowStock += 1;
    if (p.active === false) row.inactive += 1;
    agg.set(catId, row);
  }
  return [...agg.values()].sort((a, b) => b.count - a.count);
}

const nbVues = (p) => new Set([p.imageUrl, ...(p.galleryUrls || [])].filter(Boolean)).size;

/** Couverture photos : articles montrant au moins 3 vues distinctes. */
export function computePhotoCoverage(products = []) {
  let complete = 0;
  for (const p of products || []) {
    if (nbVues(p) >= 3) complete += 1;
  }
  const total = (products || []).length;
  return [
    { label: 'Au moins 3 vues', value: complete, color: '#1F9D66' },
    { label: 'À compléter (< 3 vues)', value: Math.max(0, total - complete), color: '#F59E0B' },
  ].filter((r) => r.value > 0);
}

/** Visites par heure de la journée (journal des visiteurs chargé). */
export function computeVisitorHours(events = []) {
  const hours = Array.from({ length: 24 }, (_, h) => ({ id: h, label: `${pad(h)}h`, value: 0 }));
  for (const ev of events || []) {
    const d = new Date(ev.createdAt);
    if (Number.isNaN(d.getTime())) continue;
    hours[d.getHours()].value += 1;
  }
  return hours;
}

/** Pages les plus consultées (journal des visiteurs chargé). */
export function computeTopPages(events = [], limit = 6) {
  const agg = new Map();
  for (const ev of events || []) {
    const path = ev.path || 'Page sans chemin';
    agg.set(path, (agg.get(path) || 0) + 1);
  }
  return [...agg.entries()]
    .map(([label, value]) => ({ label, value }))
    .sort((a, b) => b.value - a.value)
    .slice(0, limit);
}

/** Zones de vente triées par chiffre d'affaires (données serveur agrégées). */
export function computeZoneSeries(salesByZone = [], limit = 8) {
  return (salesByZone || [])
    .map((z) => ({ label: z.zone || 'Zone inconnue', value: Number(z.revenue || 0), count: Number(z.ordersCount || 0) }))
    .filter((z) => z.value > 0)
    .sort((a, b) => b.value - a.value)
    .slice(0, limit);
}
