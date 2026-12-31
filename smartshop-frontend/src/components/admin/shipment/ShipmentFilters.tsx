import { useTranslation } from 'react-i18next';
import AdminSelect from '../ui/AdminSelect';
import type { AdminStore } from '../../../types/store';
import type { ShipmentStatus } from '../../../types/delivery';
import { SHIPMENT_STATUSES } from '../../../types/delivery';

interface ShipmentFiltersProps {
  stores: AdminStore[];
  status: ShipmentStatus | '';
  storeId: string;
  date: string;
  unassignedOnly: boolean;
  staleOnly: boolean;
  onStatusChange: (value: ShipmentStatus | '') => void;
  onStoreChange: (value: string) => void;
  onDateChange: (value: string) => void;
  onUnassignedChange: (value: boolean) => void;
  onStaleChange: (value: boolean) => void;
  onReset: () => void;
}

export default function ShipmentFilters({
  stores,
  status,
  storeId,
  date,
  unassignedOnly,
  staleOnly,
  onStatusChange,
  onStoreChange,
  onDateChange,
  onUnassignedChange,
  onStaleChange,
  onReset,
}: ShipmentFiltersProps) {
  const { t } = useTranslation('admin');

  return (
    <div className="mb-4 flex flex-wrap items-end gap-3 rounded-2xl border border-gray-200 bg-white p-3 shadow-sm">
      <div className="min-w-44">
        <label className="mb-1 block text-xs font-semibold text-gray-500">
          {t('shipmentFilterStore')}
        </label>
        <AdminSelect
          options={stores.map((store) => ({ value: store.id, label: store.name }))}
          value={storeId || null}
          onChange={(value) => onStoreChange(value ?? '')}
          placeholder={t('shipmentAllStores')}
          searchable
          clearable
        />
      </div>

      <div className="min-w-40">
        <label className="mb-1 block text-xs font-semibold text-gray-500">
          {t('shipmentFilterStatus')}
        </label>
        <AdminSelect
          options={SHIPMENT_STATUSES.map((item) => ({
            value: item,
            label: t(`shipmentStatus${item}`),
          }))}
          value={status || null}
          onChange={(value) => onStatusChange((value ?? '') as ShipmentStatus | '')}
          placeholder={t('shipmentAllStatuses')}
          searchable
          clearable
        />
      </div>

      <label className="flex flex-col gap-1 text-xs font-semibold text-gray-500">
        {t('shipmentFilterDate')}
        <input
          type="date"
          value={date}
          onChange={(e) => onDateChange(e.target.value)}
          className="h-10 rounded-xl border border-gray-300 bg-white px-3 text-sm text-gray-700 outline-none focus:border-rose-400 focus:ring-2 focus:ring-rose-400/30"
        />
      </label>

      <label className="flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-gray-200 bg-white px-3 text-sm font-medium text-gray-700 transition-colors hover:border-rose-200">
        <input
          type="checkbox"
          checked={unassignedOnly}
          onChange={(e) => onUnassignedChange(e.target.checked)}
          className="accent-rose-600"
        />
        {t('shipmentFilterUnassigned')}
      </label>

      <label className="flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-gray-200 bg-white px-3 text-sm font-medium text-gray-700 transition-colors hover:border-rose-200">
        <input
          type="checkbox"
          checked={staleOnly}
          onChange={(e) => onStaleChange(e.target.checked)}
          className="accent-red-600"
        />
        {t('shipmentFilterStale')}
      </label>

      <button
        type="button"
        onClick={onReset}
        className="h-10 rounded-xl border border-gray-200 bg-white px-4 text-sm font-medium text-gray-600 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
      >
        {t('shipmentClearFilters')}
      </button>
    </div>
  );
}
