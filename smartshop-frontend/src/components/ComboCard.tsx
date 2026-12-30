import { useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import { FiShoppingBag } from 'react-icons/fi';
import type { CatalogItemDto } from '../types/catalog';
import { formatPrice } from '../utils/formatters';
import { getImageUrl } from '../utils/imageUrl';
import { isCutoutImage } from '../config/site';
import { cartService } from '../services/cartService';
import { getApiError } from '../utils/errorHandler';
import { useTiltCard } from '../hooks/useTiltCard';
import { Badge, Button } from './ui';

interface ComboCardProps {
  combo: CatalogItemDto;
}

export default function ComboCard({ combo }: ComboCardProps) {
  const { t } = useTranslation(['product', 'toast']);
  const [adding, setAdding] = useState(false);
  const tilt = useTiltCard<HTMLAnchorElement>();
  const cutout = isCutoutImage(combo.imageUrl);

  const handleAddToCart = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setAdding(true);
    try {
      await cartService.addComboToCart(combo.id, 1);
      toast.success(t('toast:comboAddedToCart', { name: combo.name }));
    } catch (err) {
      toast.error(getApiError(err, t('toast:comboAddFailed')));
    } finally {
      setAdding(false);
    }
  };

  const discountPercent =
    combo.originalPrice && combo.originalPrice > combo.price
      ? Math.round(((combo.originalPrice - combo.price) / combo.originalPrice) * 100)
      : null;

  const hasEndDate = combo.endsAt && new Date(combo.endsAt) > new Date();
  let endDateText = '';
  if (hasEndDate) {
    const endDate = new Date(combo.endsAt!);
    const today = new Date();
    const daysLeft = Math.ceil((endDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    if (daysLeft > 0) {
      endDateText = t('daysRemaining', { count: daysLeft });
    }
  }

  return (
    <Link
      to={`/combos/${combo.id}`}
      onPointerMove={tilt.onPointerMove}
      onPointerLeave={tilt.onPointerLeave}
      className="card-spotlight group relative flex h-full flex-col rounded-2xl border border-border bg-surface p-3 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:p-4"
    >
      <div className="relative mb-3 aspect-square overflow-hidden rounded-xl bg-[#fbf6f2] dark:bg-surface-sunken">
        {combo.imageUrl ? (
          <img src={getImageUrl(combo.imageUrl)} alt={combo.name} loading="lazy" decoding="async" className={`card-zoom-media h-full w-full transition-transform duration-[600ms] ease-out motion-reduce:transition-none ${cutout ? "object-contain p-4 drop-shadow-[0_18px_20px_rgba(28,25,23,0.18)]" : "object-cover"}`} />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-text-subtle/40">
            <FiShoppingBag size={40} aria-hidden="true" />
          </div>
        )}
        <div className="card-spotlight-glow pointer-events-none absolute inset-0 z-[1]" aria-hidden="true" />
        <div className="card-spotlight-shine pointer-events-none absolute inset-0 z-[2]" aria-hidden="true" />
        <div className="card-quick-peek pointer-events-none absolute inset-x-0 bottom-0 z-[3] bg-gradient-to-t from-black/55 via-black/20 to-transparent px-3 pb-3 pt-8">
          <p className="text-[11px] font-medium text-white/95">{t('quickView', { defaultValue: 'Xem nhanh' })}{combo.comboItemCount ? ` · ${t('itemCount', { count: combo.comboItemCount })}` : ''}</p>
        </div>
        {discountPercent && discountPercent > 0 && (
          <Badge variant="sale" size="sm" className="pointer-events-none absolute left-2 top-2 z-[5] font-bold">-{discountPercent}%</Badge>
        )}
        <Badge variant="accent" size="sm" className="pointer-events-none absolute right-2 top-2 z-[5] bg-amber-500 text-white">Combo</Badge>
      </div>

      <p className="line-clamp-2 min-h-[2.5rem] text-sm font-semibold text-text">{combo.name}</p>

      <div className="mt-2 flex flex-1 flex-col">
        <div className="flex items-baseline gap-2">
          <span className="text-base font-bold text-primary sm:text-lg">{formatPrice(combo.price)}</span>
          {combo.originalPrice && combo.originalPrice > combo.price && (
            <span className="text-xs text-text-subtle line-through">{formatPrice(combo.originalPrice)}</span>
          )}
        </div>
        <p className="mt-1.5 min-h-[1rem] text-xs text-text-muted">
          {combo.comboItemCount ? t('itemCount', { count: combo.comboItemCount }) : '\u00A0'}
        </p>
        {endDateText && <p className="mt-1 text-xs font-medium text-amber-700">{endDateText}</p>}
      </div>

      <div className="card-action relative z-[11] mt-auto pt-3" data-no-card-press>
        <Button type="button" variant="primary" size="sm" fullWidth onClick={handleAddToCart} loading={adding} disabled={adding}>
          {adding ? t('adding') : t('addToCart')}
        </Button>
      </div>
    </Link>
  );
}
