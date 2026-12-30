import React from 'react';
import { TrendingUp, PieChart, Trophy, MapPin, CreditCard, Camera, Clock3, FileText, Layers } from 'lucide-react';
import { CATEGORIES, formatFcfa } from '../../shared/catalog.js';
import {
  computeDailySeries,
  computeStatusBreakdown,
  computeTopProducts,
  computeCategorySales,
  computePaymentBreakdown,
  computeZoneSeries,
  computeCategoryStock,
  computePhotoCoverage,
  computeVisitorHours,
  computeTopPages,
} from './adminStats.js';

const PALETTE = ['#0F443E', '#D95D24', '#FF9900', '#007185', '#2F80ED', '#7C5CBF', '#C2185B', '#1F9D66'];
const withColors = (rows) => rows.map((r, i) => ({ color: PALETTE[i % PALETTE.length], ...r }));

function ChartCard({ title, subtitle, icon: Icon, children, className = '' }) {
  return (
    <div className={`w-full min-w-0 overflow-hidden rounded-3xl border border-[#E5DEC9] bg-white p-4 shadow-2xs sm:p-5 ${className}`}>
      <div className="flex items-start gap-2.5">
        {Icon && (
          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#0F443E]/10 text-[#0F443E]">
            <Icon className="w-4 h-4" />
          </span>
        )}
        <div className="min-w-0">
          <h3 className="text-sm sm:text-base font-extrabold text-[#0F443E] leading-tight">{title}</h3>
          {subtitle && <p className="text-[11px] sm:text-xs text-stone-500 mt-0.5">{subtitle}</p>}
        </div>
      </div>
      <div className="mt-4 w-full min-w-0">{children}</div>
    </div>
  );
}

function EmptyChart({ text = 'Aucune donnée pour le moment — ce diagramme se remplira dès les premières données réelles.' }) {
  return (
    <div className="rounded-2xl border border-dashed border-[#DED6C1] bg-[#FAF7F0] px-4 py-6 text-center text-xs text-stone-500">
      {text}
    </div>
  );
}

/** Diagramme en colonnes (série journalière CA ou commandes). */
export function ColumnChart({ data = [], valueKey = 'revenue', formatValue = (v) => v, color = '#D95D24', ariaLabel }) {
  const max = Math.max(0, ...data.map((d) => Number(d[valueKey] || 0)));
  if (!data.length || max === 0) return <EmptyChart />;
  const step = Math.max(1, Math.ceil(data.length / 8));
  return (
    <div className="w-full min-w-0" role="img" aria-label={ariaLabel || 'Diagramme en colonnes'}>
      <div className="flex h-40 sm:h-44 items-end gap-1 sm:gap-1.5 border-b border-[#EAE2CE] pb-0">
        {data.map((d) => {
          const v = Number(d[valueKey] || 0);
          const pct = max > 0 ? Math.max(v > 0 ? 4 : 0, (v / max) * 100) : 0;
          return (
            <div
              key={d.key || d.label}
              className="flex-1 min-w-0 rounded-t-lg transition-all duration-700"
              style={{
                height: `${pct}%`,
                background: `linear-gradient(180deg, ${color} 0%, ${color}CC 100%)`,
                opacity: v > 0 ? 1 : 0.15,
              }}
              title={`${d.label} : ${formatValue(v)}`}
            />
          );
        })}
      </div>
      <div className="mt-1.5 flex gap-1 sm:gap-1.5">
        {data.map((d, i) => (
          <div key={`lbl-${d.key || d.label}`} className="flex-1 min-w-0 text-center text-[9px] sm:text-[10px] font-semibold text-stone-500 truncate">
            {i % step === 0 ? d.label : ''}
          </div>
        ))}
      </div>
      <p className="mt-2 text-[11px] text-stone-500">
        Pic : <strong className="text-[#0F443E]">{formatValue(max)}</strong>
      </p>
    </div>
  );
}

/** Diagramme circulaire (anneau) avec légende chiffrée. */
export function DonutChart({ data = [], centerLabel = 'total', formatValue = (v) => v }) {
  const rows = data.filter((d) => Number(d.value) > 0);
  const total = rows.reduce((s, d) => s + Number(d.value || 0), 0);
  if (!rows.length || total === 0) return <EmptyChart />;
  const R = 42;
  const C = 2 * Math.PI * R;
  let offset = 0;
  return (
    <div className="flex min-w-0 flex-col items-center gap-4 sm:flex-row" role="img" aria-label="Diagramme circulaire">
      <div className="relative h-32 w-32 shrink-0 sm:h-36 sm:w-36">
        <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
          <circle cx="50" cy="50" r={R} fill="none" stroke="#EFE9D8" strokeWidth="16" />
          {rows.map((d) => {
            const frac = Number(d.value) / total;
            const dash = frac * C;
            const el = (
              <circle
                key={d.label}
                cx="50"
                cy="50"
                r={R}
                fill="none"
                stroke={d.color || '#0F443E'}
                strokeWidth="16"
                strokeDasharray={`${Math.max(dash - 1.5, 0)} ${C - Math.max(dash - 1.5, 0)}`}
                strokeDashoffset={-offset}
              >
                <title>{`${d.label} : ${formatValue(d.value)}`}</title>
              </circle>
            );
            offset += dash;
            return el;
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-xl font-extrabold text-[#0F443E] leading-none">{formatValue(total)}</span>
          <span className="text-[10px] font-bold uppercase tracking-wide text-stone-400 mt-1">{centerLabel}</span>
        </div>
      </div>
      <ul className="w-full min-w-0 space-y-1.5 text-xs">
        {rows.map((d) => (
          <li key={d.label} className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: d.color || '#0F443E' }} />
            <span className="flex-1 min-w-0 truncate font-semibold text-stone-700">{d.label}</span>
            <span className="shrink-0 font-extrabold tabular-nums text-[#0F443E]">{formatValue(d.value)}</span>
            <span className="w-10 shrink-0 text-right tabular-nums text-stone-400">{Math.round((Number(d.value) / total) * 100)} %</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Barres horizontales proportionnelles avec valeur affichée. */
export function HBarChart({ data = [], formatValue = (v) => v, suffix = '' }) {
  const rows = data.filter((d) => Number(d.value ?? d.quantity ?? 0) > 0);
  const max = Math.max(0, ...rows.map((d) => Number(d.value ?? d.quantity ?? 0)));
  if (!rows.length || max === 0) return <EmptyChart />;
  return (
    <ul className="w-full min-w-0 space-y-3" role="img" aria-label="Diagramme en barres horizontales">
      {rows.map((d, i) => {
        const v = Number(d.value ?? d.quantity ?? 0);
        return (
          <li key={d.label || i} className="min-w-0">
            <div className="flex items-baseline justify-between gap-3 text-xs">
              <span className="min-w-0 truncate font-semibold text-stone-700" title={d.label}>
                {d.label}
                {d.count != null && (
                  <span className="block text-[10px] font-medium text-stone-400">{d.count} cmd</span>
                )}
              </span>
              <span className="shrink-0 font-extrabold tabular-nums text-[#0F443E]">
                {formatValue(v)}
                {suffix}
              </span>
            </div>
            <div className="mt-1.5 h-3 w-full min-w-0 overflow-hidden rounded-full bg-[#EFE9D8]">
              <span
                className="block h-full rounded-full transition-all duration-700"
                style={{ width: `${Math.max((v / max) * 100, 2)}%`, background: d.color || PALETTE[i % PALETTE.length] }}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

const sourceNote = (orders) =>
  orders?.length >= 200
    ? 'Calculé sur les 200 dernières commandes chargées.'
    : 'Calculé sur les commandes chargées dans cette console.';

/** Tableau de bord complet de l'onglet Statistiques. */
export function StatsDashboard({ orders = [], products = [], stats = {} }) {
  const daily = computeDailySeries(orders, 14);
  const status = computeStatusBreakdown(orders);
  const topProducts = computeTopProducts(orders, products, 6).map((r) => ({
    label: r.label,
    quantity: r.quantity,
    value: r.quantity,
    revenue: r.revenue,
  }));
  const byCategory = withColors(computeCategorySales(orders, products, CATEGORIES));
  const byZone = computeZoneSeries(stats.salesByZone, 8);
  const byPayment = withColors(computePaymentBreakdown(orders));
  const totalDailyRevenue = daily.reduce((s, d) => s + d.revenue, 0);

  return (
    <div className="grid w-full min-w-0 grid-cols-1 gap-4 sm:gap-6 lg:col-span-2 lg:grid-cols-2">
      <ChartCard
        title="Chiffre d’affaires — 14 derniers jours"
        subtitle={`Total encaissé (hors annulées) : ${formatFcfa(totalDailyRevenue)} · ${sourceNote(orders)}`}
        icon={TrendingUp}
        className="lg:col-span-2"
      >
        <ColumnChart data={daily} valueKey="revenue" formatValue={(v) => formatFcfa(v)} ariaLabel="Chiffre d'affaires des 14 derniers jours" />
      </ChartCard>

      <ChartCard title="Commandes par statut" subtitle={`${orders.length} commande(s) chargée(s)`} icon={PieChart}>
        <DonutChart data={status} centerLabel="cmd" formatValue={(v) => `${v}`} />
      </ChartCard>

      <ChartCard title="Ventes par ville / zone" subtitle="Chiffre d’affaires par zone de livraison (Daloa & alentours)" icon={MapPin}>
        <HBarChart data={byZone} formatValue={(v) => formatFcfa(v)} />
      </ChartCard>

      <ChartCard title="Top produits vendus" subtitle="Quantités vendues, commandes hors annulées" icon={Trophy}>
        {topProducts.length === 0 ? (
          <EmptyChart />
        ) : (
          <HBarChart
            data={topProducts}
            formatValue={(v) => `${v} u.`}
          />
        )}
        {topProducts.length > 0 && (
          <p className="mt-3 text-[11px] text-stone-500">
            N°1 : <strong className="text-[#0F443E]">{topProducts[0].label}</strong> — {formatFcfa(topProducts[0].revenue)} de revenu
          </p>
        )}
      </ChartCard>

      <ChartCard title="Ventes par rayon" subtitle="Chiffre d’affaires selon le rayon catalogue de chaque article vendu" icon={Layers}>
        <DonutChart data={byCategory} centerLabel="CA" formatValue={(v) => formatFcfa(v)} />
      </ChartCard>

      <ChartCard title="Moyens de paiement" subtitle="Répartition des commandes hors annulées par moyen déclaré" icon={CreditCard} className="lg:col-span-2">
        <DonutChart data={byPayment} centerLabel="cmd" formatValue={(v) => `${v}`} />
      </ChartCard>
    </div>
  );
}

/** Aperçu diagrammes de l'onglet Commandes. */
export function OrdersInsights({ orders = [] }) {
  const daily7 = computeDailySeries(orders, 7);
  const status = computeStatusBreakdown(orders);
  const byPayment = withColors(computePaymentBreakdown(orders));
  return (
    <div className="grid w-full min-w-0 grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <ChartCard title="Commandes par statut" subtitle={`${orders.length} commande(s) chargée(s)`} icon={PieChart}>
        <DonutChart data={status} centerLabel="cmd" formatValue={(v) => `${v}`} />
      </ChartCard>
      <ChartCard title="Commandes — 7 derniers jours" subtitle="Nombre de commandes par jour, tous statuts" icon={TrendingUp}>
        <ColumnChart data={daily7} valueKey="orders" formatValue={(v) => `${v} cmd`} color="#0F443E" ariaLabel="Commandes des 7 derniers jours" />
      </ChartCard>
      <ChartCard title="Moyens de paiement" subtitle="Commandes hors annulées" icon={CreditCard}>
        <DonutChart data={byPayment} centerLabel="cmd" formatValue={(v) => `${v}`} />
      </ChartCard>
    </div>
  );
}

/** Aperçu diagrammes de l'onglet Catalogue. */
export function ProductsInsights({ products = [] }) {
  const byCategory = computeCategoryStock(products, CATEGORIES);
  const coverage = computePhotoCoverage(products);
  const lowStock = [...products]
    .filter((p) => p.active !== false && Number(p.stock || 0) <= 5)
    .sort((a, b) => Number(a.stock || 0) - Number(b.stock || 0))
    .slice(0, 6)
    .map((p) => ({ label: p.name, value: Number(p.stock || 0) }));
  return (
    <div className="grid w-full min-w-0 grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <ChartCard title="Articles par rayon" subtitle={`${products.length} article(s) au catalogue`} icon={Layers}>
        <HBarChart data={byCategory.map((r) => ({ label: r.label, value: r.count }))} formatValue={(v) => `${v} art.`} />
      </ChartCard>
      <ChartCard title="Couverture photos" subtitle="Articles montrant au moins 3 vues distinctes" icon={Camera}>
        <DonutChart data={coverage} centerLabel="articles" formatValue={(v) => `${v}`} />
      </ChartCard>
      <ChartCard title="Stocks faibles (≤ 5)" subtitle="Articles actifs à recharger en priorité" icon={Clock3}>
        {lowStock.length === 0 ? (
          <p className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-5 text-center text-xs font-semibold text-emerald-800">
            Aucun article actif en stock faible.
          </p>
        ) : (
          <HBarChart data={lowStock} formatValue={(v) => `${v} rest.`} />
        )}
      </ChartCard>
    </div>
  );
}

/** Aperçu diagrammes de l'onglet Visiteurs. */
export function VisitorsInsights({ events = [] }) {
  const hours = computeVisitorHours(events);
  const topPages = computeTopPages(events, 6);
  const peak = hours.reduce((a, b) => (b.value > a.value ? b : a), hours[0]);
  return (
    <div className="grid w-full min-w-0 grid-cols-1 gap-4 lg:grid-cols-2">
      <ChartCard
        title="Visites par heure"
        subtitle={events.length ? `Pic d’activité à ${peak.label} (${peak.value} visite(s)) · journal chargé` : 'Journal des visites chargé'}
        icon={Clock3}
      >
        <ColumnChart data={hours} valueKey="value" formatValue={(v) => `${v} visite(s)`} color="#007185" ariaLabel="Visites par heure" />
      </ChartCard>
      <ChartCard title="Pages les plus consultées" subtitle="D’après le journal des visites chargé" icon={FileText}>
        <HBarChart data={topPages.map((r, i) => ({ ...r, color: PALETTE[i % PALETTE.length] }))} formatValue={(v) => `${v} vis.`} />
      </ChartCard>
    </div>
  );
}
