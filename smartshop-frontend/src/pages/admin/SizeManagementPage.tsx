import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import { sizeService } from '../../services/sizeService';
import { getApiError } from '../../utils/errorHandler';
import type { SizeCategory, SizeDto, CreateSizeRequest, UpdateSizeRequest } from '../../types/size';
import {
  AdminDataTable,
  AdminFormDrawer,
  AdminPageLayout,
  AdminRowActions,
  AdminSelect,
  FormField,
  useAdminConfirm,
  type AdminSelectOption,
  type AdminTableColumn,
} from '../../components/admin/ui';

const CATEGORIES: SizeCategory[] = ['DrinkSize', 'FoodPortion', 'MealSize', 'Custom'];
const DEFAULT_CREATE: CreateSizeRequest = { category: 'DrinkSize', label: '', displayOrder: 0 };

const FIELD_CLS =
  'h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm text-gray-700 outline-none transition-colors placeholder:text-gray-400 focus:border-rose-400 focus:ring-2 focus:ring-rose-400/30';

type TabKey = SizeCategory | 'all';

export default function SizeManagementPage() {
  const { t } = useTranslation(['admin', 'common', 'toast']);
  const [tab, setTab] = useState<TabKey>('all');
  const [sizes, setSizes] = useState<SizeDto[]>([]);
  const [loading, setLoading] = useState(true);

  const [showCreate, setShowCreate] = useState(false);
  const [createForm, setCreateForm] = useState<CreateSizeRequest>(DEFAULT_CREATE);
  const [creating, setCreating] = useState(false);

  const [editingSize, setEditingSize] = useState<SizeDto | null>(null);
  const [editForm, setEditForm] = useState<UpdateSizeRequest>({ label: '', displayOrder: 0 });
  const [editInitialForm, setEditInitialForm] = useState<UpdateSizeRequest>({ label: '', displayOrder: 0 });
  const [editing, setEditing] = useState(false);

  const { confirm, confirmDialog } = useAdminConfirm();

  const categoryLabel = (category: SizeCategory) =>
    t(`admin:${({
      DrinkSize: 'sizeTypeDrink',
      FoodPortion: 'sizeTypeFood',
      MealSize: 'sizeTypeMeal',
      Custom: 'sizeTypeCustom',
    } as Record<SizeCategory, string>)[category]}`);

  const categoryOptions: AdminSelectOption[] = CATEGORIES.map((category) => ({
    value: category,
    label: categoryLabel(category),
  }));

  const loadSizes = async () => {
    setLoading(true);
    try {
      const data = await sizeService.getAllAdmin();
      setSizes(data);
    } catch {
      toast.error(t('toast:sizeLoadFailed'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSizes();
  }, []);

  const filteredSizes = tab === 'all' ? sizes : sizes.filter((s) => s.category === tab);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createForm.label.trim()) {
      toast.error(t('toast:sizeNameRequired'));
      return;
    }
    setCreating(true);
    try {
      const created = await sizeService.createSize(createForm);
      setSizes((prev) => [...prev, created]);
      setShowCreate(false);
      setCreateForm(DEFAULT_CREATE);
      toast.success(t('toast:sizeCreated'));
    } catch (err: unknown) {
      toast.error(getApiError(err, t('toast:sizeCreateFailed')));
    } finally {
      setCreating(false);
    }
  };

  const openEdit = (size: SizeDto) => {
    const initial: UpdateSizeRequest = { label: size.label, displayOrder: size.displayOrder };
    setEditingSize(size);
    setEditForm(initial);
    setEditInitialForm(initial);
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSize || !editForm.label.trim()) {
      toast.error(t('toast:sizeNameRequired'));
      return;
    }
    setEditing(true);
    try {
      const updated = await sizeService.updateMasterSize(editingSize.id, editForm);
      setSizes((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
      setEditingSize(null);
      toast.success(t('toast:sizeUpdated'));
    } catch (err: unknown) {
      toast.error(getApiError(err, t('toast:sizeUpdateFailed')));
    } finally {
      setEditing(false);
    }
  };

  const handleToggleActive = (size: SizeDto) => {
    const doToggle = async () => {
      try {
        const updated = await sizeService.toggleSizeActive(size.id);
        setSizes((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
        toast.success(t('toast:sizeToggled'));
      } catch (err: unknown) {
        toast.error(getApiError(err, t('toast:sizeToggleFailed')));
      }
    };

    if (size.isActive) {
      confirm({
        title: t('admin:bulkConfirmTitle'),
        message: t('admin:sizeDeactivateConfirm', { label: size.label }),
        variant: 'warning',
        confirmLabel: t('admin:deactivate'),
        onConfirm: doToggle,
      });
      return;
    }
    void doToggle();
  };

  const handleDelete = (size: SizeDto) => {
    confirm({
      title: t('admin:bulkConfirmTitle'),
      message: t('admin:sizeDeleteConfirm', { label: size.label }),
      variant: 'danger',
      confirmLabel: t('admin:delete'),
      onConfirm: async () => {
        try {
          await sizeService.deleteMasterSize(size.id);
          setSizes((prev) => prev.filter((s) => s.id !== size.id));
          toast.success(t('toast:sizeDeleted'));
        } catch (err: unknown) {
          toast.error(getApiError(err, t('toast:sizeDeleteFailed')));
        }
      },
    });
  };

  const createDirty = JSON.stringify(createForm) !== JSON.stringify(DEFAULT_CREATE);
  const editDirty = JSON.stringify(editForm) !== JSON.stringify(editInitialForm);

  const columns: AdminTableColumn<SizeDto>[] = [
    {
      key: 'label',
      header: t('admin:sizeName'),
      filterType: 'text',
      filterValue: (size) => size.label,
      render: (size) => <span className="font-medium text-gray-800">{size.label}</span>,
    },
    {
      key: 'category',
      header: t('admin:sizeCategory'),
      filterType: 'select',
      filterOptions: categoryOptions,
      filterValue: (size) => size.category,
      render: (size) => <span className="text-gray-600">{categoryLabel(size.category)}</span>,
    },
    {
      key: 'displayOrder',
      header: t('admin:displayOrder'),
      align: 'center',
      headerClassName: 'text-center',
      className: 'text-center text-gray-600',
      filterType: 'number',
      filterValue: (size) => size.displayOrder,
      render: (size) => size.displayOrder,
    },
    {
      key: 'status',
      header: t('admin:sizeStatusCol'),
      align: 'center',
      headerClassName: 'text-center',
      className: 'text-center',
      filterType: 'select',
      filterOptions: [
        { value: 'true', label: t('admin:sizeActive') },
        { value: 'false', label: t('admin:sizeInactive') },
      ],
      filterValue: (size) => String(size.isActive),
      render: (size) => (
        <span
          className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${
            size.isActive
              ? 'bg-green-100 text-green-700'
              : 'bg-gray-100 text-gray-700'
          }`}
        >
          {size.isActive ? t('admin:sizeActive') : t('admin:sizeInactive')}
        </span>
      ),
    },
    {
      key: 'actions',
      header: t('admin:sizeActions'),
      align: 'right',
      headerClassName: 'text-right',
      className: 'text-right whitespace-nowrap',
      render: (size) => (
        <AdminRowActions
          actions={[
            { label: t('admin:edit'), onClick: () => openEdit(size), variant: 'edit' },
            {
              label: size.isActive ? t('admin:deactivate') : t('admin:activate'),
              onClick: () => handleToggleActive(size),
              variant: 'view',
            },
            { label: t('admin:delete'), onClick: () => handleDelete(size), variant: 'delete' },
          ]}
        />
      ),
    },
  ];

  const emptyTitle = tab === 'all'
    ? t('admin:noSizes')
    : t('admin:noSizesInCategory', { category: categoryLabel(tab as SizeCategory) });

  return (
    <AdminPageLayout
      title={t('admin:manageSizes')}
      actions={
        <button
          onClick={() => {
            setShowCreate(true);
            setCreateForm(DEFAULT_CREATE);
          }}
          className="inline-flex h-10 items-center rounded-xl bg-rose-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-rose-700"
        >
          + {t('admin:addSize')}
        </button>
      }
    >
      <div className="mb-4 flex flex-wrap gap-2 border-b border-gray-200">
        <button
          onClick={() => setTab('all')}
          className={`border-b-2 px-1 pb-2.5 text-sm font-medium transition-colors ${
            tab === 'all' ? 'border-rose-600 text-rose-600' : 'border-transparent text-gray-500 hover:text-gray-700'
          }`}
        >
          {t('common:all')} ({sizes.length})
        </button>
        {CATEGORIES.map((cat) => {
          const count = sizes.filter((s) => s.category === cat).length;
          return (
            <button
              key={cat}
              onClick={() => setTab(cat)}
              className={`border-b-2 px-1 pb-2.5 text-sm font-medium transition-colors ${
                tab === cat ? 'border-rose-600 text-rose-600' : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
            >
              {categoryLabel(cat)} ({count})
            </button>
          );
        })}
      </div>

      <AdminDataTable
        columns={columns}
        data={filteredSizes}
        getRowId={(size) => size.id}
        isLoading={loading}
        emptyState={{
          title: emptyTitle,
          description: t('admin:emptyTableHint'),
        }}
      />

      <AdminFormDrawer
        open={showCreate}
        onClose={() => setShowCreate(false)}
        onSubmit={handleCreate}
        title={t('admin:addNewSize')}
        saving={creating}
        submitLabel={t('common:save')}
        isDirty={createDirty}
        widthClass="max-w-md"
      >
        <FormField label={t('admin:sizeCategory')} required>
          <AdminSelect
            options={categoryOptions}
            value={createForm.category}
            onChange={(value) => setCreateForm((f) => ({
              ...f,
              category: (value ?? 'DrinkSize') as SizeCategory,
            }))}
            clearable={false}
          />
        </FormField>
        <FormField label={t('admin:sizeName')} required>
          <input
            type="text"
            required
            className={FIELD_CLS}
            value={createForm.label}
            onChange={(e) => setCreateForm((f) => ({ ...f, label: e.target.value }))}
            placeholder={t('admin:sizeNamePlaceholder')}
            autoFocus
          />
        </FormField>
        <FormField label={t('admin:displayOrder')}>
          <input
            type="number"
            min={0}
            className={FIELD_CLS}
            value={createForm.displayOrder}
            onChange={(e) => setCreateForm((f) => ({ ...f, displayOrder: Number(e.target.value) }))}
          />
        </FormField>
      </AdminFormDrawer>

      <AdminFormDrawer
        open={Boolean(editingSize)}
        onClose={() => setEditingSize(null)}
        onSubmit={handleUpdate}
        title={t('admin:editSize')}
        saving={editing}
        submitLabel={t('common:save')}
        isDirty={editDirty}
        widthClass="max-w-md"
      >
        <FormField label={t('admin:sizeCategory')}>
          <div className="flex h-10 items-center rounded-xl border border-gray-200 bg-gray-50 px-3 text-sm text-gray-600">
            {editingSize ? categoryLabel(editingSize.category) : ''}
          </div>
        </FormField>
        <FormField label={t('admin:sizeName')} required>
          <input
            type="text"
            required
            className={FIELD_CLS}
            value={editForm.label}
            onChange={(e) => setEditForm((f) => ({ ...f, label: e.target.value }))}
            autoFocus
          />
        </FormField>
        <FormField label={t('admin:displayOrder')}>
          <input
            type="number"
            min={0}
            className={FIELD_CLS}
            value={editForm.displayOrder}
            onChange={(e) => setEditForm((f) => ({ ...f, displayOrder: Number(e.target.value) }))}
          />
        </FormField>
      </AdminFormDrawer>

      {confirmDialog}
    </AdminPageLayout>
  );
}
