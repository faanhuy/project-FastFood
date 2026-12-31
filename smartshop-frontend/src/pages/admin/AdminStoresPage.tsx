import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import { storeService } from '../../services/storeService';
import { getApiError } from '../../utils/errorHandler';
import type { AdminStore as Store, CreateStoreRequest, UpdateStoreRequest } from '../../types/store';
import { AddressSelector, type AddressSelection } from '@/components/AddressSelector';
import {
  AdminDataTable,
  AdminFormDrawer,
  AdminPageLayout,
  AdminRowActions,
  FormField,
  type AdminTableColumn,
} from '../../components/admin/ui';

const FIELD_CLS =
  'h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm text-gray-700 outline-none transition-colors placeholder:text-gray-400 focus:border-rose-400 focus:ring-2 focus:ring-rose-400/30';

interface FormState {
  name: string;
  phone: string;
  isActive: boolean;
  provinceId?: number;
  wardId?: number;
  provinceName?: string;
  wardName?: string;
  street: string;
}

interface FormErrors {
  name?: string;
  address?: string;
  phone?: string;
}

const EMPTY_FORM: FormState = {
  name: '',
  phone: '',
  isActive: true,
  street: '',
};

export default function AdminStoresPage() {
  const { t } = useTranslation(['admin', 'common', 'toast']);
  const [stores, setStores] = useState<Store[]>([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingStore, setEditingStore] = useState<Store | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [initialForm, setInitialForm] = useState<FormState>(EMPTY_FORM);
  const [errors, setErrors] = useState<FormErrors>({});
  const [submitting, setSubmitting] = useState(false);

  const loadStores = () => {
    setLoading(true);
    storeService
      .getAdminStores()
      .then(setStores)
      .catch(() => toast.error(t('storeLoadFailed', { ns: 'toast' })))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadStores();
  }, []);

  const openCreateModal = () => {
    setEditingStore(null);
    setForm(EMPTY_FORM);
    setInitialForm(EMPTY_FORM);
    setErrors({});
    setModalOpen(true);
  };

  const openEditModal = (store: Store) => {
    const initial: FormState = {
      name: store.name,
      phone: store.phone,
      isActive: store.isActive ?? true,
      provinceId: store.provinceId,
      wardId: store.wardId,
      provinceName: store.provinceName,
      wardName: store.wardName,
      street: store.street ?? '',
    };
    setEditingStore(store);
    setForm(initial);
    setInitialForm(initial);
    setErrors({});
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    setEditingStore(null);
    setForm(EMPTY_FORM);
    setInitialForm(EMPTY_FORM);
    setErrors({});
  };

  const handleAddressSelection = (selection: AddressSelection) => {
    setForm((f) => ({
      ...f,
      provinceId: selection.provinceId,
      wardId: selection.wardId,
      provinceName: selection.provinceName,
      wardName: selection.wardName,
      street: selection.street,
    }));
  };

  const buildAddressString = () => {
    const parts = [form.street, form.wardName, form.provinceName].filter(Boolean);
    return parts.join(', ');
  };

  const validate = (): boolean => {
    const next: FormErrors = {};
    if (!form.name.trim()) next.name = t('storeNameRequired');
    if (!form.provinceId || !form.wardId || !form.street.trim())
      next.address = t('storeAddressRequired');
    if (!form.phone.trim()) next.phone = t('storePhoneRequired');
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (event?: React.FormEvent) => {
    event?.preventDefault();
    if (!validate()) return;
    setSubmitting(true);
    const address = buildAddressString();
    try {
      if (editingStore) {
        const body: UpdateStoreRequest = {
          name: form.name.trim(),
          address,
          phone: form.phone.trim(),
          isActive: form.isActive,
          provinceId: form.provinceId,
          wardId: form.wardId,
          provinceName: form.provinceName,
          wardName: form.wardName,
          street: form.street.trim(),
        };
        await storeService.updateStore(editingStore.id, body);
        toast.success(t('storeUpdated', { ns: 'toast' }));
      } else {
        const body: CreateStoreRequest = {
          name: form.name.trim(),
          address,
          phone: form.phone.trim(),
          provinceId: form.provinceId,
          wardId: form.wardId,
          provinceName: form.provinceName,
          wardName: form.wardName,
          street: form.street.trim(),
        };
        await storeService.createStore(body);
        toast.success(t('storeCreated', { ns: 'toast' }));
      }
      closeModal();
      loadStores();
    } catch (error: unknown) {
      toast.error(getApiError(error, t('error', { ns: 'common' })));
    } finally {
      setSubmitting(false);
    }
  };

  const displayAddress = (store: Store) => {
    if (store.street && store.wardName && store.provinceName) {
      return `${store.street}, ${store.wardName}, ${store.provinceName}`;
    }
    return store.address;
  };

  const isDirty = JSON.stringify(form) !== JSON.stringify(initialForm);

  const columns: AdminTableColumn<Store>[] = [
    {
      key: 'name',
      header: t('storeNameLabel'),
      filterType: 'text',
      filterValue: (store) => store.name,
      render: (store) => <span className="font-medium text-gray-800">{store.name}</span>,
    },
    {
      key: 'address',
      header: t('storeAddressLabel'),
      filterType: 'text',
      filterValue: (store) => displayAddress(store),
      render: (store) => <span className="text-gray-600">{displayAddress(store)}</span>,
    },
    {
      key: 'phone',
      header: t('storePhoneLabel'),
      filterType: 'text',
      filterValue: (store) => store.phone,
      render: (store) => <span className="text-gray-600">{store.phone}</span>,
    },
    {
      key: 'status',
      header: t('status'),
      align: 'center',
      headerClassName: 'text-center',
      className: 'text-center',
      filterType: 'select',
      filterOptions: [
        { value: 'true', label: t('active') },
        { value: 'false', label: t('inactive') },
      ],
      filterValue: (store) => String(store.isActive !== false),
      render: (store) => (
        <span
          className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${
            store.isActive !== false
              ? 'bg-green-100 text-green-700'
              : 'bg-gray-100 text-gray-500'
          }`}
        >
          {store.isActive !== false ? t('active') : t('inactive')}
        </span>
      ),
    },
    {
      key: 'actions',
      header: t('actions'),
      align: 'right',
      headerClassName: 'text-right',
      className: 'text-right whitespace-nowrap',
      render: (store) => (
        <AdminRowActions
          actions={[
            { label: t('edit'), onClick: () => openEditModal(store), variant: 'edit' },
          ]}
        />
      ),
    },
  ];

  return (
    <AdminPageLayout
      title={t('manageStores')}
      actions={
        <button
          onClick={openCreateModal}
          className="inline-flex h-10 items-center rounded-xl bg-rose-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-rose-700"
        >
          + {t('addStore')}
        </button>
      }
    >
      <AdminDataTable
        columns={columns}
        data={stores}
        getRowId={(store) => store.id}
        isLoading={loading}
        emptyState={{
          title: t('storeNoData'),
          description: t('emptyTableHint'),
          actionLabel: t('addStore'),
          onAction: openCreateModal,
        }}
      />

      <AdminFormDrawer
        open={modalOpen}
        onClose={closeModal}
        onSubmit={handleSubmit}
        title={editingStore ? t('editStore') : t('createStore')}
        saving={submitting}
        submitLabel={t('save', { ns: 'common' })}
        isDirty={isDirty}
        widthClass="max-w-lg"
      >
        <FormField label={t('storeNameLabel')} required error={errors.name}>
          <input
            type="text"
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            placeholder={t('storeNamePlaceholder')}
            className={`${FIELD_CLS} ${errors.name ? 'border-red-400' : ''}`}
          />
        </FormField>

        <FormField label={t('storePhoneLabel')} required error={errors.phone}>
          <input
            type="text"
            value={form.phone}
            onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
            placeholder={t('storePhonePlaceholder')}
            className={`${FIELD_CLS} ${errors.phone ? 'border-red-400' : ''}`}
          />
        </FormField>

        <FormField label={t('storeAddressLabel')} required error={errors.address}>
          <div className="rounded-xl border border-gray-200 p-3">
            <AddressSelector
              value={{
                provinceId: form.provinceId,
                wardId: form.wardId,
                street: form.street,
              }}
              onChange={handleAddressSelection}
            />
          </div>
        </FormField>

        {editingStore && (
          <div className="flex items-center gap-3 pt-1">
            <input
              id="isActive"
              type="checkbox"
              checked={form.isActive}
              onChange={(e) => setForm((f) => ({ ...f, isActive: e.target.checked }))}
              className="h-4 w-4 rounded border-gray-300 text-rose-600 focus:ring-rose-400"
            />
            <label htmlFor="isActive" className="cursor-pointer text-sm font-medium text-gray-700">
              {t('active')}
            </label>
          </div>
        )}
      </AdminFormDrawer>
    </AdminPageLayout>
  );
}
