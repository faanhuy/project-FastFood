import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import {
  FiArrowRight,
  FiCalendar,
  FiCheckCircle,
  FiClock,
  FiCreditCard,
  FiMapPin,
  FiPackage,
  FiRefreshCw,
  FiRotateCcw,
  FiShoppingBag,
} from 'react-icons/fi';
import { orderService } from '../services/orderService';
import { paymentService } from '../services/paymentService';
import { cartService } from '../services/cartService';
import type { OrderDto, PaymentStatus } from '../types/order';
import { getOrderStatusInfo } from '../types/order';
import { formatPrice, formatDate } from '../utils/formatters';
import { getApiError } from '../utils/errorHandler';
import { getImageUrl } from '../utils/imageUrl';
import Pagination from '../components/common/Pagination';
import { PageLoading } from '../components/ui';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';

const paymentStatusStyles: Record<PaymentStatus, { className: string }> = {
  Pending: {
    className: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  Paid: {
    className: 'bg-green-50 text-green-700 border-green-200',
  },
  Failed: {
    className: 'bg-red-50 text-red-700 border-red-200',
  },
  Refunded: {
    className: 'bg-gray-100 text-gray-700 border-gray-200',
  },
};

const getDisplayAddress = (order: OrderDto, t: (key: string) => string) => {
  if (order.shippingWardName || order.shippingProvinceName) {
    return [order.shippingWardName, order.shippingProvinceName].filter(Boolean).join(', ');
  }

  return order.shippingAddress || t('noShippingAddress');
};

const getPaymentLabel = (t: (key: string) => string, order: OrderDto) => {
  if (!order.paymentMethod) return t('notSelected');
  const map: Record<string, string> = {
    COD: t('paymentMethodCOD'),
    VNPay: t('paymentMethodVNPay'),
    BankTransfer: t('paymentMethodBankTransfer'),
  };
  return map[order.paymentMethod] ?? order.paymentMethod;
};

const canRetryPayment = (order: OrderDto) =>
  order.paymentMethod === 'VNPay' &&
  (order.paymentStatus === 'Pending' || order.paymentStatus === 'Failed') &&
  order.status !== 'Cancelled';

// Tab "Đang xử lý" dùng activeOnly; các tab còn lại lọc đúng 1 trạng thái
// (giá trị khớp enum OrderStatus của backend).
const ORDER_TABS = [
  { key: 'all', label: 'tabAll' },
  { key: 'active', label: 'tabActive' },
  { key: 'Delivered', label: 'tabDelivered' },
  { key: 'Cancelled', label: 'tabCancelled' },
  { key: 'Returned', label: 'tabReturned' },
  { key: 'Refunded', label: 'tabRefunded' },
] as const;

type OrderTab = (typeof ORDER_TABS)[number]['key'];

const ORDER_STATUS_BY_TAB: Partial<Record<OrderTab, number>> = {
  Delivered: 5,
  Cancelled: 6,
  Refunded: 7,
  Returned: 8,
};

export default function OrderHistoryPage() {
  const { t } = useTranslation('order');
  const { t: tCommon } = useTranslation('common');
  const { t: tToast } = useTranslation('toast');
  const { t: tCart } = useTranslation('cart');
  const [orders, setOrders] = useState<OrderDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [retryingOrderId, setRetryingOrderId] = useState<string | null>(null);
  const [reorderingId, setReorderingId] = useState<string | null>(null);
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  // Tab nằm trên URL để F5 / chia sẻ link giữ đúng bộ lọc.
  const rawTab = searchParams.get('tab');
  const tab: OrderTab = ORDER_TABS.some((item) => item.key === rawTab)
    ? (rawTab as OrderTab)
    : 'all';

  const handleTabChange = (next: OrderTab) => {
    const params = new URLSearchParams(searchParams);
    if (next === 'all') params.delete('tab');
    else params.set('tab', next);
    setSearchParams(params, { replace: true });
    setPage(1);
  };

  const stats = useMemo(() => {
    const activeOrders = orders.filter((order) => !['Delivered', 'Cancelled', 'Refunded', 'Returned'].includes(order.status)).length;
    const deliveredOrders = orders.filter((order) => order.status === 'Delivered').length;

    return {
      activeOrders,
      deliveredOrders,
      totalAmount: orders.reduce((sum, order) => sum + order.totalAmount, 0),
    };
  }, [orders]);

  const handleRetryPayment = async (e: React.MouseEvent, orderId: string) => {
    e.stopPropagation();
    setRetryingOrderId(orderId);
    try {
      const url = await paymentService.createVNPayUrl(orderId);
      window.location.href = url;
    } catch (err) {
      toast.error(getApiError(err, tToast('paymentLinkFailed')));
    } finally {
      setRetryingOrderId(null);
    }
  };

  const handleReorder = async (e: React.MouseEvent, orderId: string) => {
    e.stopPropagation();
    setReorderingId(orderId);
    try {
      await cartService.addFromOrder(orderId);
      toast.success(tCart('reorderSuccess'));
      navigate('/cart');
    } catch (err) {
      toast.error(getApiError(err, tToast('loadFailed')));
    } finally {
      setReorderingId(null);
    }
  };

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const result = await orderService.getMyOrders(page, 10, {
          status: ORDER_STATUS_BY_TAB[tab],
          activeOnly: tab === 'active',
        });
        setOrders(result.items);
        setTotalPages(result.totalPages);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [page, tab]);

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6 lg:py-8">
        <section className="mb-6 overflow-hidden rounded-2xl border border-rose-100 bg-white shadow-sm">
          <div className="border-b border-rose-100 bg-rose-50/70 px-5 py-5 sm:px-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="mb-1 text-sm font-medium text-rose-600">{t('trackingHeader')}</p>
                <h1 className="text-2xl font-bold text-gray-900 sm:text-3xl">{t('myOrders')}</h1>
                <p className="mt-2 max-w-2xl text-sm text-gray-600">
                  {t('orderTrackingDesc')}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => navigate('/orders/return-requests')}
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-gray-300 px-4 text-sm font-semibold text-gray-700 shadow-sm transition-colors hover:bg-gray-50"
                >
                  <FiRotateCcw size={17} />
                  {t('returnRequest')}
                </button>
                <button
                  onClick={() => navigate('/products')}
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-rose-700"
                >
                  <FiShoppingBag size={17} />
                  {t('placeNewOrder')}
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 divide-y divide-gray-100 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            <div className="flex items-center gap-3 px-5 py-4 sm:px-6">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                <FiClock size={20} />
              </div>
              <div>
                <p className="text-xs font-medium uppercase text-gray-400">{t('statProcessing')}</p>
                <p className="text-lg font-bold text-gray-900">{stats.activeOrders}</p>
              </div>
            </div>
            <div className="flex items-center gap-3 px-5 py-4 sm:px-6">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-green-50 text-green-600">
                <FiCheckCircle size={20} />
              </div>
              <div>
                <p className="text-xs font-medium uppercase text-gray-400">{t('statDelivered')}</p>
                <p className="text-lg font-bold text-gray-900">{stats.deliveredOrders}</p>
              </div>
            </div>
            <div className="flex items-center gap-3 px-5 py-4 sm:px-6">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
                <FiCreditCard size={20} />
              </div>
              <div>
                <p className="text-xs font-medium uppercase text-gray-400">{t('statCurrentPage')}</p>
                <p className="text-lg font-bold text-gray-900">{formatPrice(stats.totalAmount)}</p>
              </div>
            </div>
          </div>
        </section>

        <div className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
          {ORDER_TABS.map((item) => (
            <button
              key={item.key}
              onClick={() => handleTabChange(item.key)}
              aria-pressed={tab === item.key}
              className={`min-h-9 shrink-0 rounded-full px-4 text-sm font-medium transition-colors ${
                tab === item.key
                  ? 'bg-rose-600 text-white shadow-sm'
                  : 'border border-gray-200 bg-white text-gray-600 hover:bg-gray-100'
              }`}
            >
              {t(item.label)}
            </button>
          ))}
        </div>

        {loading ? (
          <PageLoading label={tCommon('loading')} />
        ) : orders.length === 0 ? (
          <section className="rounded-2xl border border-dashed border-rose-200 bg-white px-6 py-14 text-center shadow-sm">
            <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
              <FiPackage size={30} />
            </div>
            <h2 className="text-xl font-bold text-gray-900">
              {tab === 'all' ? t('noOrders') : t('filterEmpty')}
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-gray-500">
              {t('orderHistoryDesc')}
            </p>
            <button
              onClick={() => navigate('/products')}
              className="mt-6 inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-rose-600 px-5 text-sm font-semibold text-white transition-colors hover:bg-rose-700"
            >
              <FiShoppingBag size={17} />
              {t('orderNow')}
            </button>
          </section>
        ) : (
          <>
            <div className="space-y-4">
              {orders.map((order) => {
                const statusInfo = getOrderStatusInfo(order.status);
                const previewItems = order.items.slice(0, 4);
                const paymentInfo = order.paymentStatus ? paymentStatusStyles[order.paymentStatus] : null;

                return (
                  <article
                    key={order.id}
                    onClick={() => navigate(`/orders/${order.id}`)}
                    className="group cursor-pointer overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm transition-all hover:-translate-y-0.5 hover:border-rose-200 hover:shadow-md"
                  >
                    <div className="flex flex-col gap-4 border-b border-gray-100 px-5 py-4 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <div className="mb-2 flex flex-wrap items-center gap-2">
                          <span className="font-mono text-sm font-semibold text-gray-900">
                            #{order.id.slice(0, 8).toUpperCase()}
                          </span>
                          <span className={`rounded-full px-3 py-1 text-xs font-semibold ${statusInfo?.color ?? 'bg-gray-100 text-gray-700'}`}>
                            {statusInfo?.label ?? order.status}
                          </span>
                          {paymentInfo && (
                            <span className={`rounded-full border px-3 py-1 text-xs font-semibold ${paymentInfo.className}`}>
                              {t(`paymentStatus_${order.paymentStatus}`)}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-gray-500">
                          <span className="inline-flex items-center gap-1.5">
                            <FiCalendar size={15} />
                            {formatDate(order.createdAt)}
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <FiPackage size={15} />
                            {t('itemCount', { count: order.items.length })}
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <FiCreditCard size={15} />
                            {getPaymentLabel(t, order)}
                          </span>
                        </div>
                      </div>

                      <div className="text-left sm:text-right">
                        <p className="text-xs font-medium uppercase text-gray-400">{t('totalAmount')}</p>
                        <p className="text-xl font-bold text-rose-700">{formatPrice(order.totalAmount)}</p>
                      </div>
                    </div>

                    <div className="px-5 py-4">
                      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                        <div className="min-w-0 flex-1">
                          <div className="mb-3 flex items-center gap-2 overflow-hidden">
                            {previewItems.map((item) => (
                              <div
                                key={`${order.id}-${item.productId}`}
                                className="h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-gray-100 bg-gray-100"
                                title={item.productName}
                              >
                                {item.productImageUrl ? (
                                  <img
                                    src={getImageUrl(item.productImageUrl)}
                                    alt={item.productName}
                                    className="h-full w-full object-cover"
                                  />
                                ) : (
                                  <div className="flex h-full w-full items-center justify-center text-2xl">🍽️</div>
                                )}
                              </div>
                            ))}
                            {order.items.length > previewItems.length && (
                              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-dashed border-gray-200 bg-gray-50 text-sm font-semibold text-gray-500">
                                +{order.items.length - previewItems.length}
                              </span>
                            )}
                          </div>
                          <p className="flex items-start gap-2 text-sm text-gray-500">
                            <FiMapPin className="mt-0.5 shrink-0 text-rose-500" size={16} />
                            <span className="line-clamp-2">{getDisplayAddress(order, t)}</span>
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 lg:justify-end">
                          {canRetryPayment(order) && (
                            <button
                              onClick={(e) => handleRetryPayment(e, order.id)}
                              disabled={retryingOrderId === order.id}
                              className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 text-sm font-semibold text-white transition-colors hover:bg-amber-600 disabled:opacity-60"
                            >
                              <FiRefreshCw className={retryingOrderId === order.id ? 'animate-spin' : ''} size={16} />
                              {retryingOrderId === order.id ? tCommon('processing') : t('retryPayment')}
                            </button>
                          )}
                          <button
                            onClick={(e) => handleReorder(e, order.id)}
                            disabled={reorderingId === order.id}
                            className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 text-sm font-semibold text-rose-700 transition-colors hover:bg-rose-100 disabled:opacity-60"
                          >
                            <FiRotateCcw className={reorderingId === order.id ? 'animate-spin' : ''} size={16} />
                            {reorderingId === order.id ? tCommon('processing') : tCart('reorder')}
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              navigate(`/orders/${order.id}`);
                            }}
                            className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-gray-200 px-4 text-sm font-semibold text-gray-700 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
                          >
                            {tCommon('detail')}
                            <FiArrowRight className="transition-transform group-hover:translate-x-0.5" size={16} />
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>

            <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
          </>
        )}
      </main>
      <Footer />
    </div>
  );
}
