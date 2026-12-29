import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  FiMapPin,
  FiPhone,
  FiSearch,
  FiClock,
  FiNavigation,
  FiShoppingBag,
  FiX,
} from 'react-icons/fi';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import { Button } from '../components/ui';
import { useStoreSelectionStore } from '../store/useStoreSelectionStore';
import { usePageMeta } from '../hooks/usePageMeta';
import {
  getStoreSchedule,
  isStoreOpenNow,
  formatStoreHours,
  getStoreAddress,
  getStoreArea,
} from '../utils/storeHours';
import heroBg from '../assets/hero.png';

type StatusFilter = 'all' | 'open' | '24h';

export default function StoresPage() {
  const { t } = useTranslation('common');
  const navigate = useNavigate();
  const { stores, fetchStores, selectedStore, setSelectedStore } = useStoreSelectionStore();

  usePageMeta({
    title: t('storesBannerTitle', { defaultValue: 'Hệ thống chi nhánh SmartShop' }),
    description: t('storesBannerSub', { defaultValue: 'Tìm chi nhánh gần bạn nhất để đặt món nóng hổi.' }),
  });

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [areaFilter, setAreaFilter] = useState('');

  useEffect(() => {
    if (stores.length === 0) fetchStores().catch(() => {});
  }, [stores.length, fetchStores]);

  const activeStores = useMemo(
    () => stores.filter((s) => s.isActive !== false),
    [stores]
  );

  const areas = useMemo(
    () => Array.from(new Set(activeStores.map(getStoreArea).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'vi')),
    [activeStores]
  );

  const filteredStores = useMemo(() => {
    const q = query.trim().toLowerCase();
    return activeStores.filter((store) => {
      const schedule = getStoreSchedule(store);
      const isOpen = isStoreOpenNow(schedule);
      if (statusFilter === 'open' && !isOpen) return false;
      if (statusFilter === '24h' && !schedule.is24h) return false;
      if (areaFilter && getStoreArea(store) !== areaFilter) return false;
      if (!q) return true;
      const haystack = `${store.name} ${getStoreAddress(store)} ${store.wardName ?? ''} ${store.provinceName ?? ''}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [activeStores, query, statusFilter, areaFilter]);

  const hasFilters = Boolean(query.trim() || statusFilter !== 'all' || areaFilter);

  const clearFilters = () => {
    setQuery('');
    setStatusFilter('all');
    setAreaFilter('');
  };

  const orderAtStore = (storeId: string) => {
    const store = activeStores.find((s) => s.id === storeId);
    if (store) setSelectedStore(store);
    navigate('/products');
  };

  return (
    <div className="min-h-screen bg-surface-muted">
      <Navbar />

      <main className="mx-auto max-w-7xl px-4 py-6">
        {/* Banner */}
        <div className="relative mb-5 overflow-hidden rounded-2xl border border-rose-100 shadow-sm">
          <img src={heroBg} alt="" className="absolute inset-0 h-full w-full object-cover" loading="lazy" decoding="async" />
          <div className="absolute inset-0 bg-gradient-to-r from-rose-950/80 via-rose-800/65 to-rose-600/40" aria-hidden="true" />
          <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-amber-300/20 blur-3xl" aria-hidden="true" />
          <div className="relative px-4 py-6 text-white sm:px-6 sm:py-8">
            <p className="inline-flex items-center rounded-full bg-white/15 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.22em] text-rose-50 ring-1 ring-white/20 backdrop-blur-sm">
              {t('storesBannerTag', { defaultValue: 'Chi nhánh' })}
            </p>
            <h1 className="mt-3 max-w-2xl text-2xl font-extrabold leading-tight sm:text-3xl">
              {t('storesBannerTitle', { defaultValue: 'Hệ thống chi nhánh SmartShop' })}
            </h1>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-rose-50/95 sm:text-base">
              {t('storesBannerSub', { defaultValue: 'Tìm chi nhánh gần bạn nhất để đặt món nóng hổi, giao nhanh tận nơi.' })}
            </p>
          </div>
        </div>

        {/* Filters */}
        <div className="mb-5 rounded-2xl border border-border bg-surface p-3 shadow-sm sm:p-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <label className="relative block w-full lg:max-w-sm">
              <FiSearch className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-subtle" size={16} aria-hidden="true" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t('storeSearchPlaceholder', { defaultValue: 'Tìm theo tên chi nhánh, địa chỉ, quận/huyện...' })}
                className="min-h-11 w-full rounded-xl border border-border bg-surface-muted/60 pl-9 pr-9 text-sm text-text placeholder:text-text-subtle focus:border-primary/40 focus:outline-none focus:ring-2 focus:ring-ring"
                aria-label={t('storeSearchPlaceholder', { defaultValue: 'Tìm theo tên chi nhánh, địa chỉ, quận/huyện...' })}
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="absolute right-2 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-text-subtle hover:bg-surface-muted hover:text-primary"
                  aria-label={t('clear', { defaultValue: 'Xóa' })}
                >
                  <FiX size={14} aria-hidden="true" />
                </button>
              )}
            </label>

            <div className="flex flex-wrap items-center gap-2">
              {([
                { key: 'all', label: t('storeStatusAll', { defaultValue: 'Tất cả' }) },
                { key: 'open', label: t('storeStatusOpen', { defaultValue: 'Đang mở cửa' }) },
                { key: '24h', label: t('storeStatus24h', { defaultValue: 'Mở 24/7' }) },
              ] as const).map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setStatusFilter(item.key)}
                  className={`min-h-10 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm ${
                    statusFilter === item.key
                      ? 'border-rose-600 bg-rose-600 text-white shadow-sm'
                      : 'border-border bg-surface text-text-muted hover:border-primary/40 hover:text-primary'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <label className="flex items-center gap-2 text-sm text-text-muted lg:ml-auto">
              <span className="hidden sm:inline">{t('storeAreaFilter', { defaultValue: 'Khu vực' })}</span>
              <select
                value={areaFilter}
                onChange={(e) => setAreaFilter(e.target.value)}
                className="min-h-11 w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-text focus:outline-none focus:ring-2 focus:ring-ring sm:w-auto"
                aria-label={t('storeAreaFilter', { defaultValue: 'Khu vực' })}
              >
                <option value="">{t('storeAreaAll', { defaultValue: 'Tất cả khu vực' })}</option>
                {areas.map((area) => (
                  <option key={area} value={area}>{area}</option>
                ))}
              </select>
            </label>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm text-text-muted">
            <span>{t('storeResultCount', { count: filteredStores.length, defaultValue: `${filteredStores.length} chi nhánh` })}</span>
            {hasFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex min-h-9 items-center rounded-xl border border-rose-200 bg-primary-soft px-3 py-1.5 text-sm font-medium text-primary hover:bg-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {t('storeClearFilters', { defaultValue: 'Xóa bộ lọc' })}
              </button>
            )}
          </div>
        </div>

        {/* Results */}
        {filteredStores.length > 0 ? (
          <div className="grid gap-4 md:grid-cols-2">
            {filteredStores.map((store) => {
              const schedule = getStoreSchedule(store);
              const open = isStoreOpenNow(schedule);
              const address = getStoreAddress(store);
              const mapQuery = encodeURIComponent(`${store.name} ${address}`);
              const isSelected = selectedStore?.id === store.id;
              return (
                <div
                  key={store.id}
                  className={`flex flex-col gap-3 rounded-2xl border bg-surface p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md ${
                    isSelected ? 'border-rose-300 ring-1 ring-rose-200' : 'border-border'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-primary">
                        <FiMapPin size={18} aria-hidden="true" />
                      </span>
                      <div>
                        <h2 className="text-base font-bold text-text">{store.name}</h2>
                        {isSelected && (
                          <p className="text-[11px] font-semibold text-primary">
                            {t('storeSelected', { defaultValue: 'Chi nhánh đang chọn' })}
                          </p>
                        )}
                      </div>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                        open
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          : 'border-slate-200 bg-slate-100 text-slate-500'
                      }`}
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${open ? 'bg-emerald-500' : 'bg-slate-400'}`} aria-hidden="true" />
                      {open
                        ? t('openNow', { defaultValue: 'Đang mở cửa' })
                        : t('storeClosed', { defaultValue: 'Tạm đóng' })}
                    </span>
                  </div>

                  <p className="text-sm leading-relaxed text-text-muted">{address}</p>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-text-muted">
                    <span className="inline-flex items-center gap-1.5">
                      <FiClock size={14} aria-hidden="true" className="text-primary" />
                      {formatStoreHours(schedule)}
                    </span>
                    {store.phone && (
                      <a
                        href={`tel:${store.phone}`}
                        className="inline-flex items-center gap-1.5 font-semibold text-primary hover:text-primary-hover"
                      >
                        <FiPhone size={14} aria-hidden="true" />
                        {store.phone}
                      </a>
                    )}
                  </div>

                  <div className="mt-1 flex flex-wrap gap-2">
                    <a
                      href={`https://www.google.com/maps/search/?api=1&query=${mapQuery}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-border bg-surface px-3 py-2 text-xs font-semibold text-text-muted transition hover:border-primary/40 hover:text-primary"
                    >
                      <FiNavigation size={14} aria-hidden="true" />
                      {t('storeDirections', { defaultValue: 'Chỉ đường' })}
                    </a>
                    <Button
                      variant="secondary"
                      size="sm"
                      className="min-h-10 rounded-xl px-3 text-xs"
                      leftIcon={<FiShoppingBag size={14} aria-hidden="true" />}
                      onClick={() => orderAtStore(store.id)}
                    >
                      {t('storeOrderHere', { defaultValue: 'Đặt món tại chi nhánh này' })}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-border bg-surface py-14 text-center">
            <span className="text-4xl" aria-hidden="true">🏬</span>
            <p className="text-sm text-text-muted">
              {activeStores.length === 0
                ? t('noBranchesInfo', { defaultValue: 'Thông tin chi nhánh đang được cập nhật.' })
                : t('storeNoResults', { defaultValue: 'Không tìm thấy chi nhánh phù hợp.' })}
            </p>
            {hasFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="rounded-full bg-rose-50 px-4 py-2 text-sm font-semibold text-rose-600 ring-1 ring-rose-100"
              >
                {t('storeClearFilters', { defaultValue: 'Xóa bộ lọc' })}
              </button>
            )}
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}
