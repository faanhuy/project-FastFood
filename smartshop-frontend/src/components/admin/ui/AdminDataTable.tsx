import { useEffect, useRef, useState } from 'react';
import type { MouseEvent as ReactMouseEvent, ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { FiFilter, FiInbox, FiX } from 'react-icons/fi';
import Pagination from '../../common/Pagination';
import BulkActionToolbar, { type BulkAction } from '../BulkActionToolbar';
import SortableColumnHeader from '../SortableColumnHeader';
import AdminTableCheckbox from '../AdminTableCheckbox';
import AdminSelect from './AdminSelect';

export interface AdminTableColumn<T> {
  key: string;
  header: ReactNode;
  render: (row: T, index: number) => ReactNode;
  sortable?: boolean;
  sortField?: string;
  align?: 'left' | 'center' | 'right';
  className?: string;
  headerClassName?: string;
  width?: string;
  /** Bộ lọc client-side ngay trên cột, chỉ lọc dữ liệu đang có trên lưới. */
  filterType?: 'text' | 'number' | 'select' | 'date';
  filterOptions?: AdminFilterOption[];
  filterPlaceholder?: string;
  filterValue?: (row: T) => string | number | null | undefined;
}

export interface AdminFilterOption {
  value: string;
  label: string;
}

export interface AdminFilterField {
  key: string;
  label: string;
  type: 'search' | 'select' | 'number' | 'date';
  placeholder?: string;
  options?: AdminFilterOption[];
  className?: string;
}

export interface AdminTableFilters {
  fields: AdminFilterField[];
  values: Record<string, string>;
  onChange: (key: string, value: string) => void;
  onReset: () => void;
  isLoading?: boolean;
}

export interface AdminTableSorting {
  sortBy: string;
  sortDirection: 'asc' | 'desc';
  onSort: (field: string, direction: 'asc' | 'desc') => void;
}

export interface AdminTableBulkActions {
  actions: BulkAction[];
  onAction: (actionId: string, ids: string[]) => Promise<void> | void;
  isLoading?: boolean;
}

export interface AdminTablePagination {
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  disabled?: boolean;
}

export interface AdminTableEmptyState {
  icon?: ReactNode;
  title?: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
}

interface AdminDataTableProps<T> {
  columns: AdminTableColumn<T>[];
  data: T[];
  getRowId: (row: T) => string;
  isLoading?: boolean;
  filters?: AdminTableFilters;
  /** Toàn bộ dữ liệu (khi bảng đang phân trang server-side) để lọc cột trên toàn bộ tập. */
  allData?: T[];
  /** Báo cho trang cha biết đang có filter cột để tải toàn bộ dữ liệu. */
  onColumnFilterActiveChange?: (active: boolean) => void;
  sorting?: AdminTableSorting;
  bulkActions?: AdminTableBulkActions;
  pagination?: AdminTablePagination;
  emptyState?: AdminTableEmptyState;
  minWidthClass?: string;
  rowClassName?: (row: T) => string;
}

const ALIGN_CLASSES = {
  left: 'text-left',
  center: 'text-center',
  right: 'text-right',
};

const INPUT_CLASSES =
  'h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm text-gray-700 outline-none transition-colors placeholder:text-gray-400 focus:border-rose-400 focus:ring-2 focus:ring-rose-400/30 disabled:bg-gray-50 disabled:opacity-60';
const POPOVER_INPUT_CLASSES =
  'h-9 w-full rounded-lg border border-gray-200 bg-white px-2.5 text-sm text-gray-700 outline-none transition-colors placeholder:text-gray-400 focus:border-rose-400 focus:ring-2 focus:ring-rose-400/20';

type NumberOperator = 'eq' | 'gt' | 'lt';

interface ColumnFilterState {
  value: string;
  operator: NumberOperator;
}

export default function AdminDataTable<T>({
  columns,
  data,
  getRowId,
  isLoading = false,
  filters,
  allData,
  onColumnFilterActiveChange,
  sorting,
  bulkActions,
  pagination,
  emptyState,
  minWidthClass = 'min-w-max',
  rowClassName,
}: AdminDataTableProps<T>) {
  const { t } = useTranslation(['admin', 'common']);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [columnFilters, setColumnFilters] = useState<Record<string, ColumnFilterState>>({});
  const [activeFilterKey, setActiveFilterKey] = useState<string | null>(null);
  const [filterPosition, setFilterPosition] = useState<{ top: number; left: number } | null>(null);
  const filterPanelRef = useRef<HTMLDivElement>(null);

  // Đưa cột hành động (actions) lên đầu bảng để mobile không phải cuộn ngang.
  const actionColumn = columns.find((column) => column.key === 'actions');
  const orderedColumns =
    actionColumn && columns[0]?.key !== 'actions'
      ? [actionColumn, ...columns.filter((column) => column.key !== 'actions')]
      : columns;

  const hasColumnFilters = columns.some((column) => Boolean(column.filterType));
  const hasActiveColumnFilter = Object.values(columnFilters).some((state) => state.value.trim() !== '');
  const activeColumn = activeFilterKey
    ? columns.find((column) => column.key === activeFilterKey)
    : undefined;
  const activeFilterState = activeColumn ? columnFilters[activeColumn.key] : undefined;

  useEffect(() => {
    if (!activeFilterKey) return;
    const onMouseDown = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      if (filterPanelRef.current?.contains(target)) return;
      if (target.closest('[data-column-filter-trigger]')) return;
      setActiveFilterKey(null);
    };
    const onScrollOrResize = () => setActiveFilterKey(null);
    document.addEventListener('mousedown', onMouseDown);
    window.addEventListener('scroll', onScrollOrResize, true);
    window.addEventListener('resize', onScrollOrResize);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('scroll', onScrollOrResize, true);
      window.removeEventListener('resize', onScrollOrResize);
    };
  }, [activeFilterKey]);

  const updateColumnFilter = (key: string, value: string, operator?: NumberOperator) => {
    setColumnFilters((prev) => ({
      ...prev,
      [key]: {
        value,
        operator: operator ?? prev[key]?.operator ?? 'eq',
      },
    }));
  };

  const clearColumnFilter = (key: string) => {
    setColumnFilters((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const openColumnFilter = (event: ReactMouseEvent<HTMLButtonElement>, key: string) => {
    event.stopPropagation();
    if (activeFilterKey === key) {
      setActiveFilterKey(null);
      return;
    }
    const rect = event.currentTarget.getBoundingClientRect();
    setFilterPosition({
      top: rect.bottom + 6,
      left: Math.max(8, Math.min(rect.left, window.innerWidth - 268)),
    });
    setActiveFilterKey(key);
  };

  useEffect(() => {
    onColumnFilterActiveChange?.(hasActiveColumnFilter);
  }, [hasActiveColumnFilter, onColumnFilterActiveChange]);

  const filteredSource = hasActiveColumnFilter && allData ? allData : data;
  const filteredData = hasColumnFilters
    ? filteredSource.filter((row) => columns.every((column) => {
        if (!column.filterType) return true;
        const filter = columnFilters[column.key];
        const query = (filter?.value ?? '').trim();
        if (!query) return true;
        const rawValue = column.filterValue
          ? column.filterValue(row)
          : (row as Record<string, unknown>)[column.key];
        if (rawValue === null || rawValue === undefined) return false;
        if (column.filterType === 'select') {
          return String(rawValue).toLowerCase() === query.toLowerCase();
        }
        if (column.filterType === 'number') {
          const numberValue = Number(rawValue);
          const numberQuery = Number(query);
          if (!Number.isFinite(numberValue) || !Number.isFinite(numberQuery)) return false;
          if (filter?.operator === 'gt') return numberValue > numberQuery;
          if (filter?.operator === 'lt') return numberValue < numberQuery;
          return numberValue === numberQuery;
        }
        return String(rawValue).toLowerCase().includes(query.toLowerCase());
      }))
    : filteredSource;

  const visibleSelectedIds = new Set(
    Array.from(selectedIds).filter((id) => filteredData.some((row) => getRowId(row) === id)),
  );
  const selectable = Boolean(bulkActions);
  const allSelected = filteredData.length > 0 && filteredData.every((row) => visibleSelectedIds.has(getRowId(row)));
  const someSelected = visibleSelectedIds.size > 0 && !allSelected;

  const handleSelectAll = (checked: boolean) => {
    if (checked) setSelectedIds(new Set(filteredData.map(getRowId)));
    else setSelectedIds(new Set());
  };

  const handleSelectOne = (id: string, checked: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  const handleBulkAction = async (actionId: string) => {
    if (!bulkActions) return;
    await bulkActions.onAction(actionId, Array.from(visibleSelectedIds));
    setSelectedIds(new Set());
  };

  return (
    <div>
      {filters && (
        <div className="mb-4 flex flex-wrap items-end gap-3 rounded-2xl border border-gray-200 bg-white p-3 shadow-sm">
          {filters.fields.map((field) => {
            const value = filters.values[field.key] ?? '';
            const fieldClass = field.className ?? (
              field.type === 'search' ? 'min-w-[220px] flex-1' : 'min-w-[150px]'
            );
            return (
              <div key={field.key} className={fieldClass}>
                <label className="mb-1 block text-xs font-semibold text-gray-500">
                  {field.label}
                </label>
                {field.type === 'select' ? (
                  <AdminSelect
                    options={field.options ?? []}
                    value={value || null}
                    onChange={(next) => filters.onChange(field.key, next ?? '')}
                    placeholder={field.placeholder || t('filterAll')}
                    searchable
                    clearable
                  />
                ) : (
                  <input
                    type={field.type === 'search' ? 'text' : field.type}
                    value={value}
                    placeholder={field.placeholder}
                    onChange={(event) => filters.onChange(field.key, event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') event.preventDefault();
                    }}
                    className={INPUT_CLASSES}
                  />
                )}
              </div>
            );
          })}

          <button
            type="button"
            onClick={filters.onReset}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-4 text-sm font-medium text-gray-600 transition-colors hover:bg-gray-50 disabled:opacity-50"
          >
            <FiX size={15} aria-hidden />
            {t('filterClear')}
          </button>
        </div>
      )}

      {isLoading ? (
        <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
          <div className="border-b border-gray-100 bg-gray-50 px-4 py-3">
            <div className="h-4 w-40 animate-pulse rounded bg-gray-200" />
          </div>
          {Array.from({ length: 6 }).map((_, index) => (
            <div
              key={index}
              className="flex items-center gap-4 border-b border-gray-100 px-4 py-4 last:border-b-0"
            >
              <div className="h-10 w-10 animate-pulse rounded-xl bg-gray-100" />
              <div className="h-4 flex-1 animate-pulse rounded bg-gray-100" />
              <div className="h-4 w-24 animate-pulse rounded bg-gray-100" />
              <div className="h-4 w-20 animate-pulse rounded bg-gray-100" />
            </div>
          ))}
        </div>
      ) : filteredSource.length === 0 ? (
        <div className="flex min-h-[280px] flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-gray-300 bg-white px-4 py-10 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gray-100 text-gray-400">
            {emptyState?.icon ?? <FiInbox size={22} aria-hidden />}
          </div>
          <div>
            <p className="text-sm font-semibold text-gray-700">
              {emptyState?.title ?? t('noData', { ns: 'common' })}
            </p>
            <p className="mt-1 text-xs text-gray-400">
              {emptyState?.description ?? t('emptyTableHint')}
            </p>
          </div>
          {emptyState?.actionLabel && emptyState.onAction && (
            <button
              type="button"
              onClick={emptyState.onAction}
              className="mt-1 inline-flex h-10 items-center rounded-xl bg-rose-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-rose-700"
            >
              {emptyState.actionLabel}
            </button>
          )}
        </div>
      ) : (
        <>
          {hasColumnFilters && hasActiveColumnFilter && (
            <div className="mb-2 flex justify-end">
              <button
                type="button"
                onClick={() => setColumnFilters({})}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 text-xs font-medium text-gray-600 transition-colors hover:bg-gray-50"
              >
                <FiX size={13} aria-hidden />
                {t('filterClearColumns')}
              </button>
            </div>
          )}
          <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white shadow-sm">
            <table className={`w-full ${minWidthClass} text-sm`}>
              <thead className="border-b bg-gray-50">
                <tr>
                  {selectable && (
                    <th className="w-12 px-4 py-3 text-left">
                      <AdminTableCheckbox
                        checked={allSelected}
                        indeterminate={someSelected}
                        onChange={handleSelectAll}
                      />
                    </th>
                  )}
                  {orderedColumns.map((column) => {
                    const alignClass = ALIGN_CLASSES[column.align ?? 'left'];
                    const isActionColumn = column.key === 'actions';
                    return (
                      <th
                        key={column.key}
                        style={column.width ? { width: column.width } : undefined}
                        className={`whitespace-nowrap py-3 font-medium text-gray-600 ${
                          isActionColumn ? 'w-12 px-3' : 'px-4'
                        } ${alignClass} ${column.headerClassName ?? ''}`}
                      >
                        <div className={`flex items-center gap-1 ${column.align === 'right' ? 'justify-end' : column.align === 'center' ? 'justify-center' : ''}`}>
                          {isActionColumn ? (
                            <span className="sr-only">{column.header}</span>
                          ) : column.sortable && sorting ? (
                            <SortableColumnHeader
                              label={column.header as string}
                              field={column.sortField ?? column.key}
                              currentSortBy={sorting.sortBy}
                              currentSortDirection={sorting.sortDirection}
                              onSort={sorting.onSort}
                            />
                          ) : (
                            column.header
                          )}
                          {column.filterType && (
                            <button
                              type="button"
                              data-column-filter-trigger="true"
                              onClick={(event) => openColumnFilter(event, column.key)}
                              title={t('filterTitle')}
                              aria-label={t('filterTitle')}
                              className={`ml-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md transition-colors ${
                                columnFilters[column.key]?.value?.trim()
                                  ? 'bg-rose-50 text-rose-600'
                                  : 'text-gray-400 hover:bg-gray-100 hover:text-gray-600'
                              }`}
                            >
                              <FiFilter size={12} aria-hidden />
                            </button>
                          )}
                        </div>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredData.length === 0 ? (
                  <tr>
                    <td
                      colSpan={columns.length + (selectable ? 1 : 0)}
                      className="px-4 py-10 text-center text-sm text-gray-400"
                    >
                      {t('noMatchingRows')}
                    </td>
                  </tr>
                ) : filteredData.map((row, index) => {
                  const id = getRowId(row);
                  return (
                    <tr
                      key={id}
                      className={`transition-colors hover:bg-gray-50/80 ${
                        rowClassName ? rowClassName(row) : ''
                      }`}
                    >
                      {selectable && (
                        <td className="px-4 py-3">
                          <AdminTableCheckbox
                            checked={visibleSelectedIds.has(id)}
                            onChange={(checked) => handleSelectOne(id, checked)}
                          />
                        </td>
                      )}
                      {orderedColumns.map((column) => {
                        const alignClass = ALIGN_CLASSES[column.align ?? 'left'];
                        const isActionColumn = column.key === 'actions';
                        return (
                          <td
                            key={column.key}
                            className={`py-3 ${isActionColumn ? 'px-3' : 'px-4'} ${alignClass} ${column.className ?? ''}`}
                          >
                            {column.render(row, index)}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {pagination && !hasActiveColumnFilter && (
        <Pagination
          page={pagination.page}
          totalPages={pagination.totalPages}
          onPageChange={pagination.onPageChange}
          disabled={pagination.disabled}
        />
      )}

      {bulkActions && visibleSelectedIds.size > 0 && (
        <BulkActionToolbar
          selectedCount={visibleSelectedIds.size}
          actions={bulkActions.actions}
          onAction={handleBulkAction}
          isLoading={bulkActions.isLoading}
        />
      )}

      {activeColumn?.filterType && filterPosition && createPortal(
        <div
          ref={filterPanelRef}
          style={{ position: 'fixed', top: filterPosition.top, left: filterPosition.left, zIndex: 100 }}
          className="w-64 rounded-xl border border-gray-200 bg-white p-3 shadow-2xl"
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="min-w-0 truncate text-xs font-semibold text-gray-600">
              {activeColumn.header as string}
            </span>
            <button
              type="button"
              onClick={() => {
                clearColumnFilter(activeColumn.key);
                setActiveFilterKey(null);
              }}
              className="shrink-0 text-xs font-medium text-rose-600 hover:underline"
            >
              {t('filterClear')}
            </button>
          </div>

          {activeColumn.filterType === 'select' ? (
            <AdminSelect
              options={activeColumn.filterOptions ?? []}
              value={activeFilterState?.value || null}
              onChange={(next) => updateColumnFilter(activeColumn.key, next ?? '')}
              placeholder={t('filterAll')}
              searchable
              clearable
            />
          ) : activeColumn.filterType === 'number' ? (
            <div className="flex gap-2">
              <select
                value={activeFilterState?.operator ?? 'eq'}
                onChange={(event) => updateColumnFilter(
                  activeColumn.key,
                  activeFilterState?.value ?? '',
                  event.target.value as NumberOperator,
                )}
                className="h-9 w-16 rounded-lg border border-gray-200 bg-white px-2 text-sm text-gray-700 outline-none focus:border-rose-400 focus:ring-2 focus:ring-rose-400/20"
              >
                <option value="gt">&gt;</option>
                <option value="lt">&lt;</option>
                <option value="eq">=</option>
              </select>
              <input
                type="number"
                value={activeFilterState?.value ?? ''}
                onChange={(event) => updateColumnFilter(
                  activeColumn.key,
                  event.target.value,
                  activeFilterState?.operator ?? 'eq',
                )}
                placeholder={t('filterValue')}
                className={POPOVER_INPUT_CLASSES}
                autoFocus
              />
            </div>
          ) : (
            <input
              type={activeColumn.filterType === 'date' ? 'date' : 'text'}
              value={activeFilterState?.value ?? ''}
              onChange={(event) => updateColumnFilter(activeColumn.key, event.target.value)}
              placeholder={activeColumn.filterPlaceholder ?? t('filterSearch')}
              className={POPOVER_INPUT_CLASSES}
              autoFocus
            />
          )}
        </div>,
        document.body,
      )}
    </div>
  );
}
