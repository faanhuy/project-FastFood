import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import { FiEdit2, FiMapPin, FiPlus } from 'react-icons/fi';
import { deliveryService } from '../../services/deliveryService';
import type { CourierDto } from '../../types/delivery';
import type { AdminStore } from '../../types/store';
import { getApiError } from '../../utils/errorHandler';
import CreateCourierModal from './CreateCourierModal';

interface CourierManagementPanelProps {
  // Danh sách chi nhánh do trang cha tải 1 lần, dùng chung với filter và modal gán tài xế.
  stores: AdminStore[];
}

/**
 * Tab quản lý tài xế: danh sách hồ sơ courier (Delivery), gắn chi nhánh và tạo hồ sơ mới.
 * Một tài xế có thể phục vụ nhiều chi nhánh; chi nhánh quyết định tài xế có xuất hiện
 * trong modal "Gán tài xế" của vận đơn không.
 */
export default function CourierManagementPanel({ stores }: CourierManagementPanelProps) {
  const { t } = useTranslation('admin');

  const [couriers, setCouriers] = useState<CourierDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      try {
        const courierList = await deliveryService.getCouriers();
        if (!cancelled) setCouriers(courierList);
      } catch (err) {
        if (!cancelled) toast.error(getApiError(err, t('courierStoresLoadFailed')));
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [t]);

  const storeName = (id: string) => stores.find((s) => s.id === id)?.name ?? id.slice(0, 8);

  const startEdit = (courier: CourierDto) => {
    setEditingId(courier.id);
    setSelected([...courier.storeIds]);
  };

  const toggleStore = (storeId: string) => {
    setSelected((prev) =>
      prev.includes(storeId) ? prev.filter((id) => id !== storeId) : [...prev, storeId]
    );
  };

  const save = async () => {
    if (!editingId || saving) return;
    if (selected.length === 0) {
      toast.error(t('courierStoresRequired'));
      return;
    }

    setSaving(true);
    try {
      const updated = await deliveryService.updateCourierStores(editingId, selected);
      setCouriers((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      setEditingId(null);
      toast.success(t('courierStoresSaved'));
    } catch (err) {
      toast.error(getApiError(err, t('courierStoresSaveFailed')));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-gray-800">{t('courierStoresTitle')}</h2>
          <p className="mt-0.5 text-xs text-gray-500">{t('courierStoresHint')}</p>
        </div>
        <button
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700"
        >
          <FiPlus size={15} />
          {t('courierCreate')}
        </button>
      </div>

      <div className="space-y-3">
        {loading ? (
          Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-20 animate-pulse rounded-lg bg-gray-100" />
          ))
        ) : couriers.length === 0 ? (
          <div className="rounded-xl border bg-white py-16 text-center text-sm text-gray-400">
            {t('courierStoresEmpty')}
          </div>
        ) : (
          couriers.map((courier) => (
            <div key={courier.id} className="rounded-xl border bg-white p-4 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-gray-800">{courier.name}</p>
                  <p className="text-xs text-gray-400">{courier.phone}</p>
                  {!courier.isActive && (
                    <span className="mt-1 inline-block rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-500">
                      {t('courierInactive')}
                    </span>
                  )}
                </div>
                {editingId !== courier.id && (
                  <button
                    onClick={() => startEdit(courier)}
                    className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2.5 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-100"
                  >
                    <FiEdit2 size={13} />
                    {t('courierEditStores')}
                  </button>
                )}
              </div>

              {editingId === courier.id ? (
                <div className="mt-3">
                  <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                    {stores.map((store) => (
                      <label
                        key={store.id}
                        className="flex cursor-pointer items-center gap-2 rounded-md border px-2.5 py-2 text-xs text-gray-700 hover:bg-gray-50"
                      >
                        <input
                          type="checkbox"
                          checked={selected.includes(store.id)}
                          onChange={() => toggleStore(store.id)}
                          className="accent-blue-600"
                        />
                        {store.name}
                      </label>
                    ))}
                  </div>
                  <div className="mt-3 flex justify-end gap-2">
                    <button
                      onClick={() => setEditingId(null)}
                      className="rounded-lg border px-3 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-50"
                    >
                      {t('courierCancelEdit')}
                    </button>
                    <button
                      onClick={save}
                      disabled={saving}
                      className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                    >
                      {t('courierSaveStores')}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {courier.storeIds.length === 0 ? (
                    <span className="text-xs text-gray-400">{t('courierNoStores')}</span>
                  ) : (
                    courier.storeIds.map((id) => (
                      <span
                        key={id}
                        className="inline-flex items-center gap-1 rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-600"
                      >
                        <FiMapPin size={10} />
                        {storeName(id)}
                      </span>
                    ))
                  )}
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {createOpen && (
        <CreateCourierModal
          stores={stores}
          existingUserIds={couriers.map((c) => c.userId)}
          onClose={() => setCreateOpen(false)}
          onCreated={(created) => {
            setCouriers((prev) => [...prev, created]);
            setCreateOpen(false);
          }}
        />
      )}
    </div>
  );
}
