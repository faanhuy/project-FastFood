import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import { deliveryService } from '../services/deliveryService';
import type { ShipmentListItem, ShipmentStatus } from '../types/delivery';
import { getApiErrorMessage } from '../utils/apiError';

interface UseShipmentListOptions {
  status?: ShipmentStatus | '';
  active?: boolean;
  page?: number;
  pageSize?: number;
}

interface UseShipmentListResult {
  items: ShipmentListItem[];
  totalCount: number;
  loading: boolean;
  error: boolean;
  refresh: () => void;
}

/**
 * Tải danh sách vận đơn của tài xế: loading/error/cancel + nút refresh dùng chung
 * cho trang danh sách và trang COD thay vì lặp useEffect ở từng page.
 */
export function useShipmentList({
  status = '',
  active = false,
  page = 1,
  pageSize = 20,
}: UseShipmentListOptions = {}): UseShipmentListResult {
  const { t } = useTranslation('driver');
  const [items, setItems] = useState<ShipmentListItem[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;

    const run = async () => {
      setLoading(true);
      setError(false);
      try {
        const result = await deliveryService.getMyShipments({ status, active, page, pageSize });
        if (cancelled) return;
        setItems(result.items);
        setTotalCount(result.totalCount);
      } catch (err) {
        if (cancelled) return;
        toast.error(getApiErrorMessage(err, t('loadFailed')));
        setItems([]);
        setTotalCount(0);
        setError(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [status, active, page, pageSize, t, reloadKey]);

  const refresh = useCallback(() => setReloadKey((key) => key + 1), []);

  return { items, totalCount, loading, error, refresh };
}
