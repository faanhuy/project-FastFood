import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import { FiX } from 'react-icons/fi';
import { adminUserService, type UserDto } from '../../services/adminUserService';
import { deliveryService } from '../../services/deliveryService';
import type { CourierDto } from '../../types/delivery';
import type { AdminStore } from '../../types/store';
import { getApiError } from '../../utils/errorHandler';

interface Props {
  stores: AdminStore[];
  existingUserIds: string[];
  onClose: () => void;
  onCreated: (courier: CourierDto) => void;
}

const USER_PAGE_SIZE = 100;

/**
 * Tạo hồ sơ tài xế (Delivery) cho một user đã có role Courier ở Core.
 * Role Courier chỉ cấp JWT; hồ sơ courier mới là thứ xuất hiện trong danh sách gắn chi nhánh.
 */
export default function CreateCourierModal({ stores, existingUserIds, onClose, onCreated }: Props) {
  const { t } = useTranslation('admin');

  const [users, setUsers] = useState<UserDto[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [userId, setUserId] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [vehicle, setVehicle] = useState('');
  const [storeIds, setStoreIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      try {
        const first = await adminUserService.getUsers(1, USER_PAGE_SIZE, 'Courier');
        let items = first.items;
        // Hiếm khi quá 100 tài xế, nhưng tải đủ trang để không bỏ sót user.
        for (let page = 2; page <= first.totalPages; page += 1) {
          const next = await adminUserService.getUsers(page, USER_PAGE_SIZE, 'Courier');
          items = items.concat(next.items);
        }
        if (!cancelled) setUsers(items);
      } catch (err) {
        if (!cancelled) toast.error(getApiError(err, t('courierCreateLoadUsersFailed')));
      } finally {
        if (!cancelled) setLoadingUsers(false);
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [t]);

  // Chỉ hiện user role Courier chưa có hồ sơ tài xế (mỗi user 1 hồ sơ).
  const availableUsers = useMemo(
    () => users.filter((u) => !existingUserIds.includes(u.id)),
    [users, existingUserIds]
  );

  const selectUser = (id: string) => {
    setUserId(id);
    const user = users.find((u) => u.id === id);
    if (user) setName(`${user.firstName} ${user.lastName}`.trim());
  };

  const toggleStore = (storeId: string) => {
    setStoreIds((prev) =>
      prev.includes(storeId) ? prev.filter((id) => id !== storeId) : [...prev, storeId]
    );
  };

  const canSubmit =
    !saving && userId !== '' && name.trim() !== '' && phone.trim() !== '' && storeIds.length > 0;

  const submit = async () => {
    if (!canSubmit) {
      toast.error(t('courierCreateRequired'));
      return;
    }

    setSaving(true);
    try {
      const created = await deliveryService.createCourier({
        userId,
        storeIds,
        name: name.trim(),
        phone: phone.trim(),
        vehicle: vehicle.trim() || null,
      });
      toast.success(t('courierCreateSuccess'));
      onCreated(created);
    } catch (err) {
      toast.error(getApiError(err, t('courierCreateFailed')));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-xl bg-white shadow-xl">
        <div className="flex items-start justify-between border-b px-5 py-4">
          <div>
            <h3 className="text-base font-semibold text-gray-800">{t('courierCreateTitle')}</h3>
            <p className="mt-0.5 text-xs text-gray-500">{t('courierCreateHint')}</p>
          </div>
          <button
            onClick={onClose}
            aria-label={t('courierClose')}
            className="rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
          >
            <FiX size={18} />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          <label className="flex flex-col gap-1 text-xs font-medium text-gray-500">
            {t('courierCreateUser')}
            <select
              value={userId}
              onChange={(e) => selectUser(e.target.value)}
              disabled={loadingUsers}
              className="rounded-lg border px-3 py-2 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-50"
            >
              <option value="">{t('courierCreateUserPlaceholder')}</option>
              {availableUsers.map((user) => (
                <option key={user.id} value={user.id}>
                  {user.email} ({user.firstName} {user.lastName})
                </option>
              ))}
            </select>
            {!loadingUsers && availableUsers.length === 0 && (
              <span className="font-normal text-amber-600">{t('courierCreateNoUsers')}</span>
            )}
          </label>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-xs font-medium text-gray-500">
              {t('courierCreateName')}
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={200}
                className="rounded-lg border px-3 py-2 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-gray-500">
              {t('courierCreatePhone')}
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                maxLength={20}
                className="rounded-lg border px-3 py-2 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </label>
          </div>

          <label className="flex flex-col gap-1 text-xs font-medium text-gray-500">
            {t('courierCreateVehicle')}
            <input
              value={vehicle}
              onChange={(e) => setVehicle(e.target.value)}
              maxLength={100}
              placeholder={t('courierCreateVehiclePlaceholder')}
              className="rounded-lg border px-3 py-2 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </label>

          <div>
            <p className="mb-1.5 text-xs font-medium text-gray-500">{t('courierCreateStores')}</p>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {stores.map((store) => (
                <label
                  key={store.id}
                  className="flex cursor-pointer items-center gap-2 rounded-md border px-2.5 py-2 text-xs text-gray-700 hover:bg-gray-50"
                >
                  <input
                    type="checkbox"
                    checked={storeIds.includes(store.id)}
                    onChange={() => toggleStore(store.id)}
                    className="accent-blue-600"
                  />
                  {store.name}
                </label>
              ))}
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t px-5 py-3">
          <button
            onClick={onClose}
            className="rounded-lg border px-3 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-50"
          >
            {t('courierCancelEdit')}
          </button>
          <button
            onClick={submit}
            disabled={!canSubmit}
            className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
          >
            {saving ? t('courierCreating') : t('courierCreateSubmit')}
          </button>
        </div>
      </div>
    </div>
  );
}
