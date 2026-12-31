import { useEffect, useState, useCallback, useRef } from 'react';
import type { TFunction } from 'i18next';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import {
  FiPackage,
  FiShoppingBag,
  FiClock,
  FiArrowRight,
  FiTrendingUp,
  FiTrendingDown,
  FiUsers,
  FiDollarSign,
  FiAlertTriangle,
  FiDownload,
  FiChevronDown,
  FiFileText,
  FiBarChart2,
  FiTruck,
} from 'react-icons/fi';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';
import { AdminPageLayout } from '../../components/admin/ui';
import { productService } from '../../services/productService';
import { orderService } from '../../services/orderService';
import { storeService } from '../../services/storeService';
import {
  analyticsService,
  type RevenueSummaryDto,
  type RevenueByDateDto,
  type TopProductDto,
  type OrderStatusBreakdownDto,
} from '../../services/analyticsService';

// ─── Types ───────────────────────────────────────────────────────────────────

interface Stats {
  totalProducts: number;
  totalOrders: number;
  pendingOrders: number;
}

type PeriodDays = 7 | 30 | 90;

// ─── Constants ───────────────────────────────────────────────────────────────

const STATUS_COLORS: Record<string, string> = {
  Pending: '#f59e0b',
  Confirmed: '#3b82f6',
  Shipped: '#8b5cf6',
  Delivered: '#10b981',
  Cancelled: '#ef4444',
};

const getPeriodOptions = (t: TFunction) => [
  { label: t('period7d'), days: 7 as PeriodDays },
  { label: t('period30d'), days: 30 as PeriodDays },
  { label: t('period90d'), days: 90 as PeriodDays },
];

// ─── Helpers ─────────────────────────────────────────────────────────────────

const vnd = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' });

function formatVnd(value: number): string {
  return vnd.format(value);
}

function formatVndShort(value: number): string {
  if (value >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(1)}B`;
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(0)}K`;
  return String(value);
}

function getDateRange(days: PeriodDays): { from: string; to: string } {
  const to = new Date();
  const from = new Date();
  from.setDate(from.getDate() - (days - 1));
  const fmt = (d: Date) => d.toISOString().slice(0, 10);
  return { from: fmt(from), to: fmt(to) };
}

function formatXAxisDate(dateStr: string): string {
  const d = new Date(dateStr);
  return `${d.getDate()}/${d.getMonth() + 1}`;
}

// ─── Sub-components ──────────────────────────────────────────────────────────

const CARD_CLS =
  'rounded-2xl border border-slate-100 bg-white shadow-sm transition-all duration-300 hover:shadow-md';

function SkeletonCard({ className = '' }: { className?: string }) {
  return (
    <div className={`${CARD_CLS} p-3.5 animate-pulse sm:p-5 ${className}`}>
      <div className="mb-4 flex items-center justify-between">
        <div className="h-3 w-1/2 rounded bg-slate-100" />
        <div className="h-9 w-9 rounded-xl bg-slate-100 sm:h-12 sm:w-12" />
      </div>
      <div className="h-6 w-3/4 rounded bg-slate-100" />
    </div>
  );
}

function SkeletonChart({ height = 280 }: { height?: number }) {
  return (
    <div className={`${CARD_CLS} p-5 animate-pulse`}>
      <div className="mb-4 h-4 w-1/3 rounded bg-slate-100" />
      <div className="rounded-xl bg-slate-100" style={{ height }} />
    </div>
  );
}

interface KpiCardProps {
  label: string;
  value: string;
  icon: React.ElementType;
  iconCls: string;
  growth?: number;
  hint?: string;
  featured?: boolean;
  className?: string;
}

function KpiCard({
  label,
  value,
  icon: Icon,
  iconCls,
  growth,
  hint,
  featured = false,
  className = '',
}: KpiCardProps) {
  const isPositive = growth !== undefined && growth >= 0;

  return (
    <div
      className={`group relative overflow-hidden rounded-2xl border p-3.5 shadow-sm transition-all duration-300 active:scale-[0.99] sm:p-5 md:hover:-translate-y-0.5 md:hover:shadow-md ${
        featured
          ? 'border-transparent bg-gradient-to-br from-rose-500 via-rose-500 to-rose-600 text-white shadow-rose-500/15'
          : 'border-slate-100 bg-white'
      } ${className}`}
    >
      {featured && (
        <div className="pointer-events-none absolute -right-6 -top-8 h-24 w-24 rounded-full bg-white/10 blur-2xl" />
      )}

      <div className="relative flex items-start justify-between gap-2">
        <p
          className={`text-xs font-medium ${
            featured ? 'text-rose-50/90' : 'text-slate-500'
          }`}
        >
          {label}
        </p>
        <div
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl sm:h-12 sm:w-12 ${
            featured ? 'bg-white/20 text-white' : iconCls
          }`}
        >
          <Icon className="h-[18px] w-[18px] sm:h-[22px] sm:w-[22px]" />
        </div>
      </div>

      <div className="relative mt-1.5 sm:mt-2">
        <p
          className={`text-xl font-bold tracking-tight tabular-nums sm:text-2xl ${
            featured ? 'text-white' : 'text-slate-800'
          }`}
        >
          {value}
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
          {hint && (
            <span
              className={`text-[11px] ${
                featured ? 'text-rose-50/80' : 'text-slate-400'
              }`}
            >
              {hint}
            </span>
          )}
          {growth !== undefined && (
            <span
              className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-semibold sm:text-[11px] ${
                featured
                  ? 'bg-white/20 text-white'
                  : isPositive
                    ? 'bg-emerald-50 text-emerald-600'
                    : 'bg-rose-50 text-rose-600'
              }`}
            >
              {isPositive ? <FiTrendingUp size={11} /> : <FiTrendingDown size={11} />}
              {isPositive ? '+' : ''}
              {growth.toFixed(1)}%
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Custom Tooltip ──────────────────────────────────────────────────────────

function RevenueTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: { value: number }[];
  label?: string;
}) {
  const { t } = useTranslation('admin');
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-2xl border border-slate-100 bg-white/95 px-4 py-3 text-sm shadow-xl backdrop-blur">
      <p className="mb-1 text-xs font-medium text-slate-400">{label}</p>
      <p className="font-semibold tabular-nums text-rose-600">
        {formatVnd(payload[0].value)}
      </p>
      {payload[1] && (
        <p className="mt-0.5 text-xs text-slate-500">
          {t('orderCount', { count: payload[1].value })}
        </p>
      )}
    </div>
  );
}

function ExportMenu({
  exporting,
  onExportCsv,
  onExportPdf,
  compact = false,
}: {
  exporting: 'csv' | 'pdf' | null;
  onExportCsv: () => void;
  onExportPdf: () => void;
  compact?: boolean;
}) {
  const { t } = useTranslation('admin');
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleClick = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [open]);

  return (
    <div className="relative shrink-0" ref={menuRef}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        disabled={exporting !== null}
        className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white font-semibold text-slate-600 shadow-sm transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 ${
          compact ? 'px-3 text-[11px]' : 'px-4 text-sm'
        }`}
      >
        <FiDownload size={14} aria-hidden />
        <span className="whitespace-nowrap">{t('exportReport')}</span>
        <FiChevronDown size={13} aria-hidden className="hidden sm:block" />
      </button>

      {open && (
        <div className="absolute right-0 top-12 z-50 w-48 rounded-2xl border border-slate-100 bg-white p-1.5 shadow-xl">
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onExportCsv();
            }}
            disabled={exporting !== null}
            className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm font-medium text-slate-600 transition-colors hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
          >
            <FiFileText size={15} aria-hidden />
            {exporting === 'csv' ? t('exportingCsv') : t('exportCsv')}
          </button>
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onExportPdf();
            }}
            disabled={exporting !== null}
            className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm font-medium text-slate-600 transition-colors hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
          >
            <FiFileText size={15} aria-hidden />
            {exporting === 'pdf' ? t('exportingPdf') : t('exportPdf')}
          </button>
        </div>
      )}
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function AdminDashboardPage() {
  const { t } = useTranslation(['admin', 'common']);
  const { t: tToast } = useTranslation('toast');
  const [stats, setStats] = useState<Stats | null>(null);
  const [period, setPeriod] = useState<PeriodDays>(30);
  const [lowStockCount, setLowStockCount] = useState<number | null>(null);

  const [summary, setSummary] = useState<RevenueSummaryDto | null>(null);
  const [revenueData, setRevenueData] = useState<RevenueByDateDto[]>([]);
  const [topProducts, setTopProducts] = useState<TopProductDto[]>([]);
  const [orderStatus, setOrderStatus] = useState<OrderStatusBreakdownDto[]>([]);

  const [analyticsLoading, setAnalyticsLoading] = useState(true);
  const [exporting, setExporting] = useState<'csv' | 'pdf' | null>(null);

  // Static stats (products / total orders / pending)
  const loadStats = useCallback(() => {
    Promise.all([
      productService.getProducts({ page: 1, pageSize: 1 }),
      orderService.getAllOrders({ page: 1, pageSize: 1 }),
      orderService.getAllOrders({ page: 1, pageSize: 1, statusFilter: 1 }),
    ])
      .then(([products, allOrders, pendingOrders]) => {
        setStats({
          totalProducts: products.totalCount,
          totalOrders: allOrders.totalCount,
          pendingOrders: pendingOrders.totalCount,
        });
      })
      .catch(() => {});

    // Load low stock count from the first store
    storeService
      .getStores()
      .then((stores) => {
        if (stores.length === 0) return;
        return storeService.getLowStockProducts(stores[0].id);
      })
      .then((items) => {
        if (items) setLowStockCount(items.length);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  // Analytics fetch — re-runs whenever period changes
  const fetchAnalytics = useCallback(async (days: PeriodDays) => {
    setAnalyticsLoading(true);
    const { from, to } = getDateRange(days);
    try {
      const [summaryRes, revenueRes, topRes, statusRes] = await Promise.all([
        analyticsService.getSummary(from, to),
        analyticsService.getRevenueByDate(from, to),
        analyticsService.getTopProducts(from, to, 5),
        analyticsService.getOrderStatusBreakdown(),
      ]);
      setSummary(summaryRes);
      setRevenueData(revenueRes);
      setTopProducts(topRes);
      setOrderStatus(statusRes);
    } catch {
      // silently ignore — keep previous data or empty state
    } finally {
      setAnalyticsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAnalytics(period);
  }, [period, fetchAnalytics]);

  const handleRefresh = useCallback(() => {
    loadStats();
    void fetchAnalytics(period);
  }, [fetchAnalytics, loadStats, period]);

  const handleExportCsv = async () => {
    setExporting('csv');
    try {
      const { from, to } = getDateRange(period);
      await analyticsService.exportCsv(new Date(from), new Date(to));
      toast.success(tToast('exportSuccess'));
    } catch {
      toast.error(tToast('exportFailed'));
    } finally {
      setExporting(null);
    }
  };

  const handleExportPdf = async () => {
    setExporting('pdf');
    try {
      const { from, to } = getDateRange(period);
      await analyticsService.exportPdf(new Date(from), new Date(to));
      toast.success(tToast('exportSuccess'));
    } catch {
      toast.error(tToast('exportFailed'));
    } finally {
      setExporting(null);
    }
  };

  // ── Derived data ────────────────────────────────────────────────────────────

  const getStatusLabel = (status: string) => t(`status_${status}`, { ns: 'order' });

  const pieData = orderStatus.map((s) => ({
    name: getStatusLabel(s.status),
    value: s.count,
    color: STATUS_COLORS[s.status] ?? '#94a3b8',
  }));

  const hasRevenueData = revenueData.some((item) => item.revenue > 0);
  const shippedOrders = orderStatus
    .filter((s) => ['Shipped', 'Shipping', 'OutForDelivery'].includes(s.status))
    .reduce((sum, item) => sum + item.count, 0);

  const hour = new Date().getHours();
  const greeting =
    hour < 12
      ? t('dashboardGreetingMorning')
      : hour < 18
        ? t('dashboardGreetingAfternoon')
        : t('dashboardGreetingEvening');

  const attentionItems = [
    {
      to: '/admin/orders',
      label: t('statPending'),
      value: stats?.pendingOrders ?? 0,
      icon: FiClock,
      iconCls: 'bg-amber-50 text-amber-600',
      badgeCls: 'bg-amber-50 text-amber-700',
    },
    {
      to: '/admin/orders',
      label: t('statOrders'),
      value: shippedOrders,
      icon: FiTruck,
      iconCls: 'bg-sky-50 text-sky-600',
      badgeCls: 'bg-sky-50 text-sky-700',
    },
    {
      to: '/admin/inventory',
      label: t('statLowStock'),
      value: lowStockCount ?? 0,
      icon: FiAlertTriangle,
      iconCls: 'bg-rose-50 text-rose-600',
      badgeCls: 'bg-rose-50 text-rose-600',
    },
    {
      to: '/admin/products',
      label: t('statFood'),
      value: stats?.totalProducts ?? 0,
      icon: FiPackage,
      iconCls: 'bg-violet-50 text-violet-600',
      badgeCls: 'bg-violet-50 text-violet-700',
    },
  ];

  // ── Render ──────────────────────────────────────────────────────────────────

  const periodControl = (fullWidth = false) => (
    <div
      className={`inline-flex items-center rounded-2xl bg-slate-100 p-1 ${
        fullWidth ? 'w-full' : ''
      }`}
    >
      {getPeriodOptions(t).map(({ label, days }) => (
        <button
          key={days}
          type="button"
          onClick={() => setPeriod(days)}
          className={`h-10 flex-1 rounded-xl px-2.5 text-[11px] font-semibold transition-all sm:h-9 sm:flex-none sm:px-3 sm:text-xs ${
            period === days
              ? 'bg-white text-rose-600 shadow-sm'
              : 'text-slate-500 hover:text-rose-600'
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );

  return (
    <AdminPageLayout
      title={t('overview')}
      subtitle={greeting}
      onRefresh={handleRefresh}
      actions={
        <>
          {periodControl(false)}
          <ExportMenu
            exporting={exporting}
            onExportCsv={() => void handleExportCsv()}
            onExportPdf={() => void handleExportPdf()}
          />
        </>
      }
      mobileActions={
        <div className="flex w-full items-center gap-2">
          {periodControl(true)}
          <ExportMenu
            compact
            exporting={exporting}
            onExportCsv={() => void handleExportCsv()}
            onExportPdf={() => void handleExportPdf()}
          />
        </div>
      }
    >
      <div className="soft-reveal space-y-5 sm:space-y-6">
        {/* ── Tier 2: KPI kinh doanh theo kỳ ───────────────────────────────── */}
        <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
          {analyticsLoading ? (
            Array.from({ length: 4 }).map((_, i) => (
              <SkeletonCard
                key={i}
                className={
                  i === 0 || i === 3 ? 'col-span-2 lg:col-span-1' : ''
                }
              />
            ))
          ) : (
            <>
              <KpiCard
                featured
                className="col-span-2 lg:col-span-1"
                label={t('kpiRevenue')}
                value={formatVnd(summary?.totalRevenue ?? 0)}
                icon={FiDollarSign}
                iconCls="bg-white/20 text-white"
                growth={summary?.revenueGrowthPercent}
                hint={t('kpiInPeriod', { days: period })}
              />
              <KpiCard
                label={t('kpiOrderCount')}
                value={String(summary?.totalOrders ?? 0)}
                icon={FiShoppingBag}
                iconCls="bg-rose-50 text-rose-600"
                hint={t('kpiInPeriod', { days: period })}
              />
              <KpiCard
                label={t('kpiAvgOrder')}
                value={formatVnd(summary?.averageOrderValue ?? 0)}
                icon={FiTrendingUp}
                iconCls="bg-orange-50 text-orange-600"
                hint={t('kpiInPeriod', { days: period })}
              />
              <KpiCard
                className="col-span-2 lg:col-span-1"
                label={t('kpiNewCustomers')}
                value={String(summary?.newCustomers ?? 0)}
                icon={FiUsers}
                iconCls="bg-violet-50 text-violet-600"
                hint={t('kpiInPeriod', { days: period })}
              />
            </>
          )}
        </div>

        {/* ── Tier 3: Biểu đồ doanh thu + Vận hành tức thời ─────────────────── */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Chart 8/12 */}
          <div className={`${CARD_CLS} order-2 p-4 sm:p-6 lg:order-1 lg:col-span-8`}>
            <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-800">
                  {t('chartRevByDay')}
                </h2>
                <p className="mt-0.5 text-xs text-slate-400">
                  {t('kpiInPeriod', { days: period })}
                </p>
              </div>
            </div>

            {analyticsLoading ? (
              <div className="h-[280px] animate-pulse rounded-xl bg-slate-100" />
            ) : hasRevenueData ? (
              <ResponsiveContainer width="100%" height={280}>
                <AreaChart
                  data={revenueData}
                  margin={{ top: 4, right: 16, left: 0, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="revenueFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#fb7185" stopOpacity={0.35} />
                      <stop offset="100%" stopColor="#fb7185" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="#f1f5f9"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="date"
                    tickFormatter={formatXAxisDate}
                    tick={{ fontSize: 11, fill: '#94a3b8' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tickFormatter={formatVndShort}
                    tick={{ fontSize: 11, fill: '#94a3b8' }}
                    axisLine={false}
                    tickLine={false}
                    width={52}
                  />
                  <Tooltip
                    content={<RevenueTooltip />}
                    cursor={{ stroke: '#fecdd3', strokeWidth: 1 }}
                  />
                  <Area
                    type="monotone"
                    dataKey="revenue"
                    stroke="#e11d48"
                    strokeWidth={2.5}
                    fill="url(#revenueFill)"
                    activeDot={{ r: 5, fill: '#e11d48', stroke: '#fff', strokeWidth: 2 }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-[280px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-4 text-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white text-slate-300 shadow-sm">
                  <FiBarChart2 size={28} />
                </div>
                <p className="mt-4 text-sm font-semibold text-slate-600">
                  {t('revenueEmptyTitle')}
                </p>
                <p className="mt-1 max-w-sm text-xs text-slate-400">
                  {t('revenueEmptyHint')}
                </p>
                <button
                  type="button"
                  onClick={() => setPeriod(90)}
                  className="mt-4 inline-flex h-9 items-center rounded-xl bg-rose-600 px-4 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-rose-700"
                >
                  {t('revenueEmptyCta')}
                </button>
              </div>
            )}
          </div>

          {/* Attention panel 4/12 */}
          <div className={`${CARD_CLS} order-1 p-4 sm:p-6 lg:order-2 lg:col-span-4`}>
            <div className="mb-4 flex items-start justify-between gap-3">
              <h2 className="text-base font-semibold text-slate-800">
                {t('attentionPanelTitle')}
              </h2>
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
                <FiAlertTriangle size={16} />
              </span>
            </div>

            <div className="space-y-3">
              {attentionItems.map((item) => (
                <Link
                  key={`${item.to}-${item.label}`}
                  to={item.to}
                  className="group flex min-h-[56px] items-center gap-3 rounded-2xl border border-slate-100 bg-slate-50/60 p-3 transition-all hover:border-rose-100 hover:bg-white hover:shadow-sm active:scale-[0.99]"
                >
                  <span
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${item.iconCls}`}
                  >
                    <item.icon size={18} />
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-700">
                    {item.label}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-1 text-sm font-bold tabular-nums ${item.badgeCls}`}
                  >
                    {item.value}
                  </span>
                  <FiArrowRight
                    size={14}
                    className="shrink-0 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-rose-500"
                  />
                </Link>
              ))}
            </div>
          </div>
        </div>

        {/* ── Bottom insights ──────────────────────────────────────────────── */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {analyticsLoading ? (
            <SkeletonChart height={260} />
          ) : (
            <div className={`${CARD_CLS} p-4 sm:p-6`}>
              <h2 className="mb-4 text-base font-semibold text-slate-800">
                {t('chartTop5')}
              </h2>
              {topProducts.length === 0 ? (
                <p className="py-16 text-center text-sm text-slate-400">
                  {t('noData', { ns: 'common' })}
                </p>
              ) : (
                <ResponsiveContainer width="100%" height={260}>
                  <BarChart
                    layout="vertical"
                    data={topProducts}
                    margin={{ top: 0, right: 16, left: 0, bottom: 0 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="#f1f5f9"
                      horizontal={false}
                    />
                    <XAxis
                      type="number"
                      tick={{ fontSize: 11, fill: '#94a3b8' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      type="category"
                      dataKey="productName"
                      width={130}
                      tick={{ fontSize: 11, fill: '#475569' }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v: string) =>
                        v.length > 18 ? v.slice(0, 17) + '…' : v
                      }
                    />
                    <Tooltip contentStyle={{ fontSize: 12, borderRadius: 12, borderColor: '#f1f5f9' }} />
                    <Bar dataKey="totalQuantity" fill="#e11d48" radius={[0, 6, 6, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          )}

          {analyticsLoading ? (
            <SkeletonChart height={260} />
          ) : (
            <div className={`${CARD_CLS} p-4 sm:p-6`}>
              <h2 className="mb-4 text-base font-semibold text-slate-800">
                {t('chartOrderStatus')}
              </h2>
              {pieData.length === 0 ? (
                <p className="py-16 text-center text-sm text-slate-400">
                  {t('noData', { ns: 'common' })}
                </p>
              ) : (
                <ResponsiveContainer width="100%" height={260}>
                  <PieChart>
                    <Pie
                      data={pieData}
                      cx="50%"
                      cy="45%"
                      innerRadius={65}
                      outerRadius={100}
                      paddingAngle={3}
                      dataKey="value"
                    >
                      {pieData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={{ fontSize: 12, borderRadius: 12, borderColor: '#f1f5f9' }} />
                    <Legend
                      iconType="circle"
                      iconSize={8}
                      wrapperStyle={{ fontSize: 11 }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </div>
          )}
        </div>

        {/* ── Quick nav ────────────────────────────────────────────────────── */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[
            { to: '/admin/products', title: t('manageFood'), desc: t('dashboardTaskManageFood') },
            { to: '/admin/orders', title: t('manageDeliveries'), desc: t('dashboardTaskManageOrders') },
            { to: '/admin/stores', title: t('manageBranches'), desc: t('dashboardTaskManageBranches') },
            { to: '/admin/flash-sales', title: t('navFlashSales'), desc: t('dashboardTaskManageFlashSales') },
            { to: '/admin/promotional-prices', title: t('navPromoPrice'), desc: t('dashboardTaskManagePromoPrice') },
          ].map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className="group rounded-2xl border border-slate-100 bg-white p-4 shadow-sm transition-all duration-300 active:scale-[0.99] hover:border-rose-100 hover:shadow-md sm:p-5 md:hover:-translate-y-0.5"
            >
              <div className="mb-2 flex items-center justify-between gap-3">
                <h3 className="font-semibold text-slate-800">{item.title}</h3>
                <FiArrowRight
                  size={16}
                  className="text-slate-300 transition-colors group-hover:translate-x-0.5 group-hover:text-rose-600"
                />
              </div>
              <p className="text-sm text-slate-500">{item.desc}</p>
            </Link>
          ))}
        </div>
      </div>
    </AdminPageLayout>
  );
}
