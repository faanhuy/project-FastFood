import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  FiAlertCircle,
  FiChevronRight,
  FiDollarSign,
  FiMapPin,
  FiPackage,
  FiRefreshCw,
  FiSearch,
  FiUser,
  FiX,
} from 'react-icons/fi';
import type { ShipmentStatus } from '../types/delivery';
import { STATUS_ACCENT, STATUS_BADGE } from '../utils/shipmentStatus';
import { formatPrice, formatRelative } from '../utils/format';
import { fullAddress } from '../utils/address';
import { useShipmentList } from '../hooks/useShipmentList';

const PAGE_SIZE = 50;

const TABS = ['active', 'all', 'Delivered', 'Failed', 'ReturnedToStore'] as const;
type ShipmentTab = (typeof TABS)[number];

const TAB_LABEL_KEYS: Record<ShipmentTab, string> = {
  active: 'tabActive',
  all: 'tabAll',
  Delivered: 'status.Delivered',
  Failed: 'status.Failed',
  ReturnedToStore: 'status.ReturnedToStore',
};

// Trong tab "Cần giao", đơn đang giao hiện trước để tài xế xử lý tiếp.
const STATUS_PRIORITY: Record<string, number> = {
  OutForDelivery: 0,
  PickedUp: 1,
  Assigned: 2,
};

export default function ShipmentsPage() {
  const { t } = useTranslation('driver');
  const [tab, setTab] = useState<ShipmentTab>('active');
  const [search, setSearch] = useState('');

  const activeOnly = tab === 'active';
  const status: ShipmentStatus | '' =
    tab === 'active' || tab === 'all' ? '' : (tab as ShipmentStatus);

  const { items, totalCount, loading, error, refresh } = useShipmentList({
    active: activeOnly,
    status,
    pageSize: PAGE_SIZE,
  });

  const keyword = search.trim().toLowerCase();
  const filteredItems = keyword
    ? items.filter((item) =>
        [
          item.code,
          item.recipientName,
          item.recipientPhone,
          fullAddress([item.addressLine, item.wardName, item.provinceName]),
        ].some((value) => value.toLowerCase().includes(keyword))
      )
    : items;

  const visibleItems = [...filteredItems];
  if (activeOnly) {
    visibleItems.sort(
      (a, b) => (STATUS_PRIORITY[a.status] ?? 9) - (STATUS_PRIORITY[b.status] ?? 9)
    );
  }

  const codToCollect = items.reduce(
    (sum, item) => sum + Math.max(item.codExpected - item.codCollected, 0),
    0
  );
  const codPendingCount = items.filter(
    (item) => item.status !== 'Delivered' && item.codExpected > 0
  ).length;

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-text">{t('shipmentsTitle')}</h2>
          <p className="mt-0.5 text-xs text-text-muted">
            {t('shipmentCount', { total: totalCount })}
          </p>
        </div>
        <button
          type="button"
          onClick={refresh}
          disabled={loading}
          aria-label={t('refresh')}
          className="flex size-10 items-center justify-center rounded-full bg-white text-text-muted ring-1 ring-border transition-colors active:bg-surface-muted disabled:opacity-60"
        >
          <FiRefreshCw size={17} className={loading ? 'animate-spin' : ''} aria-hidden />
        </button>
      </div>

      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {TABS.map((value) => (
          <button
            key={value}
            onClick={() => setTab(value)}
            className={`min-h-9 shrink-0 rounded-full px-3.5 text-sm font-medium transition-colors ${
              tab === value
                ? 'bg-primary text-on-primary shadow-sm'
                : 'bg-white text-text-muted ring-1 ring-border'
            }`}
          >
            {t(TAB_LABEL_KEYS[value])}
          </button>
        ))}
      </div>

      <div className="relative">
        <FiSearch
          size={15}
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-muted"
          aria-hidden
        />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t('searchPlaceholder')}
          className="w-full rounded-xl border border-border bg-white py-2.5 pl-9 pr-9 text-sm text-text outline-none focus:border-primary"
        />
        {search && (
          <button
            type="button"
            onClick={() => setSearch('')}
            aria-label={t('clearSearch')}
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1.5 text-text-muted active:bg-surface-muted"
          >
            <FiX size={14} aria-hidden />
          </button>
        )}
      </div>

      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-primary to-teal-800 p-4 text-on-primary shadow-card">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs text-white/80">{t('codToCollect')}</p>
            <p className="mt-1 text-2xl font-bold tracking-tight">{formatPrice(codToCollect)}</p>
            <p className="mt-1 text-[11px] text-white/80">
              {t('codPendingCount', { count: codPendingCount })}
            </p>
          </div>
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white/15">
            <FiDollarSign size={20} aria-hidden />
          </span>
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-32 animate-pulse rounded-2xl bg-white ring-1 ring-border" />
          ))}
        </div>
      ) : error ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl bg-white py-12 text-text-muted ring-1 ring-border">
          <FiAlertCircle size={32} aria-hidden />
          <p className="text-sm">{t('loadFailed')}</p>
          <button
            onClick={refresh}
            className="rounded-full bg-primary-soft px-4 py-2 text-sm font-semibold text-primary ring-1 ring-primary/20"
          >
            {t('retryLoad')}
          </button>
        </div>
      ) : visibleItems.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl bg-white py-12 text-text-muted ring-1 ring-border">
          <FiPackage size={32} aria-hidden />
          <p className="text-sm">{keyword ? t('noMatchingShipments') : t('noShipments')}</p>
        </div>
      ) : (
        <ul className="space-y-3">
          {visibleItems.map((item) => (
            <li key={item.id}>
              <Link
                to={`/shipments/${item.id}`}
                className="relative block overflow-hidden rounded-2xl bg-white p-4 shadow-card ring-1 ring-border transition-colors active:bg-surface-muted"
              >
                <span
                  className={`absolute inset-y-0 left-0 w-1 ${STATUS_ACCENT[item.status]}`}
                  aria-hidden
                />

                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-mono text-sm font-semibold text-text">
                      {item.code}
                    </p>
                    <p className="mt-0.5 text-[11px] text-text-muted">
                      {formatRelative(item.createdAt)}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${STATUS_BADGE[item.status]}`}
                  >
                    {t(`status.${item.status}`)}
                  </span>
                </div>

                <div className="mt-3 flex items-center gap-2">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary">
                    <FiUser size={14} aria-hidden />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-text">
                      {item.recipientName}
                    </p>
                    <p className="text-xs text-text-muted">{item.recipientPhone}</p>
                  </div>
                </div>

                <p className="mt-2 flex items-start gap-1.5 text-xs text-text-muted">
                  <FiMapPin size={12} className="mt-0.5 shrink-0" aria-hidden />
                  <span className="line-clamp-2">
                    {fullAddress([item.addressLine, item.wardName, item.provinceName])}
                  </span>
                </p>

                <div className="mt-3 flex items-center justify-between border-t border-border pt-3">
                  <span className="text-sm font-semibold text-primary">
                    {t('codShort', { amount: formatPrice(item.codExpected) })}
                  </span>
                  <span className="inline-flex items-center gap-0.5 text-xs font-medium text-text-muted">
                    {t('viewDetail')}
                    <FiChevronRight aria-hidden />
                  </span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
