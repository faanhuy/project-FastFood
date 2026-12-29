import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import useEmblaCarousel from 'embla-carousel-react';
import { motion, useReducedMotion } from 'motion/react';
import toast from 'react-hot-toast';
import {
  FiArrowRight,
  FiChevronLeft,
  FiChevronRight,
  FiClock,
  FiShoppingBag,
  FiTruck,
  FiPhone,
  FiMapPin,
  FiAlertCircle,
  FiShoppingCart,
  FiX,
  FiPercent,
  FiGift,
  FiSearch,
} from 'react-icons/fi';
import { categoryService, productService } from '../services/productService';
import { cartService } from '../services/cartService';
import type { CategoryDto, ProductDto } from '../types/product';
import type { SizeWithPrice } from '../types/product';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import { Button, SkeletonProductCard } from '../components/ui';
import ProductCard from '../components/ProductCard';
import { CountdownTimer } from '../components/CountdownTimer';
import { useFlashSaleStore } from '../store/useFlashSaleStore';
import { useAuthStore } from '../store/authStore';
import { useStoreSelectionStore } from '../store/useStoreSelectionStore';
import { usePageMeta } from '../hooks/usePageMeta';
import { getCategoryIcon, siteConfig } from '../config/site';
import { getImageUrl } from '../utils/imageUrl';
import { formatPrice } from '../utils/formatters';
import { getProductPricing } from '../utils/productPricing';
import { getProductSocialProof } from '../utils/socialProof';
import {
  getStoreSchedule,
  isStoreOpenNow,
  formatStoreHours,
  getStoreAddress,
  getStoreArea,
} from '../utils/storeHours';

type Spotlight = {
  key: string;
  productId?: string;
  name: string;
  imageUrl: string | null;
  price: number;
  originalPrice?: number;
  discountPercent?: number;
  hasDifferentSizePrices?: boolean;
  href: string;
  badge: string;
  remainingSeconds?: number;
};

const HERO_BACKGROUNDS = ['/images/hero-bg.png', '/images/hero-bg-1.png', '/images/hero-bg-2.png'];

const CATEGORY_GRADIENTS = [
  'from-rose-100 via-rose-50 to-orange-50',
  'from-amber-100 via-orange-50 to-rose-50',
  'from-rose-50 via-orange-50 to-amber-100',
  'from-pink-100 via-rose-50 to-orange-50',
  'from-rose-100 via-pink-50 to-amber-50',
  'from-orange-100 via-rose-50 to-rose-100',
];

const getCategoryItemCount = (name: string) => {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) hash = (hash * 31 + name.charCodeAt(i)) | 0;
  return 6 + (Math.abs(hash) % 15);
};

export default function HomePage() {
  const { t } = useTranslation('common');
  const { t: tProduct } = useTranslation('product');
  const { t: tToast } = useTranslation('toast');
  const navigate = useNavigate();
  const reduceMotion = useReducedMotion();
  const {
    flashSaleMap,
    sales: flashSales,
    hasFetched: flashSalesFetched,
    isFetching: flashSalesFetching,
    fetchFailed: flashSalesFetchFailed,
    fetchIfStale,
  } = useFlashSaleStore();
  const flashSalesLoading = !flashSalesFetched || (flashSalesFetching && flashSales.length === 0);
  const flashSalesError = flashSalesFetchFailed && flashSales.length === 0;
  const { refreshCartCount } = useAuthStore();
  const { selectedStore, stores } = useStoreSelectionStore();
  usePageMeta({ title: t('heroTitle'), description: t('heroSubtitle') });

  const [categories, setCategories] = useState<CategoryDto[]>([]);
  const [featuredProducts, setFeaturedProducts] = useState<ProductDto[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [productsLoading, setProductsLoading] = useState(true);
  const [categoriesError, setCategoriesError] = useState(false);
  const [productsError, setProductsError] = useState(false);
  const [heroBg] = useState(() => HERO_BACKGROUNDS[Math.floor(Math.random() * HERO_BACKGROUNDS.length)]);
  const [addingId, setAddingId] = useState<string | null>(null);
  const [sizePickerProduct, setSizePickerProduct] = useState<ProductDto | null>(null);
  const [selectedSize, setSelectedSize] = useState<SizeWithPrice | null>(null);
  const [productFilter, setProductFilter] = useState<'all' | 'best' | 'sale' | 'combo'>('all');
  const [storeQuery, setStoreQuery] = useState('');
  const [storeArea, setStoreArea] = useState('');

  const loadCategories = useCallback(() => {
    setCategoriesLoading(true);
    setCategoriesError(false);
    categoryService
      .getCategories()
      .then(setCategories)
      .catch(() => {
        setCategories([]);
        setCategoriesError(true);
      })
      .finally(() => setCategoriesLoading(false));
  }, []);

  const loadProducts = useCallback(() => {
    setProductsLoading(true);
    setProductsError(false);
    productService
      .getProducts({ page: 1, pageSize: 8, sortBy: 0, storeId: selectedStore?.id })
      .then((res) => setFeaturedProducts(res.items))
      .catch(() => {
        setFeaturedProducts([]);
        setProductsError(true);
      })
      .finally(() => setProductsLoading(false));
  }, [selectedStore?.id]);

  useEffect(() => { loadCategories(); }, [loadCategories]);
  useEffect(() => { loadProducts(); }, [loadProducts]);
  useEffect(() => { fetchIfStale(); }, [fetchIfStale]);

  const spotlights = useMemo<Spotlight[]>(() => {
    const items: Spotlight[] = [];
    for (const sale of flashSales) {
      for (const item of sale.items) {
        if (!item.imageUrl) continue;
        items.push({
          key: `fs-${sale.id}-${item.productId}-${item.sizeId ?? 'base'}`,
          productId: item.productId,
          name: item.productName,
          imageUrl: item.imageUrl,
          price: item.salePrice,
          originalPrice: item.originalPrice,
          discountPercent: item.percentDiscount,
          href: '/flash-sales',
          badge: t('flashSaleBadge'),
          remainingSeconds: sale.remainingSeconds,
        });
      }
    }
    if (items.length === 0) {
      for (const p of featuredProducts) {
        if (!p.imageUrl) continue;
        items.push({
          key: `p-${p.id}`,
          productId: p.id,
          name: p.name,
          imageUrl: p.imageUrl,
          price: (() => { const pr = getProductPricing(p); return pr.displayPrice; })(),
          originalPrice: (() => { const pr = getProductPricing(p); return pr.strikePrice ?? undefined; })(),
          hasDifferentSizePrices: getProductPricing(p).hasDifferentSizePrices,
          href: `/products/${p.slug}`,
          badge: t('featuredBadge'),
        });
      }
    }
    return items.slice(0, siteConfig.hero.maxSpotlights);
  }, [flashSales, featuredProducts, t]);

  const activeStores = useMemo(
    () => stores.filter((s) => s.isActive !== false),
    [stores]
  );

  const storeAreas = useMemo(
    () => Array.from(new Set(activeStores.map(getStoreArea).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'vi')),
    [activeStores]
  );

  const filteredHomeStores = useMemo(() => {
    const q = storeQuery.trim().toLowerCase();
    return activeStores.filter((store) => {
      if (storeArea && getStoreArea(store) !== storeArea) return false;
      if (!q) return true;
      const haystack = `${store.name} ${getStoreAddress(store)} ${store.wardName ?? ''} ${store.provinceName ?? ''}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [activeStores, storeQuery, storeArea]);

  const filteredFeaturedProducts = useMemo(() => {
    const list = [...featuredProducts];
    if (productFilter === 'best') {
      return list.sort(
        (a, b) => getProductSocialProof(b.id).soldValue - getProductSocialProof(a.id).soldValue
      );
    }
    if (productFilter === 'sale') {
      return list.filter((p) => {
        const pricing = getProductPricing(p);
        return !!flashSaleMap[p.id] || (pricing.strikePrice != null && pricing.strikePrice > pricing.displayPrice);
      });
    }
    if (productFilter === 'combo') {
      return list.filter(
        (p) => p.name.toLowerCase().includes('combo') || p.sizeType === 'MealSize'
      );
    }
    return list;
  }, [featuredProducts, productFilter, flashSaleMap]);

  const [emblaRef, emblaApi] = useEmblaCarousel({ loop: true, align: 'start' });
  const [spotlightIndex, setSpotlightIndex] = useState(0);

  useEffect(() => {
    if (!emblaApi) return;
    const onSelect = () => setSpotlightIndex(emblaApi.selectedScrollSnap());
    emblaApi.on('select', onSelect);
    queueMicrotask(onSelect);
    return () => { emblaApi.off('select', onSelect); };
  }, [emblaApi]);

  useEffect(() => {
    if (!emblaApi || reduceMotion || spotlights.length <= 1) return;
    const id = window.setInterval(() => emblaApi.scrollNext(), 4200);
    return () => window.clearInterval(id);
  }, [emblaApi, reduceMotion, spotlights.length]);


  const handleQuickAdd = async (e: React.MouseEvent, product: ProductDto) => {
    e.preventDefault();
    e.stopPropagation();

    if (!useAuthStore.getState().isAuthenticated) {
      navigate('/login');
      return;
    }

    const pricing = getProductPricing(product);
    if (pricing.isMisconfiguredSizes) {
      toast.error(t('sizeUnavailable', { ns: 'product', defaultValue: 'Tạm chưa bán' }));
      return;
    }
    if (pricing.hasRealSizes) {
      setSelectedSize(null);
      setSizePickerProduct(product);
      return;
    }

    setAddingId(product.id);
    try {
      await cartService.addToCart(product.id, 1);
      refreshCartCount();
      toast.success(tToast('addedToCart', { name: product.name }));
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { errors?: string[] } } })?.response?.data?.errors?.[0];
      toast.error(msg ?? tToast('addToCartFailed'));
    } finally {
      setAddingId(null);
    }
  };

  const handleAddSelectedSize = async () => {
    if (!sizePickerProduct || !selectedSize) return;
    if (!useAuthStore.getState().isAuthenticated) {
      navigate('/login');
      return;
    }
    setAddingId(sizePickerProduct.id);
    try {
      await cartService.addToCart(sizePickerProduct.id, 1, selectedSize.id);
      refreshCartCount();
      toast.success(tToast('addedToCart', { name: `${sizePickerProduct.name} (${selectedSize.label})` }));
      setSizePickerProduct(null);
      setSelectedSize(null);
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { errors?: string[] } } })?.response?.data?.errors?.[0];
      toast.error(msg ?? tToast('addToCartFailed'));
    } finally {
      setAddingId(null);
    }
  };

  const sectionError = (message: string, onRetry: () => void) => (
    <div className="mt-8 flex flex-col items-center gap-3 rounded-2xl border border-danger/20 bg-danger-soft/40 px-6 py-8 text-center">
      <FiAlertCircle className="text-danger" size={28} aria-hidden="true" />
      <p className="text-sm text-text-muted">{message}</p>
      <Button variant="secondary" size="sm" onClick={onRetry}>{t('retry')}</Button>
    </div>
  );

  const fadeUp = (delay = 0) =>
    reduceMotion
      ? {}
      : {
          initial: { opacity: 0, y: 20 },
          animate: { opacity: 1, y: 0 },
          transition: { duration: 0.55, ease: [0.22, 1, 0.36, 1] as const, delay },
        };
  const reveal = fadeUp;


  return (
    <div className="min-h-screen flex flex-col bg-surface text-text">
      <Navbar />

      <main className="flex-1">
        {/* HERO */}
        <section className="hero-surface relative isolate scroll-mt-24 overflow-hidden border-b border-rose-100/70 text-text">
          <div className="pointer-events-none absolute inset-0" aria-hidden="true">
            <img src={heroBg} alt="" className="h-full w-full object-cover opacity-[0.14] blur-[1px] saturate-[0.9]" loading="eager" decoding="async" />
            <div className="absolute inset-0 bg-gradient-to-br from-[#FFF1F2]/90 via-[#FFF8F6]/80 to-[#FFF7ED]/90" />
          </div>
          <div className="dot-pattern pointer-events-none absolute inset-0 opacity-30" aria-hidden="true" />
          <div className="pointer-events-none absolute -right-16 -top-16 h-72 w-72 rounded-full bg-rose-200/40 blur-3xl" aria-hidden="true" />
          <div className="pointer-events-none absolute -left-10 bottom-0 h-64 w-64 rounded-full bg-amber-200/30 blur-3xl" aria-hidden="true" />

          <div className="relative mx-auto grid max-w-7xl gap-8 px-4 pb-10 pt-14 sm:pb-14 sm:pt-16 lg:grid-cols-2 lg:items-center lg:gap-10 lg:py-16">
            <div className="max-w-xl">
              <motion.p {...reveal(0)} className="inline-flex items-center gap-2 rounded-full border border-rose-200 bg-white/80 px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em] text-primary shadow-sm backdrop-blur">
                <span className="h-1.5 w-1.5 rounded-full bg-rose-500" aria-hidden="true" />
                {t('heroEyebrow', { defaultValue: 'Giao nhanh từ chi nhánh gần bạn' })}
              </motion.p>

              <motion.h1 {...reveal(0.06)} className="mt-5 text-4xl font-extrabold leading-[1.08] tracking-tight text-gray-900 sm:text-5xl lg:text-6xl">
                <span className="block">{t('heroTitleLine1', { defaultValue: 'Đặt món ngon,' })}</span>
                <span className="mt-1 block bg-gradient-to-r from-rose-600 via-rose-500 to-rose-400 bg-clip-text text-transparent">
                  {t('heroTitleLine2', { defaultValue: 'giao nhanh tận nơi' })}
                </span>
              </motion.h1>

              <motion.p {...reveal(0.12)} className="mt-5 max-w-lg text-base leading-relaxed text-text-muted sm:text-lg">
                {t('heroSubtitle', { defaultValue: 'Chọn món, đặt nhanh, theo dõi đơn dễ dàng. Thanh toán COD hoặc VNPay.' })}
              </motion.p>

              <motion.div {...reveal(0.18)} className="mt-7 flex flex-col gap-3 sm:flex-row sm:items-center">
                <Button variant="primary" size="lg" onClick={() => navigate('/products')} className="whitespace-nowrap">
                  <span className="inline-flex items-center gap-2 whitespace-nowrap">
                    {t(siteConfig.hero.primaryCtaKey, { defaultValue: 'Xem thực đơn' })}
                    <FiArrowRight size={18} aria-hidden="true" />
                  </span>
                </Button>
                {flashSales.length > 0 && (
                  <Button variant="secondary" size="lg" onClick={() => { const el = document.getElementById('flash-sale-section'); if (el) el.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' }); else navigate('/flash-sales'); }} className="w-full sm:w-auto">
                    {t('heroCtaSecondary', { defaultValue: 'Xem Flash Sale' })}
                  </Button>
                )}
              </motion.div>

              <motion.div {...reveal(0.24)} className="mt-6 flex flex-wrap items-center gap-2 sm:gap-3">
                {[
                  `⭐ ${t('socialProofRating', { defaultValue: 'Đánh giá cao' })}`,
                  `⚡ ${t('socialProofDelivery', { defaultValue: 'Giao nhanh tận nơi' })}`,
                  `🔥 ${t('socialProofFresh', { defaultValue: 'Chế biến nóng hổi' })}`,
                ].map((label) => (
                  <span
                    key={label}
                    className="inline-flex items-center gap-1.5 rounded-full border border-rose-100 bg-white/85 px-3 py-1.5 text-xs font-medium text-text shadow-sm backdrop-blur sm:text-sm"
                  >
                    {label}
                  </span>
                ))}
              </motion.div>
            </div>

            {/* Spotlight */}
            <motion.div {...reveal(0.14)} className="relative">
              <div className="rounded-3xl border border-border/80 bg-surface/80 p-3 shadow-xl shadow-rose-900/5 backdrop-blur sm:p-4">
                <div className="mb-3 flex items-center justify-between gap-3 px-1">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-accent-soft text-accent-strong">
                      <FiShoppingBag size={15} aria-hidden="true" />
                    </span>
                    <p className="text-sm font-semibold text-text">{t('heroSpotlightTitle', { defaultValue: 'Món nổi bật hôm nay' })}</p>
                  </div>
                  {spotlights.length > 1 && (
                    <div className="flex items-center gap-1">
                      <button type="button" onClick={() => emblaApi?.scrollPrev()} className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-border bg-surface text-text-muted transition hover:bg-surface-muted hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label={t('prev')}><FiChevronLeft size={16} /></button>
                      <button type="button" onClick={() => emblaApi?.scrollNext()} className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-border bg-surface text-text-muted transition hover:bg-surface-muted hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label={t('next')}><FiChevronRight size={16} /></button>
                    </div>
                  )}
                </div>

                <div className="overflow-hidden rounded-2xl" ref={emblaRef}>
                  <div className="flex">
                    {(spotlights.length > 0 ? spotlights : [{ key: 'placeholder', name: t('heroSpotlightPlaceholder', { defaultValue: 'Món đang được cập nhật' }), imageUrl: null, price: 0, href: '/products', badge: t('featuredBadge') } as Spotlight]).map((item, i) => (
                      <div key={item.key} className="min-w-0 flex-[0_0_100%]">
                        <Link to={item.href} className="group block rounded-2xl bg-surface-muted/70 p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:p-5">
                          <div className="grid gap-4 sm:grid-cols-[1.1fr_0.9fr] sm:items-center">
                            <div className="relative aspect-square overflow-hidden rounded-2xl bg-stone-100">
                              {item.imageUrl ? (
                                <img src={getImageUrl(item.imageUrl)} alt={item.name} loading="eager" decoding="async" className="h-full w-full rounded-2xl object-cover transition-transform duration-500 group-hover:scale-[1.03] motion-safe:animate-[hero-float_4.5s_ease-in-out_infinite] motion-reduce:animate-none" />
                              ) : (
                                <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-gradient-to-br from-primary-soft to-accent-soft text-text-subtle">
                                  <FiShoppingBag size={44} aria-hidden="true" />
                                  <span className="text-sm font-medium">{t('heroSpotlightEmpty', { defaultValue: 'Đang cập nhật món' })}</span>
                                </div>
                              )}
                              {item.discountPercent ? <span className="absolute left-3 top-3 rounded-full bg-primary px-3 py-1 text-xs font-bold text-on-primary shadow-sm">-{item.discountPercent}%</span> : null}
                              <span className="absolute right-3 top-3 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-bold text-rose-600 shadow-sm backdrop-blur">
                                {i === 0 ? t('bestSeller', { defaultValue: 'Best Seller' }) : t('newDish', { defaultValue: 'Món mới' })}
                              </span>
                            </div>
                            <div className="flex min-w-0 flex-col justify-center py-1">
                              <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-accent-soft px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-accent-strong">{item.badge}</span>
                              <h2 className="mt-3 line-clamp-2 text-xl font-bold leading-snug text-text sm:text-2xl">{item.name}</h2>
                              {item.price > 0 && (
                                <div className="mt-3 flex flex-wrap items-baseline gap-x-2 gap-y-1">
                                  <span className="text-2xl font-extrabold tracking-tight text-primary">
                                    {item.hasDifferentSizePrices
                                      ? tProduct('fromPrice', { defaultValue: 'Từ {{price}}', price: formatPrice(item.price) })
                                      : formatPrice(item.price)}
                                  </span>
                                  {!item.hasDifferentSizePrices && item.originalPrice && item.originalPrice > item.price && <span className="text-sm text-text-subtle line-through">{formatPrice(item.originalPrice)}</span>}
                                </div>
                              )}
                              {typeof item.remainingSeconds === 'number' && item.remainingSeconds > 0 && (
                                <div className="mt-4 inline-flex w-fit items-center gap-2 rounded-full border border-rose-100 bg-primary-soft px-3 py-1.5 text-sm text-primary">
                                  <FiClock size={14} aria-hidden="true" />
                                  <span className="font-medium">{t('endsIn', { defaultValue: 'Kết thúc sau' })}</span>
                                  <CountdownTimer remainingSeconds={item.remainingSeconds} className="font-mono text-sm font-bold" />
                                </div>
                              )}
                              <span className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-primary">
                                {t('heroSpotlightCta', { defaultValue: 'Xem chi tiết' })}
                                <FiArrowRight aria-hidden="true" className="transition-transform group-hover:translate-x-1" />
                              </span>
                            </div>
                          </div>
                        </Link>
                      </div>
                    ))}
                  </div>
                </div>

                {spotlights.length > 1 && (
                  <div className="mt-4 flex items-center justify-center gap-2">
                    {spotlights.map((s, i) => (
                      <button key={s.key} type="button" aria-label={`${t('goToSlide', { defaultValue: 'Đi tới slide' })} ${i + 1}`} aria-pressed={i === spotlightIndex} onClick={() => emblaApi?.scrollTo(i)} className={`h-2 rounded-full transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${i === spotlightIndex ? 'w-6 bg-primary' : 'w-2 bg-border-strong hover:bg-primary/40'}`} />
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          </div>
        </section>

        {/* CATEGORIES - moved up */}
        <section className="bg-surface-muted/60 py-12 sm:py-14">
          <div className="mx-auto max-w-7xl px-4">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">{t('categoryEyebrow', { defaultValue: 'Thực đơn' })}</p>
                <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-text sm:text-3xl">{t('categoriesSection', { defaultValue: 'Danh mục món' })}</h2>
              </div>
              <Link to="/products" className="inline-flex items-center gap-2 text-sm font-semibold text-primary hover:text-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-md">
                {t('viewAll')} <FiArrowRight aria-hidden="true" />
              </Link>
            </div>

            {categoriesLoading ? (
              <div className="mt-8 -mx-4 flex gap-3 overflow-hidden px-4 sm:mx-0 sm:grid sm:grid-cols-4 sm:px-0 lg:grid-cols-6">
                {[...Array(6)].map((_, i) => (
                  <div key={i} className="min-w-[6.5rem] rounded-2xl border border-border bg-surface p-4">
                    <div className="mx-auto h-12 w-12 animate-pulse rounded-2xl bg-surface-sunken" />
                    <div className="mx-auto mt-3 h-3 w-16 animate-pulse rounded bg-surface-sunken" />
                  </div>
                ))}
              </div>
            ) : categoriesError ? (
              sectionError(t('categoriesLoadError', { defaultValue: 'Không tải được danh mục. Vui lòng thử lại.' }), loadCategories)
            ) : categories.length > 0 ? (
              <div className="-mx-4 mt-8 flex gap-3 overflow-x-auto px-4 pb-2 snap-x snap-mandatory scrollbar-hide sm:mx-0 sm:grid sm:grid-cols-3 sm:gap-4 sm:overflow-visible sm:px-0 sm:pb-0 md:grid-cols-4 lg:grid-cols-6">
                {categories.slice(0, 12).map((category, idx) => {
                  const Icon = getCategoryIcon(category.name);
                  const gradient = CATEGORY_GRADIENTS[idx % CATEGORY_GRADIENTS.length];
                  const itemCount = getCategoryItemCount(category.name);
                  return (
                    <button
                      key={category.id}
                      onClick={() => navigate(`/products?categoryId=${category.id}`)}
                      className="group flex min-w-[8.5rem] snap-start flex-col items-center gap-2.5 overflow-hidden rounded-2xl border border-border bg-surface px-3 py-4 text-center shadow-sm transition-all hover:-translate-y-1 hover:border-primary/50 hover:shadow-lg hover:shadow-rose-900/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-w-0"
                    >
                      <span className={`relative flex h-20 w-20 items-center justify-center overflow-hidden rounded-2xl shadow-sm ${category.imageUrl ? 'bg-surface-muted' : `bg-gradient-to-br ${gradient} text-primary`}`}>
                        {category.imageUrl ? (
                          <img src={getImageUrl(category.imageUrl)} alt={category.name} loading="lazy" decoding="async" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-110" />
                        ) : (
                          <Icon size={32} aria-hidden="true" />
                        )}
                      </span>
                      <span className="line-clamp-2 text-sm font-bold leading-tight text-text transition-colors group-hover:text-primary">{category.name}</span>
                      <span className="text-[11px] font-medium text-text-muted">
                        {t('categoryItemsCount', { count: itemCount, defaultValue: `${itemCount} món` })}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="mt-8 rounded-2xl border border-dashed border-border bg-surface px-6 py-10 text-center">
                <FiShoppingBag className="mx-auto text-text-subtle/40" size={32} aria-hidden="true" />
                <p className="mt-3 text-sm text-text-muted">{t('noCategories', { defaultValue: 'Chưa có danh mục món.' })}</p>
              </div>
            )}
          </div>
        </section>

        {/* FLASH SALE */}
        {(flashSalesLoading || flashSales.length > 0) && (
        <section id="flash-sale-section" className="border-b border-border/60 bg-surface py-12 sm:py-14">
          <div className="mx-auto max-w-7xl px-4">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent-strong">{t('flashSaleEyebrow', { defaultValue: 'Ưu đãi có hạn' })}</p>
                <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-text sm:text-3xl">{t('flashSalesSection', { defaultValue: 'Flash Sale đang diễn ra' })}</h2>
                <p className="mt-2 max-w-xl text-sm text-text-muted">{t('flashSaleSubtitle', { defaultValue: 'Giá tốt trong thời gian giới hạn — chọn món trước khi hết giờ.' })}</p>
              </div>
              <Link to="/flash-sales" className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-4 py-2 text-sm font-semibold text-primary transition hover:bg-primary-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                {t('viewAll')} <FiArrowRight aria-hidden="true" />
              </Link>
            </div>

            {flashSalesLoading ? (
              <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-2 lg:grid-cols-4 sm:gap-4">
                {[...Array(4)].map((_, i) => (
                  <div key={i} className="overflow-hidden rounded-2xl border border-border bg-surface">
                    <div className="aspect-square animate-pulse bg-surface-sunken" />
                    <div className="space-y-2 p-4">
                      <div className="h-4 w-3/4 animate-pulse rounded bg-surface-sunken" />
                      <div className="h-5 w-1/2 animate-pulse rounded bg-surface-sunken" />
                    </div>
                  </div>
                ))}
              </div>
            ) : flashSalesError ? (
              sectionError(t('flashSaleLoadError', { defaultValue: 'Không tải được Flash Sale. Vui lòng thử lại.' }), () => { void fetchIfStale(); })
            ) : flashSales.length > 0 ? (
              <div className="mt-8 -mx-4 flex gap-4 overflow-x-auto px-4 pb-2 snap-x snap-mandatory scrollbar-hide sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-4">
                {flashSales.map((sale) => {
                  const cover = sale.items.find((i) => i.imageUrl)?.imageUrl ?? sale.items[0]?.imageUrl ?? null;
                  const maxDiscount = sale.items.reduce((m, i) => Math.max(m, i.percentDiscount || 0), 0);
                  return (
                    <Link key={sale.id} to="/flash-sales" className="group relative flex min-w-[16rem] snap-start flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-sm transition-all hover:-translate-y-1 hover:shadow-lg hover:shadow-rose-900/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-w-0">
                      <div className="relative aspect-[4/3.8] overflow-hidden bg-gradient-to-br from-rose-50 via-surface to-amber-50">
                        {cover ? (
                          <img src={getImageUrl(cover)} alt={sale.name} loading="lazy" decoding="async" className="h-full w-full object-contain p-5 transition-transform duration-500 group-hover:scale-[1.04]" />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-primary/25"><FiShoppingBag size={52} aria-hidden="true" /></div>
                        )}
                        <div className="absolute left-3 top-3 flex flex-wrap gap-2">
                          <span className="rounded-full bg-primary px-3 py-1 text-xs font-bold text-on-primary shadow-sm">{maxDiscount > 0 ? `-${maxDiscount}%` : t('flashSaleBadge')}</span>
                        </div>
                        <div className="absolute bottom-3 left-3 right-3">
                          <div className="inline-flex items-center gap-2 rounded-full bg-surface/95 px-3 py-1.5 text-xs font-semibold text-primary shadow-sm ring-1 ring-border backdrop-blur">
                            <FiClock size={13} aria-hidden="true" />
                            <span className="text-text-muted">{t('endsIn', { defaultValue: 'Kết thúc sau' })}</span>
                            <CountdownTimer remainingSeconds={sale.remainingSeconds} className="font-mono text-xs font-bold text-primary" />
                          </div>
                        </div>
                      </div>
                      <div className="flex flex-1 flex-col p-4">
                        <h3 className="line-clamp-2 text-base font-bold text-text group-hover:text-primary transition-colors">{sale.name}</h3>
                        <p className="mt-1 text-sm text-text-muted">{t('flashSaleItemsCount', { count: sale.items.length, defaultValue: `${sale.items.length} món đang giảm` })}</p>
                        <span className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-primary">{t('shopDeal', { defaultValue: 'Xem ưu đãi' })} <FiArrowRight aria-hidden="true" className="transition-transform group-hover:translate-x-1" /></span>
                      </div>
                    </Link>
                  );
                })}
              </div>
            ) : (
              <div className="mt-8 rounded-2xl border border-dashed border-border bg-surface-muted/40 px-6 py-10 text-center">
                <p className="text-sm text-text-muted">{t('noFlashSale', { defaultValue: 'Hiện chưa có Flash Sale. Bạn có thể xem thực đơn món nhé.' })}</p>
              </div>
            )}
          </div>
        </section>
        )}

        {/* FEATURED PRODUCTS */}
        <section className="bg-surface py-12 sm:py-14">
          <div className="mx-auto max-w-7xl px-4">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">{t('featuredEyebrow', { defaultValue: 'Gợi ý hôm nay' })}</p>
                <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-text sm:text-3xl">{t('featuredProducts', { defaultValue: 'Món nổi bật' })}</h2>
              </div>
              <Link to="/products" className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-4 py-2 text-sm font-semibold text-primary transition hover:bg-primary-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                {t('viewAll')} <FiArrowRight aria-hidden="true" />
              </Link>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              {([
                { key: 'all', label: t('filterAll', { defaultValue: 'Tất cả' }) },
                { key: 'best', label: t('filterBest', { defaultValue: 'Bán chạy nhất' }) },
                { key: 'sale', label: t('filterSale', { defaultValue: 'Đang giảm giá' }) },
                { key: 'combo', label: t('filterCombo', { defaultValue: 'Combo tiết kiệm' }) },
              ] as const).map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setProductFilter(item.key)}
                  className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm ${
                    productFilter === item.key
                      ? 'border-transparent bg-gradient-to-r from-rose-600 to-orange-500 text-white shadow-sm'
                      : 'border-border bg-surface text-text-muted hover:border-primary/40 hover:text-primary'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {productsLoading ? (
              <div className="mt-8 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
                {[...Array(8)].map((_, i) => <SkeletonProductCard key={i} />)}
              </div>
            ) : productsError ? (
              sectionError(t('productsLoadError', { defaultValue: 'Không tải được danh sách món. Vui lòng thử lại.' }), loadProducts)
            ) : filteredFeaturedProducts.length > 0 ? (
              <div className="mt-8 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
                {filteredFeaturedProducts.map((product) => {
                  const isInFlashSale = flashSaleMap[product.id];
                  const pricing = getProductPricing(product);
                  const misconfigured = pricing.isMisconfiguredSizes;
                  return (
                    <ProductCard
                      key={product.id}
                      product={product}
                      variant="grid"
                      flashSale={isInFlashSale}
                      action={
                        <Button
                          variant={misconfigured ? 'secondary' : 'primary'}
                          size="sm"
                          fullWidth
                          onClick={(e) => handleQuickAdd(e, product)}
                          disabled={addingId === product.id || misconfigured}
                          loading={addingId === product.id}
                        >
                          {addingId === product.id
                            ? tProduct('adding')
                            : misconfigured
                            ? tProduct('sizeUnavailable', { defaultValue: 'Tạm chưa bán' })
                            : pricing.hasRealSizes
                            ? tProduct('selectSize', { defaultValue: 'Chọn size' })
                            : t('addToCart', { defaultValue: 'Thêm vào giỏ' })}
                        </Button>
                      }
                    />
                  );
                })}
              </div>
            ) : (
              <div className="mt-8 rounded-2xl border border-dashed border-border bg-surface-muted/40 px-6 py-12 text-center">
                <FiShoppingBag className="mx-auto text-text-subtle/40" size={36} aria-hidden="true" />
                <p className="mt-3 text-sm text-text-muted">
                  {featuredProducts.length > 0
                    ? t('noMatchingProducts', { defaultValue: 'Không có món phù hợp với bộ lọc.' })
                    : t('noProducts', { defaultValue: 'Chưa có món để hiển thị.' })}
                </p>
                {featuredProducts.length > 0 && productFilter !== 'all' ? (
                  <Button variant="secondary" size="sm" className="mt-4" onClick={() => setProductFilter('all')}>
                    {t('filterAll', { defaultValue: 'Tất cả' })}
                  </Button>
                ) : (
                  <Button variant="secondary" size="sm" className="mt-4" onClick={() => navigate('/products')}>
                    {t('heroCta', { defaultValue: 'Xem thực đơn' })}
                  </Button>
                )}
              </div>
            )}
          </div>
        </section>

        {/* MEMBER OFFERS (neutral, no hard-coded codes) */}
        <section className="border-t border-border/60 bg-surface py-10 sm:py-14">
          <div className="mx-auto max-w-7xl px-4">
            <div className="grid gap-4 lg:grid-cols-3">
              <div className="relative overflow-hidden rounded-3xl border border-rose-200/70 bg-[#FFF1F2] p-6 shadow-sm sm:p-8 lg:col-span-2">
                <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-rose-200/40 blur-2xl" aria-hidden="true" />
                <div className="pointer-events-none absolute -bottom-12 left-1/3 h-40 w-40 rounded-full bg-amber-100/50 blur-2xl" aria-hidden="true" />
                <div className="relative">
                  <span className="inline-flex items-center gap-2 rounded-full border border-rose-200 bg-white/80 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-primary">
                    <FiPercent size={13} aria-hidden="true" />
                    {t('promoEyebrow', { defaultValue: 'Ưu đãi thành viên' })}
                  </span>
                  <h2 className="mt-4 text-2xl font-extrabold leading-tight text-gray-900 sm:text-3xl">
                    {t('promoTitle', { defaultValue: 'Ưu đãi mỗi ngày cùng SmartShop' })}
                  </h2>
                  <p className="mt-2 max-w-lg text-sm text-gray-600 sm:text-base">
                    {t('promoSubtitle', { defaultValue: 'Đăng nhập để xem ưu đãi, tích điểm và đổi quà trong ví voucher của bạn.' })}
                  </p>
                  <button
                    type="button"
                    onClick={() => navigate('/products')}
                    className="mt-5 inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-bold text-white shadow-sm transition hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {t('promoCta', { defaultValue: 'Xem thực đơn' })}
                    <FiArrowRight size={16} aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="flex flex-col justify-between rounded-3xl border border-rose-200/70 bg-white p-5 shadow-sm sm:p-6">
                <div>
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-primary-soft text-primary">
                    <FiGift size={18} aria-hidden="true" />
                  </span>
                  <h3 className="mt-3 text-lg font-extrabold text-gray-900">{t('voucherTitle', { defaultValue: 'Ví ưu đãi của bạn' })}</h3>
                  <p className="mt-1 text-sm text-gray-600">{t('voucherSubtitle', { defaultValue: 'Theo dõi voucher và điểm thưởng trong trang tài khoản.' })}</p>
                </div>
                <div className="mt-4">
                  <button
                    type="button"
                    onClick={() => navigate('/profile')}
                    className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-primary-soft px-4 py-2 text-xs font-bold text-primary transition hover:bg-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {t('voucherCta', { defaultValue: 'Mở ví ưu đãi' })}
                    <FiArrowRight size={14} aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* WHY CHOOSE US */}
        <section className="border-t border-border/60 bg-surface py-12 sm:py-14">
          <div className="mx-auto max-w-7xl px-4">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent-strong">{t('whyEyebrow', { defaultValue: 'Vì sao đặt món ở SmartShop' })}</p>
                <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-text sm:text-3xl">{t('whyChooseUs', { defaultValue: 'Ăn ngon, đặt dễ, yên tâm' })}</h2>
                <p className="mt-3 max-w-xl text-sm leading-relaxed text-text-muted sm:text-base">{t('whySubtitle', { defaultValue: 'Chọn món nhanh, thanh toán tiện, theo dõi đơn rõ ràng.' })}</p>
              </div>
              <div className="inline-flex items-center gap-2 rounded-full border border-amber-200 bg-amber-50 px-4 py-2 text-sm font-medium text-amber-800">
                <span className="inline-block h-2 w-2 rounded-full bg-amber-500" aria-hidden="true" />
                {t('freshDaily', { defaultValue: 'Chuẩn bị khi bạn đặt' })}
              </div>
            </div>

            <div className="mt-8 grid gap-4 sm:grid-cols-3">
              {siteConfig.features.map((feature, idx) => {
                const Icon = feature.icon;
                const tones = [
                  'border-rose-100 bg-rose-50/70',
                  'border-amber-100 bg-amber-50/70',
                  'border-stone-200 bg-stone-50/80',
                ];
                const iconTones = [
                  'bg-gradient-to-br from-rose-600 to-orange-500 text-white',
                  'bg-gradient-to-br from-amber-500 to-orange-400 text-white',
                  'bg-gradient-to-br from-stone-800 to-stone-600 text-white',
                ];
                return (
                  <div key={feature.titleKey} className={`flex flex-col items-start gap-3 rounded-2xl border p-5 shadow-sm ${tones[idx % tones.length]}`}>
                    <span className={`inline-flex h-12 w-12 items-center justify-center rounded-2xl shadow-sm ${iconTones[idx % iconTones.length]}`}>
                      <Icon size={22} aria-hidden="true" />
                    </span>
                    <div>
                      <h3 className="text-base font-bold text-text">{t(feature.titleKey)}</h3>
                      <p className="mt-1 text-sm leading-relaxed text-text-muted">{t(feature.descKey)}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* BRANCHES */}
        <section className="border-t border-border/60 bg-surface-muted/40 py-12 sm:py-14">
          <div className="mx-auto max-w-7xl px-4">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">{t('branchesEyebrow', { defaultValue: 'Chi nhánh' })}</p>
                <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-text sm:text-3xl">{t('branchesTitle', { defaultValue: 'Chi nhánh đang phục vụ' })}</h2>
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-text-muted">
                  <span className="inline-flex items-center gap-1.5">
                    <FiClock size={15} aria-hidden="true" className="text-primary" />
                    {siteConfig.service.openingHours || t('contactBranchHours', { defaultValue: 'Liên hệ chi nhánh để biết giờ mở cửa' })}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <FiTruck size={15} aria-hidden="true" className="text-accent-strong" />
                    {siteConfig.service.deliveryNote || t('deliveryNoteDefault', { defaultValue: 'Giao theo khu vực phục vụ của chi nhánh' })}
                  </span>
                </div>
              </div>
              <Link
                to="/stores"
                className="inline-flex items-center gap-2 rounded-full border border-rose-200 bg-surface px-4 py-2 text-sm font-semibold text-primary transition hover:bg-primary-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {t('viewAllBranches', { count: activeStores.length, defaultValue: `Xem tất cả ${activeStores.length} chi nhánh` })} <FiArrowRight size={15} aria-hidden="true" />
              </Link>
            </div>

            {/* Quick filter: search + area pills */}
            <div className="mt-5 flex flex-col gap-3 rounded-2xl border border-border bg-surface/80 p-3 shadow-sm sm:flex-row sm:items-center">
              <label className="relative block w-full sm:max-w-xs">
                <FiSearch className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-subtle" size={15} aria-hidden="true" />
                <input
                  value={storeQuery}
                  onChange={(e) => setStoreQuery(e.target.value)}
                  placeholder={t('storeSearchShort', { defaultValue: 'Tìm theo tên đường, quận...' })}
                  className="min-h-10 w-full rounded-xl border border-border bg-surface-muted/60 pl-9 pr-3 text-sm text-text placeholder:text-text-subtle focus:border-primary/40 focus:outline-none focus:ring-2 focus:ring-ring"
                  aria-label={t('storeSearchShort', { defaultValue: 'Tìm theo tên đường, quận...' })}
                />
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setStoreArea('')}
                  className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${storeArea === '' ? 'border-rose-600 bg-rose-600 text-white shadow-sm' : 'border-border bg-surface text-text-muted hover:border-primary/40 hover:text-primary'}`}
                >
                  {t('storeAreaAllShort', { defaultValue: 'Tất cả' })}
                </button>
                {storeAreas.slice(0, 6).map((area) => (
                  <button
                    key={area}
                    type="button"
                    onClick={() => setStoreArea(area)}
                    className={`max-w-[160px] truncate rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${storeArea === area ? 'border-rose-600 bg-rose-600 text-white shadow-sm' : 'border-border bg-surface text-text-muted hover:border-primary/40 hover:text-primary'}`}
                  >
                    {area}
                  </button>
                ))}
              </div>
            </div>

            {filteredHomeStores.length > 0 ? (
              <div className="mt-5 grid gap-4 md:grid-cols-2">
                {filteredHomeStores.slice(0, 4).map((store) => {
                  const schedule = getStoreSchedule(store);
                  const open = isStoreOpenNow(schedule);
                  const addressText = getStoreAddress(store);
                  const mapQuery = encodeURIComponent(`${store.name} ${addressText}`);
                  return (
                    <div key={store.id} className="flex flex-col gap-3 rounded-2xl border border-border bg-surface p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-primary">
                            <FiMapPin size={18} aria-hidden="true" />
                          </span>
                          <h3 className="text-base font-bold text-text">{store.name}</h3>
                        </div>
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                            open
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                              : 'border-slate-200 bg-slate-100 text-slate-500'
                          }`}
                        >
                          <span className={`h-1.5 w-1.5 rounded-full ${open ? 'bg-emerald-500' : 'bg-slate-400'}`} aria-hidden="true" />
                          {open ? t('openNow', { defaultValue: 'Đang mở cửa' }) : t('storeClosed', { defaultValue: 'Tạm đóng' })}
                        </span>
                      </div>
                      <p className="text-sm leading-relaxed text-text-muted">{addressText}</p>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-text-muted">
                        <span className="inline-flex items-center gap-1.5">
                          <FiClock size={14} aria-hidden="true" className="text-primary" />
                          {formatStoreHours(schedule)}
                        </span>
                        {store.phone && (
                          <a href={`tel:${store.phone}`} className="inline-flex items-center gap-1.5 font-semibold text-primary hover:text-primary-hover">
                            <FiPhone size={14} aria-hidden="true" />
                            {store.phone}
                          </a>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <a
                          href={`https://www.google.com/maps/search/?api=1&query=${mapQuery}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1.5 text-xs font-semibold text-text-muted transition hover:border-primary/40 hover:text-primary"
                        >
                          <FiMapPin size={13} aria-hidden="true" />
                          {t('viewMap', { defaultValue: 'Xem bản đồ' })}
                        </a>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="mt-5 rounded-2xl border border-dashed border-border bg-surface px-4 py-8 text-center text-sm text-text-muted">
                {activeStores.length === 0
                  ? t('noBranchesInfo', { defaultValue: 'Thông tin chi nhánh đang được cập nhật.' })
                  : t('storeNoResultsShort', { defaultValue: 'Không tìm thấy chi nhánh phù hợp.' })}
              </p>
            )}

            <div className="mt-6 flex justify-center">
              <Link
                to="/stores"
                className="inline-flex items-center gap-2 rounded-full bg-primary-soft px-4 py-2 text-sm font-semibold text-primary ring-1 ring-rose-100 transition hover:bg-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {t('viewMoreBranches', { defaultValue: 'Xem thêm chi nhánh' })} <FiArrowRight size={15} aria-hidden="true" />
              </Link>
            </div>
          </div>
        </section>
      </main>

      <Footer />

      {/* Size picker modal */}
      {sizePickerProduct && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 px-4 pb-4 sm:items-center" role="dialog" aria-modal="true" aria-label={tProduct('selectSize', { defaultValue: 'Chọn size' })}>
          <div className="w-full max-w-md rounded-3xl bg-surface p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">{tProduct('selectSize', { defaultValue: 'Chọn size' })}</p>
                <h3 className="mt-1 text-lg font-bold text-text">{sizePickerProduct.name}</h3>
              </div>
              <button type="button" onClick={() => { setSizePickerProduct(null); setSelectedSize(null); }} className="inline-flex h-10 w-10 items-center justify-center rounded-full text-text-muted hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label={t('close')}>
                <FiX size={18} />
              </button>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              {(sizePickerProduct.sizes ?? []).filter((s) => s.isActive).map((size) => (
                <button
                  key={size.id}
                  type="button"
                  onClick={() => setSelectedSize(size)}
                  className={`rounded-xl border px-3 py-2 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${selectedSize?.id === size.id ? 'border-primary bg-primary-soft text-primary' : 'border-border bg-surface text-text hover:border-primary/40'}`}
                >
                  <span>{size.label}</span>
                  <span className="ml-2 text-primary">{formatPrice(size.effectivePrice ?? sizePickerProduct.price)}</span>
                </button>
              ))}
            </div>

            <div className="mt-5 flex gap-3">
              <Button variant="secondary" fullWidth onClick={() => navigate(`/products/${sizePickerProduct.slug}`)}>{t('viewDetail', { defaultValue: 'Xem chi tiết' })}</Button>
              <Button variant="primary" fullWidth onClick={handleAddSelectedSize} disabled={!selectedSize} loading={addingId === sizePickerProduct.id} leftIcon={<FiShoppingCart size={16} aria-hidden="true" />}>
                {t('addToCart', { defaultValue: 'Thêm vào giỏ' })}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
