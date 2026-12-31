import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { adminUserService, type UserDto } from '../../services/adminUserService';
import AdminUserDetailModal from '../../components/admin/AdminUserDetailModal';
import { getApiError } from '../../utils/errorHandler';
import { ADMIN_ROLE_LABEL_KEYS } from '../../utils/userRole';
import {
  AdminDataTable,
  AdminPageLayout,
  AdminRowActions,
  useAdminConfirm,
  type AdminFilterField,
  type AdminTableColumn,
} from '../../components/admin/ui';

const PAGE_SIZE = 20;
const ROLE_OPTIONS = ['Customer', 'Admin', 'Courier'] as const;

export default function AdminUsersPage() {
  const { t, i18n } = useTranslation('admin');
  const { t: tToast } = useTranslation('toast');

  const [users, setUsers] = useState<UserDto[]>([]);
  const [allUsers, setAllUsers] = useState<UserDto[] | null>(null);
  const [columnFilterActive, setColumnFilterActive] = useState(false);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  const [searchEmail, setSearchEmail] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [bannedFilter, setBannedFilter] = useState('');

  const [bulkLoading, setBulkLoading] = useState(false);
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');

  const [detailUser, setDetailUser] = useState<UserDto | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const { confirm, confirmDialog } = useAdminConfirm();

  const locale = i18n.language.startsWith('vi') ? 'vi-VN' : 'en-US';

  const loadUsers = async (p: number) => {
    setLoading(true);
    try {
      const bannedParam =
        bannedFilter === 'banned' ? true : bannedFilter === 'active' ? false : undefined;
      const result = await adminUserService.getUsers(
        p,
        PAGE_SIZE,
        roleFilter || undefined,
        bannedParam,
        searchEmail || undefined,
        sortBy,
        sortDirection
      );
      setUsers(result.items);
      setTotalPages(result.totalPages);
      setTotalCount(result.totalCount);
    } catch (error: unknown) {
      toast.error(getApiError(error, tToast('loadFailed')));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUsers(page);
  }, [page, searchEmail, roleFilter, bannedFilter, sortBy, sortDirection]);

  useEffect(() => {
    if (!columnFilterActive) { setAllUsers(null); return; }
    let cancelled = false;
    const bannedParam = bannedFilter === 'banned' ? true : bannedFilter === 'active' ? false : undefined;
    void adminUserService.getUsers(
      1,
      1000,
      roleFilter || undefined,
      bannedParam,
      searchEmail || undefined,
      sortBy,
      sortDirection
    ).then((result) => {
      if (!cancelled) setAllUsers(result.items);
    }).catch(() => {
      if (!cancelled) setAllUsers(null);
    });
    return () => { cancelled = true; };
  }, [columnFilterActive, searchEmail, roleFilter, bannedFilter, sortBy, sortDirection]);

  const handleRoleChange = (user: UserDto, newRole: string) => {
    if (newRole === user.role) return;
    confirm({
      title: t('bulkConfirmTitle'),
      message: `${t('confirmRoleChange')} ${t(ADMIN_ROLE_LABEL_KEYS[newRole] ?? 'customerRole')}?`,
      variant: 'warning',
      confirmLabel: t('confirm', { ns: 'common' }),
      onConfirm: async () => {
        try {
          await adminUserService.updateUserRole(user.id, newRole);
          toast.success(tToast('userRoleUpdateSuccess'));
          if (newRole === 'Courier') toast(t('courierRoleHint'), { icon: 'ℹ️' });
          await loadUsers(page);
        } catch (error: unknown) {
          toast.error(getApiError(error, tToast('userRoleUpdateFailed')));
        }
      },
    });
  };

  const handleBanToggle = (user: UserDto) => {
    const isBan = !user.isBanned;
    confirm({
      title: t('bulkConfirmTitle'),
      message: `${isBan ? t('confirmBanUser') : t('confirmUnbanUser')} ${user.email}?`,
      variant: isBan ? 'danger' : 'info',
      confirmLabel: isBan ? t('banUser') : t('unbanUser'),
      onConfirm: async () => {
        try {
          if (isBan) {
            await adminUserService.banUser(user.id);
            toast.success(tToast('userBanSuccess'));
          } else {
            await adminUserService.unbanUser(user.id);
            toast.success(tToast('userUnbanSuccess'));
          }
          await loadUsers(page);
        } catch (error: unknown) {
          toast.error(getApiError(error, tToast(isBan ? 'userBanFailed' : 'userUnbanFailed')));
        }
      },
    });
  };

  const handleBulkAction = (actionId: string, ids: string[]) => {
    if (ids.length === 0) return;
    confirm({
      title: t('bulkConfirmTitle'),
      message: t('bulkConfirmMessage', { count: ids.length }),
      variant: actionId === 'ban' ? 'danger' : 'info',
      confirmLabel: t('bulkConfirm'),
      onConfirm: async () => {
        setBulkLoading(true);
        try {
          const result = await adminUserService.bulkUpdateUsers(ids, actionId as 'ban' | 'unban');
          toast.success(t('bulkResultSuccess', { count: result.succeeded }));
          if (result.failed > 0) {
            toast.error(t('bulkResultFailed', { count: result.failed }));
          }
          await loadUsers(page);
        } catch (error: unknown) {
          toast.error(getApiError(error, tToast('loadFailed')));
        } finally {
          setBulkLoading(false);
        }
      },
    });
  };

  const handleViewDetail = async (user: UserDto) => {
    setDetailLoading(true);
    try {
      const detail = await adminUserService.getUserDetail(user.id);
      setDetailUser(detail);
    } catch (error: unknown) {
      toast.error(getApiError(error, tToast('loadFailed')));
    } finally {
      setDetailLoading(false);
    }
  };

  const handleForceLogout = (user: UserDto) => {
    confirm({
      title: t('bulkConfirmTitle'),
      message: t('forceLogoutConfirm'),
      variant: 'warning',
      confirmLabel: t('forceLogout'),
      onConfirm: async () => {
        try {
          await adminUserService.forceLogout(user.id);
          toast.success(tToast('forceLogoutSuccess'));
          await loadUsers(page);
        } catch (error: unknown) {
          toast.error(getApiError(error, tToast('forceLogoutFailed')));
        }
      },
    });
  };

  const handleResetPassword = (user: UserDto) => {
    confirm({
      title: t('bulkConfirmTitle'),
      message: t('resetPasswordConfirm'),
      variant: 'warning',
      confirmLabel: t('resetPassword'),
      onConfirm: async () => {
        try {
          await adminUserService.resetPassword(user.id);
          toast.success(tToast('resetPasswordSuccess'));
          await loadUsers(page);
        } catch (error: unknown) {
          toast.error(getApiError(error, tToast('resetPasswordFailed')));
        }
      },
    });
  };

  const filterFields: AdminFilterField[] = [
    {
      key: 'search',
      type: 'search',
      label: t('filterSearch'),
      placeholder: t('searchByEmail'),
      className: 'min-w-[260px] flex-1',
    },
    {
      key: 'role',
      type: 'select',
      label: t('filterRole'),
      placeholder: t('allRoles'),
      options: [
        { value: 'Customer', label: t('customerRole') },
        { value: 'Admin', label: t('adminRole') },
        { value: 'Courier', label: t('courierRole') },
      ],
    },
    {
      key: 'status',
      type: 'select',
      label: t('filterStatus'),
      placeholder: t('allStatus'),
      options: [
        { value: 'active', label: t('activeStatus') },
        { value: 'banned', label: t('bannedStatus') },
      ],
    },
  ];

  const columns: AdminTableColumn<UserDto>[] = [
    {
      key: 'email',
      header: t('userEmail'),
      sortable: true,
      sortField: 'email',
      filterType: 'text',
      filterValue: (user) => user.email,
      render: (user) => <span className="text-gray-800">{user.email}</span>,
    },
    {
      key: 'name',
      header: t('userName'),
      filterType: 'text',
      filterValue: (user) => `${user.firstName} ${user.lastName}`,
      render: (user) => <span className="text-gray-800">{user.firstName} {user.lastName}</span>,
    },
    {
      key: 'role',
      header: t('userRole'),
      filterType: 'select',
      filterOptions: [
        { value: 'Customer', label: t('customerRole') },
        { value: 'Admin', label: t('adminRole') },
        { value: 'Courier', label: t('courierRole') },
      ],
      filterValue: (user) => user.role,
      render: (user) => (
        <select
          value={user.role}
          onChange={(e) => handleRoleChange(user, e.target.value)}
          className="h-9 rounded-lg border border-gray-200 bg-white px-2 text-xs text-gray-700 outline-none focus:border-rose-400 focus:ring-2 focus:ring-rose-400/20"
        >
          {ROLE_OPTIONS.map((role) => (
            <option key={role} value={role}>
              {t(ADMIN_ROLE_LABEL_KEYS[role] ?? 'customerRole')}
            </option>
          ))}
        </select>
      ),
    },
    {
      key: 'status',
      header: t('userStatus'),
      filterType: 'select',
      filterOptions: [
        { value: 'false', label: t('activeStatus') },
        { value: 'true', label: t('bannedStatus') },
      ],
      filterValue: (user) => String(user.isBanned),
      render: (user) => (
        <span
          className={`inline-flex rounded-full px-2 py-1 text-xs font-medium ${
            user.isBanned ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-700'
          }`}
        >
          {user.isBanned ? t('bannedStatus') : t('activeStatus')}
        </span>
      ),
    },
    {
      key: 'orders',
      header: t('userOrders'),
      align: 'center',
      headerClassName: 'text-center',
      className: 'text-center text-gray-700',
      filterType: 'number',
      filterValue: (user) => user.orderCount,
      render: (user) => user.orderCount,
    },
    {
      key: 'createdAt',
      header: t('registeredAt'),
      sortable: true,
      sortField: 'createdAt',
      filterType: 'date',
      filterValue: (user) => user.createdAt.slice(0, 10),
      render: (user) => (
        <span className="text-xs text-gray-600">{new Date(user.createdAt).toLocaleDateString(locale)}</span>
      ),
    },
    {
      key: 'actions',
      header: t('userActions'),
      align: 'right',
      headerClassName: 'text-right',
      className: 'text-right whitespace-nowrap',
      render: (user) => (
        <AdminRowActions
          actions={[
            {
              label: t('userDetailTitle'),
              onClick: () => handleViewDetail(user),
              variant: 'view',
              disabled: detailLoading,
            },
            {
              label: user.isBanned ? t('unbanUser') : t('banUser'),
              onClick: () => handleBanToggle(user),
              variant: user.isBanned ? 'view' : 'delete',
            },
            {
              label: t('forceLogout'),
              onClick: () => handleForceLogout(user),
              variant: 'edit',
            },
            {
              label: t('resetPassword'),
              onClick: () => handleResetPassword(user),
              variant: 'view',
            },
          ]}
        />
      ),
    },
  ];

  return (
    <AdminPageLayout title={t('manageUsers')} hideRefresh={false}>
      <p className="mb-3 text-sm text-gray-600">
        {t('totalUsers')}: <span className="font-semibold text-gray-800">{totalCount}</span>
      </p>

      <AdminDataTable
        columns={columns}
        data={users}
        allData={allUsers ?? undefined}
        onColumnFilterActiveChange={setColumnFilterActive}
        getRowId={(user) => user.id}
        isLoading={loading}
        filters={{
          fields: filterFields,
          values: { search: searchEmail, role: roleFilter, status: bannedFilter },
          onChange: (key, value) => {
            if (key === 'search') setSearchEmail(value);
            else if (key === 'role') setRoleFilter(value);
            else if (key === 'status') setBannedFilter(value);
            setPage(1);
          },
          onReset: () => {
            setSearchEmail('');
            setRoleFilter('');
            setBannedFilter('');
            setPage(1);
          },
        }}
        sorting={{
          sortBy,
          sortDirection,
          onSort: (field, direction) => {
            setSortBy(field);
            setSortDirection(direction);
            setPage(1);
          },
        }}
        bulkActions={{
          actions: [
            { id: 'ban', label: t('bulkBan'), variant: 'warning' },
            { id: 'unban', label: t('bulkUnban'), variant: 'default' },
          ],
          onAction: handleBulkAction,
          isLoading: bulkLoading,
        }}
        pagination={{
          page,
          totalPages,
          onPageChange: setPage,
          disabled: loading,
        }}
        emptyState={{
          title: t('noData', { ns: 'common' }),
          description: t('emptyTableHint'),
        }}
      />

      {detailUser && (
        <AdminUserDetailModal user={detailUser} onClose={() => setDetailUser(null)} />
      )}

      {confirmDialog}
    </AdminPageLayout>
  );
}
