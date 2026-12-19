import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { FiCopy, FiTag } from 'react-icons/fi';
import { loyaltyService } from '../../services/loyaltyService';
import type { UserVoucherDto } from '../../types/loyalty';
import { getApiError } from '../../utils/errorHandler';
import { formatPrice } from '../../utils/formatters';

interface Props {
  /** Hiện nút "Dùng" để chọn voucher ở giỏ hàng/checkout. */
  selectable?: boolean;
  onSelect?: (voucher: UserVoucherDto) => void;
}

const STATUS_STYLE: Record<UserVoucherDto['status'], string> = {
  Available: 'bg-green-50 text-green-700 border-green-200',
  Used: 'bg-gray-100 text-gray-500 border-gray-200',
  Expired: 'bg-red-50 text-red-600 border-red-200',
};

// Voucher còn dùng được lên trước, voucher đã dùng/hết hạn xuống dưới.
const STATUS_ORDER: Record<UserVoucherDto['status'], number> = {
  Available: 0,
  Used: 1,
  Expired: 2,
};

export function VoucherWallet({ selectable = false, onSelect }: Props) {
  const { t } = useTranslation('loyalty');
  const [vouchers, setVouchers] = useState<UserVoucherDto[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    loyaltyService
      .getVouchers(1, 50)
      .then((result) => {
        if (!cancelled) setVouchers(result.items);
      })
      .catch((err) => {
        if (!cancelled) toast.error(getApiError(err, t('loadFailed')));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [t]);

  const copyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      toast.success(t('voucherCopied'));
    } catch {
      toast.error(t('copyFailed'));
    }
  };

  if (loading) {
    return (
      <div className="bg-white rounded-2xl shadow-sm p-6 animate-pulse">
        <div className="h-5 w-36 bg-gray-100 rounded" />
        <div className="mt-4 space-y-2">
          <div className="h-14 bg-gray-50 rounded-xl" />
          <div className="h-14 bg-gray-50 rounded-xl" />
        </div>
      </div>
    );
  }

  const sortedVouchers = [...vouchers].sort(
    (a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status]
  );

  return (
    <div className="bg-white rounded-2xl shadow-sm p-6">
      <h3 className="text-base font-semibold text-gray-800 flex items-center gap-2 mb-4">
        <FiTag className="text-rose-500" />
        {t('voucherTitle')}
      </h3>

      {vouchers.length === 0 ? (
        <p className="py-6 text-center text-sm text-gray-400">{t('voucherEmpty')}</p>
      ) : (
        <div className="space-y-3">
          {sortedVouchers.map((voucher) => {
            const canUse = voucher.status === 'Available';
            return (
              <div
                key={voucher.id}
                className="rounded-xl border border-dashed border-gray-200 bg-gray-50/60 p-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-gray-800">
                      {voucher.description || voucher.name}
                    </p>
                    <p className="mt-0.5 text-xs text-gray-500">
                      {voucher.discountType === 'Percentage'
                        ? t('voucherDiscountPercent', { value: voucher.discountValue })
                        : t('voucherDiscountFixed', { value: formatPrice(voucher.discountValue) })}
                      {voucher.maxDiscount
                        ? ` · ${t('voucherMaxDiscount', { value: formatPrice(voucher.maxDiscount) })}`
                        : ''}
                      {voucher.minOrderValue > 0
                        ? ` · ${t('voucherMinOrder', { value: formatPrice(voucher.minOrderValue) })}`
                        : ''}
                    </p>
                    <p className="mt-0.5 text-[11px] text-gray-400">
                      {t('voucherExpires', { date: new Date(voucher.expiresAt).toLocaleDateString() })}
                      {voucher.productId ? ` · ${t('voucherProductOnly')}` : ''}
                    </p>
                  </div>
                  <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${STATUS_STYLE[voucher.status]}`}>
                    {t(`voucherStatus${voucher.status}`)}
                  </span>
                </div>

                <div className="mt-2 flex items-center gap-2">
                  <code className="flex-1 truncate rounded-lg bg-white px-2 py-1 text-xs font-mono text-gray-700 border border-gray-200">
                    {voucher.code}
                  </code>
                  <button
                    type="button"
                    onClick={() => copyCode(voucher.code)}
                    className="rounded-lg border border-gray-200 bg-white p-1.5 text-gray-500 hover:text-rose-600"
                    title={t('voucherCopy')}
                  >
                    <FiCopy size={14} />
                  </button>
                  {selectable && canUse && (
                    <button
                      type="button"
                      onClick={() => onSelect?.(voucher)}
                      className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
                    >
                      {t('voucherUse')}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
