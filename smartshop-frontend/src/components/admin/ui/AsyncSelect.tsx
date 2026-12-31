import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import AdminSelect, { type AdminSelectOption } from './AdminSelect';

interface AsyncSelectProps {
  loadOptions: () => Promise<AdminSelectOption[]>;
  value: string | null;
  onChange: (value: string | null) => void;
  placeholder?: string;
  searchable?: boolean;
  clearable?: boolean;
  disabled?: boolean;
  error?: string | null;
  className?: string;
}

export default function AsyncSelect({
  loadOptions,
  value,
  onChange,
  placeholder,
  searchable = true,
  clearable = true,
  disabled = false,
  error,
  className,
}: AsyncSelectProps) {
  const { t } = useTranslation('admin');
  const [options, setOptions] = useState<AdminSelectOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const fetchOptions = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const next = await loadOptions();
      setOptions(next);
    } catch {
      setLoadError(t('loadOptionsFailed'));
      setOptions([]);
    } finally {
      setLoading(false);
    }
  }, [loadOptions, t]);

  useEffect(() => {
    void fetchOptions();
  }, [fetchOptions]);

  return (
    <AdminSelect
      options={options}
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      searchable={searchable}
      clearable={clearable}
      loading={loading}
      disabled={disabled}
      error={error || loadError}
      className={className}
    />
  );
}
