import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { FiCheck, FiMapPin, FiSearch, FiPhone, FiTruck, FiX } from 'react-icons/fi';
import { deliveryService } from '../../services/deliveryService';
import type { CourierDto } from '../../types/delivery';
import type { AdminStore } from '../../types/store';
import { getApiError } from '../../utils/errorHandler';

interface AssignCourierModalProps {
  shipmentIds: string[];
  storeId?: string | null;
  stores?: AdminStore[];
  currentCourierId?: string | null;
  onClose: () => void;
  onAssigned: () => void;
}

// "Trần Văn B" → "TB"; tên 1 từ thì lấy 2 ký tự đầu.
function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[words.length - 1][0]).toUpperCase();
}

export default function AssignCourierModal({
  shipmentIds,
  storeId,
  stores = [],
  currentCourierId,
  onClose,
  onAssigned,
}: AssignCourierModalProps) {
  const { t } = useTranslation('admin');
  const { t: tCommon } = useTranslation('common');
  const dialogRef = useRef<HTMLDivElement>(null);
  const isBulk = shipmentIds.length > 1;

  const [couriers, setCouriers] = useState<CourierDto[]>([]);
  const [selectedId, setSelectedId] = useState(currentCourierId ?? '');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    deliveryService
      .getCouriers(storeId ?? undefined)
      .then((data) => {
        if (cancelled) return;
        // Chỉ tài xế đang hoạt động mới gán được (backend cũng từ chối IsActive = false).
        setCouriers(data.filter((c) => c.isActive));
      })
      .catch((err: unknown) => {
        if (!cancelled) toast.error(getApiError(err, t('shipmentLoadCouriersFailed')));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [storeId, t]);

  // Modal tự quản keyboard: Escape để đóng, focus vào dialog khi mở.
  useEffect(() => {
    dialogRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, submitting]);

  const storeName = (id: string) =>
    stores.find((s) => s.id === id)?.name ?? id.slice(0, 8);

  const filteredCouriers = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    if (!keyword) return couriers;
    return couriers.filter((c) =>
      [c.name, c.phone, c.vehicle ?? ''].some((field) =>
        field.toLowerCase().includes(keyword)
      )
    );
  }, [couriers, search]);

  const selected = couriers.find((c) => c.id === selectedId) ?? null;

  const handleAssign = async () => {
    if (!selectedId || submitting || shipmentIds.length === 0) return;

    setSubmitting(true);
    try {
      if (isBulk) {
        const result = await deliveryService.assignBulkShipments(shipmentIds, selectedId);
        toast.success(t('shipmentBulkAssignSuccess', { count: result.succeeded }));
        if (result.failed > 0) {
          toast(
            t('shipmentBulkAssignPartial', {
              failed: result.failed,
              error: result.errors[0]?.message ?? '',
            }),
            { icon: '⚠️' },
          );
        }
      } else {
        await deliveryService.assignShipment(shipmentIds[0], selectedId);
        toast.success(t('shipmentAssignSuccess'));
      }
      onAssigned();
    } catch (err) {
      toast.error(getApiError(err, t('shipmentAssignFailed')));
    } finally {
      setSubmitting(false);
    }
  };

  const canSubmit = !loading && !submitting && selectedId !== '';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="assign-courier-title"
        tabIndex={-1}
        className="flex max-h-[90vh] w-full max-w-lg flex-col rounded-xl bg-white p-5 shadow-xl focus:outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 id="assign-courier-title" className="text-lg font-semibold text-gray-800">
              {isBulk
                ? t('shipmentBulkAssignTitle', { count: shipmentIds.length })
                : t('shipmentAssignTitle')}
            </h2>
            <p className="mt-0.5 text-xs text-gray-500">
              {isBulk
                ? t('shipmentBulkAssignHint', { count: shipmentIds.length })
                : t('shipmentAssignHint')}
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600"
            aria-label={tCommon('close')}
          >
            <FiX size={20} />
          </button>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-12">
            <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-blue-600" />
          </div>
        ) : couriers.length === 0 ? (
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-6 text-center text-sm text-amber-700">
            {t('shipmentNoCouriers')}
          </p>
        ) : (
          <>
            <div className="relative mb-3">
              <FiSearch
                size={15}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
              />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('shipmentCourierSearchPlaceholder')}
                className="w-full rounded-lg border py-2 pl-9 pr-9 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              {search && (
                <button
                  onClick={() => setSearch('')}
                  aria-label={t('shipmentCourierClearSearch')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-gray-400 hover:text-gray-600"
                >
                  <FiX size={14} />
                </button>
              )}
            </div>

            {filteredCouriers.length === 0 ? (
              <p className="rounded-lg border border-dashed py-10 text-center text-sm text-gray-400">
                {t('shipmentCourierNoMatch')}
              </p>
            ) : (
              <ul className="-mr-1 max-h-80 space-y-2 overflow-y-auto pr-1">
                {filteredCouriers.map((courier) => {
                  const isSelected = courier.id === selectedId;
                  const visibleStores = courier.storeIds.slice(0, 2);
                  const moreStores = courier.storeIds.length - visibleStores.length;

                  return (
                    <li key={courier.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedId(courier.id)}
                        aria-pressed={isSelected}
                        className={`flex w-full items-start gap-3 rounded-xl border p-3 text-left transition-colors ${
                          isSelected
                            ? 'border-blue-500 bg-blue-50 ring-1 ring-blue-500'
                            : 'border-gray-200 bg-white hover:border-blue-300 hover:bg-gray-50'
                        }`}
                      >
                        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-blue-100 text-sm font-semibold text-blue-700">
                          {initials(courier.name)}
                        </span>

                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-gray-800">
                            {courier.name}
                          </span>

                          <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-500">
                            <span className="inline-flex items-center gap-1">
                              <FiPhone size={11} aria-hidden />
                              {courier.phone}
                            </span>
                            {courier.vehicle && (
                              <span className="inline-flex items-center gap-1">
                                <FiTruck size={11} aria-hidden />
                                {courier.vehicle}
                              </span>
                            )}
                          </span>

                          <span className="mt-1.5 flex flex-wrap gap-1">
                            {courier.storeIds.length === 0 ? (
                              <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-500">
                                {t('shipmentCourierNoStores')}
                              </span>
                            ) : (
                              visibleStores.map((id) => (
                                <span
                                  key={id}
                                  className="inline-flex items-center gap-1 rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-600"
                                >
                                  <FiMapPin size={10} aria-hidden />
                                  {storeName(id)}
                                </span>
                              ))
                            )}
                            {moreStores > 0 && (
                              <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-500">
                                {t('shipmentCourierMoreStores', { count: moreStores })}
                              </span>
                            )}
                          </span>
                        </span>

                        <span
                          className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border ${
                            isSelected
                              ? 'border-blue-600 bg-blue-600 text-white'
                              : 'border-gray-300 text-transparent'
                          }`}
                        >
                          <FiCheck size={12} aria-hidden />
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        )}

        {selected && (
          <p className="mt-3 rounded-lg bg-blue-50 px-3 py-2 text-xs text-blue-700">
            {t('shipmentCourierSelected')}:{' '}
            <span className="font-semibold">{selected.name}</span> · {selected.phone}
          </p>
        )}

        <div className="mt-4 flex justify-end gap-3">
          <button
            onClick={onClose}
            className="rounded-lg bg-gray-100 px-4 py-2 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-200"
          >
            {tCommon('cancel')}
          </button>
          <button
            onClick={handleAssign}
            disabled={!canSubmit}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? t('shipmentAssigning') : t('shipmentAssignConfirm')}
          </button>
        </div>
      </div>
    </div>
  );
}
