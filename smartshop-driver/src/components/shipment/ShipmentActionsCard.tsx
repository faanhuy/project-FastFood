import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import type { IconType } from 'react-icons';
import {
  FiCamera,
  FiCheckCircle,
  FiRotateCcw,
  FiTrash2,
  FiTruck,
  FiXCircle,
} from 'react-icons/fi';
import { deliveryService } from '../../services/deliveryService';
import type {
  ShipmentDetail,
  ShipmentStatus,
  UpdateShipmentStatusRequest,
} from '../../types/delivery';
import { offlineQueue } from '../../utils/offlineQueue';
import { getApiErrorMessage } from '../../utils/apiError';
import { formatPrice } from '../../utils/format';
import { MAX_DELIVERY_ATTEMPTS } from '../../utils/shipmentFlow';
import { useConfirm } from '../../hooks/useConfirm';

interface ShipmentActionsCardProps {
  shipment: ShipmentDetail;
  onUpdated: (shipment: ShipmentDetail) => void;
}

interface ActionDef {
  status: ShipmentStatus;
  label: string;
  className: string;
  icon: IconType;
}

export default function ShipmentActionsCard({ shipment, onUpdated }: ShipmentActionsCardProps) {
  const { t } = useTranslation('driver');
  const { confirm, confirmDialog } = useConfirm();

  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [cod, setCod] = useState(String(shipment.codExpected));
  const [proof, setProof] = useState<File | null>(null);
  const [proofPreview, setProofPreview] = useState<string | null>(null);

  // Tạo/revoke object URL ngay tại thao tác chọn ảnh (không setState trong effect).
  const changeProof = (file: File | null) => {
    setProofPreview((previous) => {
      if (previous) URL.revokeObjectURL(previous);
      return file ? URL.createObjectURL(file) : null;
    });
    setProof(file);
  };

  useEffect(
    () => () => {
      if (proofPreview) URL.revokeObjectURL(proofPreview);
    },
    [proofPreview]
  );

  // Nút khả dụng bám đúng state machine của backend (Shipment.EnsureTransitionAllowed).
  const actions: ActionDef[] = [];
  if (shipment.status === 'Assigned') {
    actions.push({
      status: 'PickedUp',
      label: t('actionPickUp'),
      className: 'bg-primary text-on-primary',
      icon: FiCheckCircle,
    });
  }
  if (shipment.status === 'PickedUp') {
    actions.push({
      status: 'OutForDelivery',
      label: t('actionStartDelivery'),
      className: 'bg-primary text-on-primary',
      icon: FiTruck,
    });
    actions.push({
      status: 'ReturnedToStore',
      label: t('actionReturn'),
      className: 'bg-surface text-text ring-1 ring-border',
      icon: FiRotateCcw,
    });
  }
  if (shipment.status === 'OutForDelivery') {
    actions.push({
      status: 'Delivered',
      label: t('actionDelivered'),
      className: 'bg-green-600 text-white',
      icon: FiCheckCircle,
    });
    actions.push({
      status: 'Failed',
      label: t('actionFailed'),
      className: 'bg-red-50 text-red-600 ring-1 ring-red-200',
      icon: FiXCircle,
    });
  }
  if (shipment.status === 'Failed') {
    if (shipment.attemptCount < MAX_DELIVERY_ATTEMPTS) {
      actions.push({
        status: 'OutForDelivery',
        label: t('actionRetry'),
        className: 'bg-primary text-on-primary',
        icon: FiRotateCcw,
      });
    } else {
      actions.push({
        status: 'ReturnedToStore',
        label: t('actionReturn'),
        className: 'bg-surface text-text ring-1 ring-border',
        icon: FiRotateCcw,
      });
    }
  }

  const canDeliver = actions.some((a) => a.status === 'Delivered');
  const canFail = actions.some((a) => a.status === 'Failed');
  const canReturn = actions.some((a) => a.status === 'ReturnedToStore');
  const showNote = canFail || canReturn;

  // COD: backend chỉ chặn thu vượt quá COD phải thu; thu thiếu vẫn cho nhưng phải xác nhận.
  const codNumber = Number(cod);
  const codValid = cod.trim() !== '' && !Number.isNaN(codNumber) && codNumber >= 0;
  const codDiff = codValid ? codNumber - shipment.codExpected : 0;

  const perform = async (next: ShipmentStatus) => {
    if (busy) return;

    if (next === 'Failed' && !note.trim()) {
      toast.error(t('actionFailureReasonRequired'));
      return;
    }
    if (next === 'Delivered') {
      if (!codValid) {
        toast.error(t('actionCodInvalid'));
        return;
      }
      if (codNumber > shipment.codExpected) {
        toast.error(t('actionCodExceeds'));
        return;
      }
      if (codNumber < shipment.codExpected) {
        const ok = await confirm({
          title: t('actionDelivered'),
          message: t('actionCodShortConfirm', {
            amount: formatPrice(shipment.codExpected - codNumber),
          }),
          confirmLabel: t('actionDelivered'),
          variant: 'warning',
        });
        if (!ok) return;
      }
    }
    if (next === 'ReturnedToStore') {
      const ok = await confirm({
        title: t('actionReturn'),
        message: t('actionReturnConfirm'),
        confirmLabel: t('actionReturn'),
        variant: 'danger',
      });
      if (!ok) return;
    }

    setBusy(true);
    // Chỉ set ngay trước khi gọi PATCH: nếu upload proof lỗi thì không đưa vào queue thiếu ảnh.
    let queuedPayload: UpdateShipmentStatusRequest | null = null;
    try {
      let proofImageUrl: string | undefined;
      if (next === 'Delivered' && proof) {
        proofImageUrl = await deliveryService.uploadProof(proof);
      }

      queuedPayload = {
        status: next,
        note: note.trim() || undefined,
        proofImageUrl,
        codCollected: next === 'Delivered' ? Number(cod) : undefined,
        clientEventId: crypto.randomUUID(),
      };

      const updated = await deliveryService.updateShipmentStatus(shipment.id, queuedPayload);

      onUpdated(updated);
      setNote('');
      changeProof(null);
      setCod(String(updated.codExpected));
      toast.success(t('actionSuccess'));
    } catch (err) {
      const httpStatus = (err as { response?: { status?: number } }).response?.status;
      if (!httpStatus && queuedPayload) {
        // Mất mạng: giữ thao tác lại, useOfflineQueueFlush sẽ gửi lại khi có mạng.
        offlineQueue.enqueue({
          clientEventId: queuedPayload.clientEventId!,
          shipmentId: shipment.id,
          payload: queuedPayload,
        });
        toast(t('actionQueuedOffline'));
      } else {
        toast.error(getApiErrorMessage(err, t('actionUpdateFailed')));
      }
    } finally {
      setBusy(false);
    }
  };

  if (actions.length === 0) return null;

  return (
    <div className="space-y-3 rounded-2xl bg-white p-4 shadow-card ring-1 ring-border">
      <div className="flex items-center justify-between">
        <p className="text-sm font-semibold text-text">{t('actionsTitle')}</p>
        <span className="flex items-center gap-1.5 text-[11px] text-text-muted">
          <span className="flex gap-1">
            {Array.from({ length: MAX_DELIVERY_ATTEMPTS }).map((_, i) => (
              <span
                key={i}
                className={`size-2 rounded-full ${
                  i < shipment.attemptCount ? 'bg-red-500' : 'bg-border'
                }`}
              />
            ))}
          </span>
          {t('actionAttempts', { count: shipment.attemptCount, max: MAX_DELIVERY_ATTEMPTS })}
        </span>
      </div>

      {canDeliver && (
        <>
          <label className="block">
            <span className="mb-1 flex items-center justify-between gap-2 text-xs text-text-muted">
              {t('actionCodCollected')}
              <button
                type="button"
                onClick={() => setCod(String(shipment.codExpected))}
                className="rounded-full bg-primary-soft px-2 py-0.5 text-[11px] font-semibold text-primary ring-1 ring-primary/20"
              >
                {t('actionCodExact')}
              </button>
            </span>
            <input
              type="number"
              min={0}
              inputMode="numeric"
              value={cod}
              onChange={(e) => setCod(e.target.value)}
              className="w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-sm outline-none focus:border-primary"
            />
            {codValid && (
              <span
                className={`mt-1 block text-xs font-medium ${
                  codDiff === 0
                    ? 'text-green-600'
                    : codDiff < 0
                      ? 'text-amber-600'
                      : 'text-red-600'
                }`}
              >
                {codDiff === 0
                  ? t('codMatched')
                  : codDiff < 0
                    ? t('codShortageAmount', { amount: formatPrice(-codDiff) })
                    : t('codExcessAmount', { amount: formatPrice(codDiff) })}
              </span>
            )}
          </label>

          <div>
            <span className="mb-1 block text-xs text-text-muted">{t('actionProof')}</span>
            {proof && proofPreview ? (
              <div className="relative overflow-hidden rounded-xl border border-border">
                <img src={proofPreview} alt="" className="h-36 w-full object-cover" />
                <button
                  type="button"
                  onClick={() => changeProof(null)}
                  className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-black/60 px-2.5 py-1 text-[11px] font-medium text-white"
                >
                  <FiTrash2 size={12} aria-hidden /> {t('actionProofRemove')}
                </button>
              </div>
            ) : (
              <label className="flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-surface text-sm font-medium text-text-muted active:bg-surface-muted">
                <FiCamera aria-hidden /> {t('actionProofChoose')}
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={(e) => changeProof(e.target.files?.[0] ?? null)}
                  className="sr-only"
                />
              </label>
            )}
          </div>
        </>
      )}

      {showNote && (
        <label className="block">
          <span className="mb-1 flex items-center justify-between text-xs text-text-muted">
            <span>
              {t('actionNote')}
              {canFail ? ` (${t('actionFailureReasonRequired')})` : ''}
            </span>
            <span>{note.length}/500</span>
          </span>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={2}
            maxLength={500}
            placeholder={t('actionNotePlaceholder')}
            className="w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-sm outline-none focus:border-primary"
          />
        </label>
      )}

      <div className="grid grid-cols-1 gap-2">
        {actions.map((action) => {
          const Icon = action.icon;
          return (
            <button
              key={action.status}
              type="button"
              disabled={busy || (action.status === 'Delivered' && (!codValid || codDiff > 0))}
              onClick={() => void perform(action.status)}
              className={`flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-opacity disabled:opacity-60 ${action.className}`}
            >
              <Icon size={16} aria-hidden />
              {action.label}
            </button>
          );
        })}
      </div>

      {confirmDialog}
    </div>
  );
}
