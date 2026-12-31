import { useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  FiGrid, FiPackage, FiShoppingBag, FiTag, FiLogOut, FiMenu,
  FiExternalLink, FiMapPin, FiArchive, FiPercent, FiSliders,
  FiLayers, FiRotateCcw, FiChevronDown, FiUsers, FiActivity,
  FiTruck, FiDollarSign, FiRefreshCw, FiImage, FiMessageSquare, FiSettings,
  FiAward, FiCalendar, FiZap,
} from 'react-icons/fi';
import { useAuthStore } from '../store/authStore';
import { logoutUser } from '../services/authService';
import { useAdminRefreshStore } from '../store/useAdminRefreshStore';

interface AdminLayoutProps {
  children: React.ReactNode;
  title: string;
  /** Dòng phụ dưới tiêu đề trang (chào nhanh, mô tả ngắn). */
  subtitle?: string;
  /** Cụm nút hành động tùy biến (thay cho nút Làm mới mặc định). */
  headerActions?: React.ReactNode;
  /** Cụm hành động hiển thị ở hàng 2 trên mobile. */
  mobileHeaderActions?: React.ReactNode;
  /** Nút làm mới gọn ở góc phải hàng 1 trên mobile. */
  mobileRefresh?: React.ReactNode;
}

interface NavChild {
  to: string;
  label: string;
  icon: React.ElementType;
  end?: boolean;
}

interface NavGroup {
  label: string;
  icon: React.ElementType;
  children: NavChild[];
}

interface NavSingle {
  to: string;
  label: string;
  icon: React.ElementType;
  end?: boolean;
}

type NavItem = NavSingle | NavGroup;

const isGroup = (item: NavItem): item is NavGroup => 'children' in item;

function NavGroupItem({ group, onClose }: { group: NavGroup; onClose?: () => void }) {
  const location = useLocation();
  const isAnyChildActive = group.children.some(c => location.pathname.startsWith(c.to));
  const [open, setOpen] = useState(isAnyChildActive);

  return (
    <div>
      <button
        onClick={() => setOpen(v => !v)}
        className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
          isAnyChildActive
            ? 'text-white bg-gray-800'
            : 'text-gray-400 hover:bg-gray-800 hover:text-white'
        }`}
      >
        <group.icon size={16} />
        <span className="flex-1 text-left">{group.label}</span>
        <FiChevronDown
          size={13}
          className={`transition-transform duration-300 ease-out ${
            open ? 'rotate-0' : '-rotate-90'
          }`}
        />
      </button>

      <div
        className={`grid transition-all duration-300 ease-out ${
          open ? 'mt-0.5 grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
        }`}
      >
        <div className="overflow-hidden">
          <div className="ml-3 space-y-0.5 border-l border-gray-700 pl-3">
            {group.children.map(child => (
              <NavLink
                key={child.to}
                to={child.to}
                end={child.end}
                onClick={onClose}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors ${
                    isActive
                      ? 'bg-rose-600 text-white font-medium'
                      : 'text-gray-400 hover:bg-gray-800 hover:text-white'
                  }`
                }
              >
                <child.icon size={14} />
                {child.label}
              </NavLink>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function SidebarContent({ onClose }: { onClose?: () => void }) {
  const { t } = useTranslation('admin');
  const navigate = useNavigate();
  const { user } = useAuthStore();

  const handleLogout = () => { logoutUser(); navigate('/login'); };

  const NAV_ITEMS: NavItem[] = [
    { to: '/admin', label: t('navOverview'), icon: FiGrid, end: true },
    {
      label: t('navProducts'),
      icon: FiPackage,
      children: [
        { to: '/admin/products',          label: t('navFoods'),       icon: FiPackage  },
        { to: '/admin/products/import',   label: t('navCsvImport'),   icon: FiPackage  },
        { to: '/admin/sizes',             label: t('navSizes'),       icon: FiSliders  },
        { to: '/admin/combos',            label: t('navCombos'),      icon: FiLayers   },
        { to: '/admin/promotional-prices',label: t('navPromoPrice'),  icon: FiPercent  },
      ],
    },
    {
      label: t('navOperations'),
      icon: FiShoppingBag,
      children: [
        { to: '/admin/orders',          label: t('navDeliveries'), icon: FiShoppingBag },
        { to: '/admin/deliveries',      label: t('navShipments'),  icon: FiTruck, end: true },
        { to: '/admin/deliveries/cod',  label: t('navCodReconciliation'), icon: FiDollarSign },
        { to: '/admin/return-requests', label: t('navReturns'),    icon: FiRotateCcw   },
        { to: '/admin/feedback',       label: t('navFeedback'),   icon: FiMessageSquare },
        { to: '/admin/support-chat',    label: t('navSupportChat'), icon: FiMessageSquare },
      ],
    },
    {
      label: t('navBusiness'),
      icon: FiMapPin,
      children: [
        { to: '/admin/stores',       label: t('navBranches'),   icon: FiMapPin   },
        { to: '/admin/inventory',    label: t('navInventory'),  icon: FiArchive  },
        { to: '/admin/coupons',      label: t('navCoupons'),    icon: FiTag      },
        { to: '/admin/flash-sales',  label: t('navFlashSales'), icon: FiPercent  },
        { to: '/admin/popups',      label: t('navPopups'),     icon: FiImage    },
      ],
    },
    {
      label: t('navLoyalty'),
      icon: FiAward,
      // Nhóm theo luồng nghiệp vụ: chương trình trước, phát hành sau, cấu hình cuối.
      children: [
        { to: '/admin/loyalty/check-in',   label: t('navLoyaltyCheckIn'),    icon: FiCalendar },
        { to: '/admin/loyalty/spin',       label: t('navLoyaltySpin'),       icon: FiZap      },
        { to: '/admin/loyalty/membership', label: t('navLoyaltyMembership'), icon: FiAward    },
        { to: '/admin/loyalty/vouchers',   label: t('navLoyaltyVouchers'),   icon: FiTag      },
        { to: '/admin/loyalty/settings',   label: t('navLoyaltySettings'),   icon: FiSettings },
      ],
    },
    { to: '/admin/users', label: t('manageUsers'), icon: FiUsers },
    { to: '/admin/settings', label: t('navSettings'), icon: FiSettings },
    { to: '/admin/health', label: t('healthNavItem'), icon: FiActivity },
  ];

  return (
    <div className="flex flex-col h-full bg-gray-900 text-white">
      <div className="px-5 py-4 border-b border-gray-700/60">
        <p className="text-lg font-bold text-white">SmartShop</p>
        <span className="inline-block mt-1 text-[10px] font-semibold tracking-widest uppercase bg-rose-600 text-white px-2 py-0.5 rounded">
          Admin
        </span>
      </div>

      <nav className="flex-1 py-3 px-2 space-y-0.5 overflow-y-auto">
        {NAV_ITEMS.map((item, i) =>
          isGroup(item) ? (
            <NavGroupItem key={i} group={item} onClose={onClose} />
          ) : (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={onClose}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-rose-600 text-white'
                    : 'text-gray-400 hover:bg-gray-800 hover:text-white'
                }`
              }
            >
              <item.icon size={16} />
              {item.label}
            </NavLink>
          )
        )}
      </nav>

      <div className="px-4 py-4 border-t border-gray-700/60 space-y-3">
        <Link
          to="/products"
          className="flex items-center gap-2 text-xs text-gray-400 hover:text-white"
        >
          <FiExternalLink size={13} /> {t('backToShop')}
        </Link>
        <div className="flex items-center justify-between">
          <div className="min-w-0">
            <p className="text-[11px] text-gray-500">{t('loggedInAs')}</p>
            <p className="text-xs font-medium text-gray-300 truncate">{user?.email}</p>
          </div>
          <button
            onClick={handleLogout}
            title={t('logout')}
            className="text-red-400 hover:text-red-300 ml-2 shrink-0"
          >
            <FiLogOut size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}

export default function AdminLayout({ children, title, subtitle, headerActions, mobileHeaderActions, mobileRefresh }: AdminLayoutProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { t } = useTranslation('admin');
  // Remount ở cấp route (xem router RootLayout) → trang tải lại dữ liệu, không F5.
  const triggerRefresh = useAdminRefreshStore((s) => s.triggerRefresh);

  return (
    <div className="flex h-screen bg-slate-50/80 overflow-hidden">
      <aside className="hidden md:flex flex-col w-56 shrink-0">
        <SidebarContent />
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 md:hidden">
          <div
            className="absolute inset-0 bg-black/50"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="absolute left-0 top-0 h-full w-56 z-50">
            <SidebarContent onClose={() => setMobileOpen(false)} />
          </aside>
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <header className="bg-white border-b px-3 py-2.5 sm:px-4 sm:py-3 shrink-0">
          <div className="flex items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              aria-label={t('menu')}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 md:hidden"
              onClick={() => setMobileOpen(true)}
            >
              <FiMenu size={20} />
            </button>
            <div className="min-w-0 flex-1">
              <h1 className="truncate text-lg font-bold text-gray-900 sm:text-xl">
                {title}
              </h1>
              {subtitle && (
                <p className="mt-0.5 hidden truncate text-xs text-slate-500 sm:block">
                  {subtitle}
                </p>
              )}
            </div>
            <div className="hidden md:block">
              {headerActions ?? (
                <button
                  type="button"
                  onClick={triggerRefresh}
                  title={t('refresh')}
                  aria-label={t('refresh')}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm font-semibold text-gray-600 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                >
                  <FiRefreshCw size={14} aria-hidden />
                  <span className="hidden sm:inline">{t('refresh')}</span>
                </button>
              )}
            </div>
            {mobileRefresh ? (
              <div className="md:hidden">{mobileRefresh}</div>
            ) : (
              !headerActions && (
                <button
                  type="button"
                  onClick={triggerRefresh}
                  title={t('refresh')}
                  aria-label={t('refresh')}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-gray-200 bg-white text-gray-600 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 md:hidden"
                >
                  <FiRefreshCw size={16} aria-hidden />
                </button>
              )
            )}
          </div>
          {mobileHeaderActions && (
            <div className="mt-3 md:hidden">{mobileHeaderActions}</div>
          )}
        </header>

        <main className="flex-1 overflow-y-auto p-3 sm:p-4 md:p-6">
          {children}
        </main>
      </div>
    </div>
  );
}
