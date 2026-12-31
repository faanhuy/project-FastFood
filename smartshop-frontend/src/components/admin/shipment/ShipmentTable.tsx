import { useTranslation } from 'react-i18next';
import { FiTruck } from 'react-icons/fi';
import type { ShipmentListItem, ShipmentStatus } from '../../../types/delivery';
import { formatDateTime, formatPrice } from '../../../utils/formatters';

const STATUS_BADGE: Record<ShipmentStatus, string> = {
  Pending: 'bg-yellow-100 text-yellow-700',
  Assigned: 'bg-blue-100 text-blue-700',
  PickedUp: 'bg-indigo-100 text-indigo-700',
  OutForDelivery: 'bg-purple-100 text-purple-700',
  Delivered: 'bg-green-100 text-green-700',
  Failed: 'bg-red-100 text-red-700',
  ReturnedToStore: 'bg-orange-100 text-orange-700',
  Cancelled: 'bg-gray-100 text-gray-600',
};

// Tuổi đơn dạng ngắn: < 1h → "Xm", < 1 ngày → "Xh Ym", còn lại → "Xd".
function formatAge(createdAt: string): string {
  const created = new Date(createdAt).getTime();
  if (Number.isNaN(created)) return '—';

  const minutes = Math.max(0, Math.floor((Date.now() - created) / 60_000));
  if (minutes < 60) return `${minutes}m`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ${minutes % 60}m`;

  return `${Math.floor(hours / 24)}d`;
}

function shortAddress(shipment: ShipmentListItem): string {
  return [shipment.addressLine, shipment.wardName, shipment.provinceName]
    .filter(Boolean)
    .join(', ');
}

interface ShipmentTableProps {
  shipments: ShipmentListItem[];
  onAssign: (shipment: ShipmentListItem) => void;
  selectedIds: Set<string>;
  onToggle: (id: string) => void;
  onToggleAll: () => void;
}

export default function ShipmentTable({
  shipments,
  onAssign,
  selectedIds,
  onToggle,
  onToggleAll,
}: ShipmentTableProps) {
  const { t } = useTranslation('admin');
  const allSelected =
    shipments.length > 0 && shipments.every((shipment) => selectedIds.has(shipment.id));

  return (
    <div className="overflow-x-auto rounded-xl border bg-white shadow-sm">
      {shipments.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-16 text-gray-400">
          <FiTruck size={28} />
          <p className="text-sm">{t('shipmentsEmpty')}</p>
        </div>
      ) : (
        <table className="w-full text-sm">
          <thead className="border-b bg-gray-50 text-xs uppercase text-gray-500">
            <tr>
              <th className="w-10 px-4 py-3 text-left">
                <input
                  type="checkbox"
                  checked={allSelected}
                  onChange={onToggleAll}
                  aria-label={t('shipmentSelectAll')}
                  className="accent-blue-600"
                />
              </th>
              <th className="w-24 px-3 py-3 text-left">
                <span className="sr-only">{t('shipmentActions')}</span>
              </th>
              <th className="px-4 py-3 text-left">{t('shipmentCode')}</th>
              <th className="px-4 py-3 text-left">{t('shipmentOrder')}</th>
              <th className="px-4 py-3 text-left">{t('shipmentRecipient')}</th>
              <th className="hidden px-4 py-3 text-left sm:table-cell">
                {t('shipmentAddress')}
              </th>
              <th className="px-4 py-3 text-right">{t('shipmentCod')}</th>
              <th className="hidden px-4 py-3 text-left md:table-cell">
                {t('shipmentCourier')}
              </th>
              <th className="px-4 py-3 text-left">{t('shipmentStatus')}</th>
              <th className="hidden px-4 py-3 text-left lg:table-cell">
                {t('shipmentAge')}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {shipments.map((shipment) => (
              <tr
                key={shipment.id}
                className={`transition-colors ${
                  shipment.isOverdue ? 'bg-red-50/60 hover:bg-red-50' : 'hover:bg-gray-50'
                }`}
              >
                <td className="px-4 py-3">
                  <input
                    type="checkbox"
                    checked={selectedIds.has(shipment.id)}
                    onChange={() => onToggle(shipment.id)}
                    aria-label={t('shipmentSelectRow')}
                    className="accent-blue-600"
                  />
                </td>
                <td className="px-3 py-3">
                  {shipment.status === 'Pending' ? (
                    <button
                      onClick={() => onAssign(shipment)}
                      className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2.5 py-1.5 text-xs font-medium text-blue-700 transition-colors hover:bg-blue-100"
                    >
                      <FiTruck size={13} />
                      {t('shipmentAssign')}
                    </button>
                  ) : (
                    <span className="text-gray-300">—</span>
                  )}
                </td>
                <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-gray-700">
                  {shipment.code}
                </td>
                <td className="px-4 py-3 font-mono text-xs text-gray-500">
                  {shipment.orderId.slice(0, 8)}…
                </td>
                <td className="px-4 py-3 text-xs text-gray-700">
                  <span className="block font-medium">{shipment.recipientName}</span>
                  <span className="text-gray-400">{shipment.recipientPhone}</span>
                </td>
                <td className="hidden max-w-xs truncate px-4 py-3 text-xs text-gray-500 sm:table-cell">
                  {shortAddress(shipment)}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-right">
                  <span className="font-semibold text-rose-600">
                    {formatPrice(shipment.codExpected)}
                  </span>
                  {shipment.codCollected > 0 && (
                    <span className="block text-[10px] font-medium text-green-600">
                      {t('shipmentCodCollected')} {formatPrice(shipment.codCollected)}
                    </span>
                  )}
                </td>
                <td className="hidden px-4 py-3 text-xs md:table-cell">
                  {shipment.courierName ? (
                    <span className="text-gray-700">{shipment.courierName}</span>
                  ) : (
                    <span className="text-gray-400">{t('shipmentUnassigned')}</span>
                  )}
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
                      STATUS_BADGE[shipment.status] ?? 'bg-gray-100 text-gray-600'
                    }`}
                  >
                    {t(`shipmentStatus${shipment.status}`)}
                  </span>
                </td>
                <td
                  className="hidden whitespace-nowrap px-4 py-3 text-xs text-gray-500 lg:table-cell"
                  title={`${formatDateTime(shipment.createdAt)} · ${shipment.waitingMinutes}m`}
                >
                  <span className="inline-flex flex-wrap items-center gap-1">
                    {formatAge(shipment.createdAt)}
                    {shipment.isOverdue ? (
                      <span className="rounded-full bg-red-100 px-1.5 py-0.5 text-[10px] font-semibold text-red-700">
                        {t('shipmentBadgeOverdue')}
                      </span>
                    ) : (
                      shipment.isNearDeadline && (
                        <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700">
                          {t('shipmentBadgeNearDeadline')}
                        </span>
                      )
                    )}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
