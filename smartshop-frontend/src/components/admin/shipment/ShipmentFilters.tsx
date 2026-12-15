import { useTranslation } from 'react-i18next';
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
    <div className="mb-4 flex flex-wrap items-end gap-3">
      <label className="flex flex-col gap-1 text-xs font-medium text-gray-500">
        {t('shipmentFilterStore')}
        <select
          value={storeId}
          onChange={(e) => onStoreChange(e.target.value)}
          className="min-w-44 rounded-lg border px-3 py-2 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          <option value="">{t('shipmentAllStores')}</option>
          {stores.map((store) => (
            <option key={store.id} value={store.id}>
              {store.name}
            </option>
          ))}
        </select>
      </label>

      <label className="flex flex-col gap-1 text-xs font-medium text-gray-500">
        {t('shipmentFilterStatus')}
        <select
          value={status}
          onChange={(e) => onStatusChange(e.target.value as ShipmentStatus | '')}
          className="min-w-40 rounded-lg border px-3 py-2 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          <option value="">{t('shipmentAllStatuses')}</option>
          {SHIPMENT_STATUSES.map((item) => (
            <option key={item} value={item}>
              {t(`shipmentStatus${item}`)}
            </option>
          ))}
        </select>
      </label>

      <label className="flex flex-col gap-1 text-xs font-medium text-gray-500">
        {t('shipmentFilterDate')}
        <input
          type="date"
          value={date}
          onChange={(e) => onDateChange(e.target.value)}
          className="rounded-lg border px-3 py-2 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
      </label>

      <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm font-medium text-gray-700 transition-colors hover:border-gray-400">
        <input
          type="checkbox"
          checked={unassignedOnly}
          onChange={(e) => onUnassignedChange(e.target.checked)}
          className="accent-blue-600"
        />
        {t('shipmentFilterUnassigned')}
      </label>

      <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm font-medium text-gray-700 transition-colors hover:border-gray-400">
        <input
          type="checkbox"
          checked={staleOnly}
          onChange={(e) => onStaleChange(e.target.checked)}
          className="accent-red-600"
        />
        {t('shipmentFilterStale')}
      </label>

      <button
        onClick={onReset}
        className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm font-medium text-gray-600 transition-colors hover:border-gray-400"
      >
        {t('shipmentClearFilters')}
      </button>

    </div>
  );
}
