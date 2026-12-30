import { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { geographyService } from '@/services/geographyService';
import type { Province, Ward } from '@/types/geography';
import AdminSelect from '@/components/admin/ui/AdminSelect';

export interface AddressSelection {
  provinceId: number;
  provinceName: string;
  wardId: number;
  wardName: string;
  street: string;
}

interface AddressSelectorProps {
  value?: Partial<AddressSelection>;
  onChange: (selection: AddressSelection) => void;
  disabled?: boolean;
}

export function AddressSelector({ value, onChange, disabled = false }: AddressSelectorProps) {
  const { t } = useTranslation('cart');
  const [provinces, setProvinces] = useState<Province[]>([]);
  const [wards, setWards] = useState<Ward[]>([]);
  const [selectedProvinceId, setSelectedProvinceId] = useState<number | ''>(value?.provinceId ?? '');
  const [selectedWardId, setSelectedWardId] = useState<number | ''>(value?.wardId ?? '');
  const [street, setStreet] = useState(value?.street ?? '');

  // Giữ wardId cần bảo toàn qua lần load wards tiếp theo (khởi đầu từ value ban đầu)
  const wardToPreserve = useRef<number | ''>(value?.wardId ?? '');
  const isFirstMount = useRef(true);

  useEffect(() => {
    geographyService.getProvinces().then(setProvinces);
  }, []);

  // Sync state khi value prop thay đổi (edit địa chỉ khác mà không unmount)
  useEffect(() => {
    if (isFirstMount.current) {
      isFirstMount.current = false;
      return;
    }
    wardToPreserve.current = value?.wardId ?? '';
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSelectedProvinceId(value?.provinceId ?? '');
    setSelectedWardId(value?.wardId ?? '');
    setStreet(value?.street ?? '');
  }, [value]);

  useEffect(() => {
    if (!selectedProvinceId) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setWards([]);
      return;
    }
    geographyService.getWardsByProvince(selectedProvinceId).then(setWards);
    if (wardToPreserve.current) {
      wardToPreserve.current = '';
    } else {
      setSelectedWardId('');
    }
  }, [selectedProvinceId]);

  const handleProvinceChange = (next: string | null) => {
    setSelectedProvinceId(next ? Number(next) : '');
  };

  const handleWardChange = (next: string | null) => {
    const id = next ? Number(next) : '';
    setSelectedWardId(id);
    if (id && selectedProvinceId) {
      const province = provinces.find((p) => p.id === selectedProvinceId);
      const ward = wards.find((w) => w.id === id);
      if (province && ward) {
        onChange({
          provinceId: province.id,
          provinceName: province.name,
          wardId: ward.id,
          wardName: ward.name,
          street,
        });
      }
    }
  };

  const handleStreetChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setStreet(e.target.value);
    if (selectedProvinceId && selectedWardId) {
      const province = provinces.find((p) => p.id === selectedProvinceId);
      const ward = wards.find((w) => w.id === selectedWardId);
      if (province && ward) {
        onChange({
          provinceId: province.id,
          provinceName: province.name,
          wardId: ward.id as number,
          wardName: ward.name,
          street: e.target.value,
        });
      }
    }
  };

  const fieldClass =
    'h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm text-gray-700 outline-none transition-colors placeholder:text-gray-400 focus:border-rose-400 focus:ring-2 focus:ring-rose-400/30 disabled:bg-gray-50 disabled:text-gray-400';

  return (
    <div className="space-y-3">
      <div>
        <label className="mb-1 block text-sm font-medium text-gray-700">{t('addressProvince')}</label>
        <AdminSelect
          options={provinces.map((p) => ({ value: String(p.id), label: p.name }))}
          value={selectedProvinceId ? String(selectedProvinceId) : null}
          onChange={handleProvinceChange}
          placeholder={t('selectProvince')}
          searchable
          clearable={false}
          disabled={disabled}
        />
      </div>

      {selectedProvinceId && (
        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">{t('addressWard')}</label>
          <AdminSelect
            options={wards.map((w) => ({ value: String(w.id), label: w.name }))}
            value={selectedWardId ? String(selectedWardId) : null}
            onChange={handleWardChange}
            placeholder={t('selectWard')}
            searchable
            clearable={false}
            disabled={disabled}
          />
        </div>
      )}

      <div>
        <label className="mb-1 block text-sm font-medium text-gray-700">{t('addressStreet')}</label>
        <input
          type="text"
          placeholder={t('streetPlaceholder')}
          value={street}
          onChange={handleStreetChange}
          disabled={disabled}
          className={fieldClass}
        />
      </div>
    </div>
  );
}
