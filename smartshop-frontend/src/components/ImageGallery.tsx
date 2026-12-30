import { useState, useMemo, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { ProductImageDto } from '../types/product';
import { getImageUrl } from '../utils/imageUrl';

interface ImageGalleryProps {
  images: ProductImageDto[];
  productName: string;
  /** Badge giảm giá / nhãn combo đặt góc trên ảnh chính */
  badge?: ReactNode;
}

export default function ImageGallery({ images, productName, badge }: ImageGalleryProps) {
  const { t } = useTranslation('product');

  const primaryImage = useMemo(
    () => images.find((img) => img.isPrimary) ?? images[0],
    [images]
  );

  const [selectedImage, setSelectedImage] = useState<ProductImageDto | null>(primaryImage ?? null);

  if (images.length === 0) {
    return (
      <div className="w-full bg-[#fbf6f2] dark:bg-surface-sunken rounded-2xl flex items-center justify-center aspect-square">
        <span className="text-text-subtle text-sm">{t('noImages')}</span>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Ảnh chính */}
      <div className="group relative w-full bg-[#fbf6f2] dark:bg-surface-sunken rounded-2xl overflow-hidden flex items-center justify-center aspect-square ring-1 ring-border/60">
        {selectedImage ? (
          <img
            src={getImageUrl(selectedImage.imageUrl)}
            alt={productName}
            className="w-full h-full object-contain transition-transform duration-300 ease-out group-hover:scale-[1.03]"
          />
        ) : (
          <span className="text-text-subtle text-sm">{t('noImages')}</span>
        )}
        {/* Sheen nhẹ khi hover */}
        <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(115deg,transparent_20%,rgba(255,255,255,0.45)_45%,transparent_70%)] opacity-0 transition-opacity duration-300 ease-out group-hover:opacity-100" />
        {badge && <div className="absolute left-3 top-3 z-10 flex flex-wrap gap-1.5">{badge}</div>}
      </div>

      {/* Dải thumbnail */}
      {images.length > 1 && (
        <div className="grid grid-cols-5 gap-2">
          {images.map((img, index) => (
            <button
              key={img.id}
              type="button"
              onClick={() => setSelectedImage(img)}
              className={`group relative aspect-square rounded-xl overflow-hidden border-2 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                selectedImage?.id === img.id
                  ? 'border-primary'
                  : 'border-transparent ring-1 ring-border hover:ring-primary/40'
              }`}
              aria-label={`${productName} — ${t('images')} ${index + 1}`}
              aria-pressed={selectedImage?.id === img.id}
            >
              <img src={getImageUrl(img.imageUrl)} alt="" className="w-full h-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]" />
              {img.isPrimary && (
                <span className="absolute bottom-0 inset-x-0 bg-primary/90 text-white text-[9px] font-semibold py-0.5 text-center">
                  {t('primaryBadge')}
                </span>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
