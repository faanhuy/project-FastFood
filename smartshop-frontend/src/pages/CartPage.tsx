import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { cartService } from '../services/cartService';
import { productService } from '../services/productService';
import { sizeService } from '../services/sizeService';
import { storeService } from '../services/storeService';
import { useFlashSaleMap } from '../hooks/useFlashSaleMap';
import { useMobileActionBarHidden } from '../hooks/useMobileActionBarHidden';
import ProductCard from '../components/ProductCard';
import { getApiError } from '../utils/errorHandler';
import { useStoreSelectionStore } from '../store/useStoreSelectionStore';
import type { CartDto, CartItemDto } from '../types/cart';
import type { ProductDto } from '../types/product';
import type { EffectivePriceItem } from '../types/size';
import { FiMinus, FiPlus, FiShoppingCart } from 'react-icons/fi';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import { PageLoading } from '../components/ui';
import CouponInput from '../components/CouponInput';
import { VoucherWallet } from '../components/loyalty/VoucherWallet';
import type { UserVoucherDto } from '../types/loyalty';
import type { ValidateCouponResult } from '../services/couponService';
import { couponSession } from '../utils/couponSession';
import { couponService } from '../services/couponService';
import { getImageUrl } from '../utils/imageUrl';

export default function CartPage() {
  const { t } = useTranslation('cart');
  const { t: tCommon } = useTranslation('common');
  const { t: tProduct } = useTranslation('product');
  const { t: tToast } = useTranslation('toast');
  const [cart, setCart] = useState<CartDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<ValidateCouponResult | null>(null);
  const [appliedCode, setAppliedCode] = useState('');
  const [suggestions, setSuggestions] = useState<ProductDto[]>([]);
  const [addingId, setAddingId] = useState<string | null>(null);
  const [expandedComponents, setExpandedComponents] = useState<Set<string>>(new Set());
  const [effectivePrices, setEffectivePrices] = useState<Map<string, EffectivePriceItem>>(new Map());
  const [stockByKey, setStockByKey] = useState<Record<string, number>>({});
  const [confirmModal, setConfirmModal] = useState<{ message: string; onConfirm: () => void } | null>(null);
  const navigate = useNavigate();
  const actionBarHidden = useMobileActionBarHidden();
  const { selectedStore } = useStoreSelectionStore();
  const { flashSaleMap, flashSaleItemMap, expireItem } = useFlashSaleMap();

  useEffect(() => {
    const saved = couponSession.load();
    if (saved) {
      setAppliedCode(saved.code);
      setAppliedCoupon(saved.result);
    }
  }, []);

  const loadEffectivePrices = async (cartData: CartDto, storeId: string) => {
    const productItems = cartData.items.filter((i) => i.itemType === 'Product' && i.productId);
    if (productItems.length === 0) {
      setEffectivePrices(new Map());
      return;
    }
    try {
      const items = productItems.map((i) => ({ productId: i.productId!, sizeId: i.sizeId }));
      const prices = await sizeService.getBulkEffectivePrices(storeId, items);
      const map = new Map<string, EffectivePriceItem>();
      prices.forEach((p) => map.set(`${p.productId}:${p.sizeId ?? ''}`, p));
      setEffectivePrices(map);
    } catch {
      setEffectivePrices(new Map());
    }
  };

  const getEffectiveUnitPrice = (item: CartItemDto): number => {
    if (item.itemType !== 'Product' || !item.productId) return item.unitPrice;
    const key = `${item.productId}:${item.sizeId ?? ''}`;
    // Flash sale ưu tiên cao nhất
    const flashSale = flashSaleItemMap[key];
    if (flashSale) return flashSale.salePrice;
    // Fallback: giá khuyến mãi từ promo campaign
    return effectivePrices.get(key)?.effectivePrice ?? item.unitPrice;
  };

  const getProductUnitPrice = (cartData: CartDto, productId: string): number | undefined => {
    const unitPrices = cartData.items
      .filter((item) => item.productId === productId)
      .map((item) => getEffectiveUnitPrice(item));
    return unitPrices.length > 0 ? Math.max(...unitPrices) : undefined;
  };

  const revalidateCoupon = async (updatedCart: CartDto, code: string) => {
    const newTotal = updatedCart.items.reduce((sum, i) => sum + getEffectiveUnitPrice(i) * i.quantity, 0);
    // Voucher gắn món chỉ giảm 1 đơn vị, cần gửi lại đúng giá 1 món khi giỏ thay đổi.
    const productUnitPrice = appliedCoupon?.productId
      ? getProductUnitPrice(updatedCart, appliedCoupon.productId)
      : undefined;
    try {
      const result = await couponService.validate(code, newTotal, productUnitPrice);
      setAppliedCoupon(result);
      couponSession.save(code, result);
    } catch {
      setAppliedCoupon(null);
      setAppliedCode('');
      couponSession.clear();
      toast(tToast('couponRemovedInvalid'), { icon: 'ℹ️' });
    }
  };

  const loadCart = async () => {
    try {
      const data = await cartService.getCart();
      setCart(data);
      return data;
    } catch {
      setError(tToast('cartLoadFailed'));
      return null;
    } finally {
      setLoading(false);
    }
  };

  // Chỉ tính lại giá khi tập hợp sản phẩm/size thay đổi (thêm/xóa item), không phải khi đổi số lượng
  const cartItemsSignature = cart
    ? cart.items
        .filter((i) => i.itemType === 'Product' && i.productId)
        .map((i) => `${i.productId}:${i.sizeId ?? ''}`)
        .sort()
        .join(',')
    : '';

  useEffect(() => {
    if (!cart || !selectedStore) {
      setEffectivePrices(new Map());
      return;
    }
    loadEffectivePrices(cart, selectedStore.id);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cartItemsSignature, selectedStore?.id]);

  // Tải tồn kho chính xác theo từng size/chi nhánh để tránh hiện nhầm "Hết hàng".
  useEffect(() => {
    if (!cart || !selectedStore) return;
    const storeId = selectedStore.id;
    const productIds = Array.from(
      new Set(cart.items.filter((i) => i.itemType === 'Product' && i.productId).map((i) => i.productId!))
    );
    if (productIds.length === 0) return;
    let active = true;
    (async () => {
      const entries: Record<string, number> = {};
      await Promise.all(
        productIds.map(async (productId) => {
          try {
            const [sizeStocks, productStock] = await Promise.all([
              storeService.getProductSizeStock(storeId, productId).catch(() => []),
              storeService.getProductStock(storeId, productId).catch(() => null),
            ]);
            for (const sizeStock of sizeStocks) {
              entries[`${storeId}:${productId}:${sizeStock.sizeId}`] = sizeStock.quantity;
            }
            if (productStock) {
              entries[`${storeId}:${productId}:`] = productStock.quantity;
            }
          } catch {
            // Thiếu dữ liệu tồn kho thì coi như chưa xác định, không chặn giỏ hàng.
          }
        })
      );
      if (active) setStockByKey((prev) => ({ ...prev, ...entries }));
    })();
    return () => { active = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cartItemsSignature, selectedStore?.id]);

  const loadSuggestions = async (cartData: CartDto | null) => {
    if (!cartData || cartData.items.length === 0) return;
    const firstProduct = cartData.items.find((i) => i.itemType === 'Product');
    if (!firstProduct?.productId) return;
    try {
      const product = await productService.getProductById(firstProduct.productId);
      if (!product) return;
      const cartProductIds = new Set(
        cartData.items.filter((i) => i.itemType === 'Product').map((i) => i.productId!)
      );
      const result = await productService.getProducts({
        categoryId: product.categoryId,
        sortBy: 5,
        pageSize: 8,
        page: 1,
      });
      const filtered = (result?.items ?? []).filter((p) => !cartProductIds.has(p.id));
      setSuggestions(filtered.slice(0, 6));
    } catch {
      // không hiện lỗi
    }
  };

  useEffect(() => {
    loadCart().then((data) => loadSuggestions(data));
  }, []);

  const handleUpdateQuantity = (item: CartItemDto, quantity: number) => {
    if (quantity <= 0) {
      setConfirmModal({
        message: t('confirmZeroQuantity', { name: item.displayName }),
        onConfirm: async () => {
          try {
            const updated = await cartService.removeItemByLineId(item.id);
            setCart(updated);
            if (appliedCode) await revalidateCoupon(updated, appliedCode);
          } catch {
            toast.error(tToast('removeItemFailed'));
          }
        },
      });
      return;
    }
    const doUpdate = async () => {
      try {
        const updated = await cartService.updateItemByLineId(item.id, quantity);
        setCart(updated);
        if (appliedCode) await revalidateCoupon(updated, appliedCode);
      } catch (err) {
        toast.error(getApiError(err, tToast('updateFailed')));
      }
    };
    doUpdate();
  };

  const handleRemove = (item: CartItemDto) => {
    setConfirmModal({
      message: t('confirmRemoveItem', { name: item.displayName }),
      onConfirm: async () => {
        try {
          const updated = await cartService.removeItemByLineId(item.id);
          setCart(updated);
          if (appliedCode) await revalidateCoupon(updated, appliedCode);
        } catch {
          toast.error(tToast('removeItemFailed'));
        }
      },
    });
  };

  const handleClear = () => {
    setConfirmModal({
      message: t('confirmClearCart'),
      onConfirm: async () => {
        try {
          await cartService.clearCart();
          setCart(null);
          setAppliedCoupon(null);
          setAppliedCode('');
          couponSession.clear();
        } catch {
          toast.error(tToast('clearCartFailed'));
        }
      },
    });
  };

  const toggleComponents = (itemId: string) => {
    setExpandedComponents((prev) => {
      const next = new Set(prev);
      if (next.has(itemId)) next.delete(itemId);
      else next.add(itemId);
      return next;
    });
  };

  const originalTotal = cart ? cart.items.reduce((sum, i) => sum + getEffectiveUnitPrice(i) * i.quantity, 0) : 0;
  const discountAmount = appliedCoupon?.discountAmount ?? 0;
  const finalTotal = Math.max(0, appliedCoupon?.finalAmount ?? originalTotal);

  const handleCouponApplied = (result: ValidateCouponResult, code: string) => {
    setAppliedCoupon(result);
    setAppliedCode(code);
    couponSession.save(code, result);
    toast.success(tToast('couponApplied', { code }));
  };

  const handleCouponClear = () => {
    setAppliedCoupon(null);
    setAppliedCode('');
    couponSession.clear();
  };

  // Chọn voucher từ ví: voucher gắn món ăn chỉ giảm 1 sản phẩm nên gửi giá 1 đơn vị.
  const handleVoucherSelect = async (voucher: UserVoucherDto) => {
    const productUnitPrice = voucher.productId && cart
      ? getProductUnitPrice(cart, voucher.productId)
      : undefined;

    try {
      const result = await couponService.validate(voucher.code, originalTotal, productUnitPrice);
      handleCouponApplied(result, voucher.code);
    } catch (err) {
      toast.error(getApiError(err, tToast('couponError')));
    }
  };

  const handleAddSuggestion = async (product: ProductDto) => {
    if (product.hasSizes) {
      navigate(`/products/${product.slug}`);
      return;
    }
    setAddingId(product.id);
    try {
      const updated = await cartService.addToCart(product.id, 1);
      setCart(updated);
      setSuggestions((prev) => prev.filter((p) => p.id !== product.id));
      if (appliedCode) await revalidateCoupon(updated, appliedCode);
      toast.success(tToast('addedToCart', { name: product.name }));
    } catch (err) {
      toast.error(getApiError(err, tToast('addToCartFailed')));
    } finally {
      setAddingId(null);
    }
  };

  if (loading)
    return (
      <div className="min-h-screen bg-gray-50">
        <Navbar />
        <div className="mx-auto max-w-7xl p-6">
          <PageLoading variant="card" label={tCommon('loading')} />
        </div>
      </div>
    );

  return (
    <div className="min-h-screen bg-gray-50 pb-36 md:pb-0">
      <Navbar />
      <div
        id="cart-layout"
        className="max-w-7xl mx-auto p-6 flex flex-col md:flex-row gap-8 justify-center items-start"
      >
        {/* Cột trái: Giỏ hàng */}
        <div id="cart-main" className="flex w-full min-w-0 max-w-xl flex-1 flex-col items-center md:min-w-[350px]">
          <div className="flex items-center justify-between gap-4 mb-6 w-full">
            <h1 id="cart-title" className="text-xl font-bold ml-8">
              {t('yourCart')}
            </h1>
            {cart && cart.items.length > 0 && (
              <button
                onClick={handleClear}
                className="rounded-full border border-gray-300 px-4 py-2 text-xs font-semibold text-gray-600 transition-colors hover:border-red-300 hover:text-red-500"
              >
                {t('clearCart')}
              </button>
            )}
          </div>
          {error && <p className="text-red-500 mb-4">{error}</p>}
          {!cart || cart.items.length === 0 ? (
            <div className="text-center py-20 flex flex-col items-center gap-4">
              <div className="w-24 h-24 rounded-full bg-rose-50 flex items-center justify-center">
                <FiShoppingCart size={40} className="text-rose-300" />
              </div>
              <div>
                <p className="text-lg font-semibold text-gray-700">{t('emptyCart')}</p>
                <p className="text-sm text-gray-400 mt-1">{t('emptyCartHint')}</p>
              </div>
              <button
                onClick={() => navigate('/products')}
                className="bg-rose-600 text-white px-6 py-2.5 rounded-full hover:bg-rose-700 flex items-center gap-2 text-sm font-semibold"
              >
                <FiShoppingCart size={16} />
                {t('continueShopping')}
              </button>
            </div>
          ) : (
            <div id="cart-content" className="max-w-lg w-full">
              <div id="cart-items" className="space-y-4 mb-4 w-full">
                {cart.items.map((item) => (
                  <div
                    key={item.id}
                    className="border rounded-lg bg-white overflow-hidden"
                    id={`cart-item-${item.id}`}
                  >
                    <div className="flex items-stretch gap-3 p-3 sm:gap-4 sm:p-4">
                      <div className="h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-gray-100">
                        {item.imageUrl ? (
                          <img
                            src={getImageUrl(item.imageUrl)}
                            alt={item.displayName}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-xs text-gray-400">
                            No img
                          </div>
                        )}
                      </div>

                      <div className="flex min-w-0 flex-1 flex-col justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {item.itemType === 'Combo' && (
                              <span className="inline-flex shrink-0 items-center rounded-full bg-orange-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-orange-600">
                                COMBO
                              </span>
                            )}
                            <p className="line-clamp-2 min-w-0 flex-1 text-sm font-semibold text-gray-900 sm:text-base">
                              {item.displayName}
                            </p>
                          </div>
                          {item.sizeLabel && (
                            <p className="mt-0.5 text-xs text-gray-500">
                              Size: <span className="font-medium text-gray-700">{item.sizeLabel}</span>
                            </p>
                          )}
                          {(() => {
                            const effectiveUnit = getEffectiveUnitPrice(item);
                            const hasDiscount = item.itemType === 'Product' && effectiveUnit < item.unitPrice;
                            const flashKey = `${item.productId}:${item.sizeId ?? ''}`;
                            const flashSale = item.itemType === 'Product' ? flashSaleItemMap[flashKey] : undefined;
                            return (
                              <div className="mt-1 flex flex-wrap items-center gap-2 font-bold text-amber-600">
                                <span className="text-base sm:text-xl">
                                  {(effectiveUnit * item.quantity).toLocaleString('vi-VN')} {tCommon('currency')}
                                </span>
                                {hasDiscount && (
                                  <span className="text-sm font-normal text-gray-400 line-through">
                                    {item.subTotal.toLocaleString('vi-VN')} {tCommon('currency')}
                                  </span>
                                )}
                                {flashSale && (
                                  <span className="rounded-full bg-orange-100 px-2 py-0.5 text-xs font-semibold text-orange-600">
                                    ⚡ {tCommon('flashSales')}
                                  </span>
                                )}
                              </div>
                            );
                          })()}
                        </div>

                        <div className="flex flex-wrap items-end justify-between gap-2">
                          <div className="flex shrink-0 flex-col items-start gap-1">
                            {(() => {
                              const stock = item.itemType === 'Product'
                                ? (stockByKey[`${selectedStore?.id ?? ''}:${item.productId}:${item.sizeId ?? ''}`] ?? Infinity)
                                : Infinity;
                              const atLimit = item.quantity >= stock;
                              return (
                                <>
                                  <div className="flex items-center gap-1.5 rounded-full bg-gray-100 px-1.5 py-1">
                                    <button
                                      type="button"
                                      className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-gray-200"
                                      onClick={() => handleUpdateQuantity(item, item.quantity - 1)}
                                    >
                                      <FiMinus size={14} />
                                    </button>
                                    <span className="w-6 text-center text-sm">{item.quantity}</span>
                                    <button
                                      type="button"
                                      disabled={atLimit}
                                      className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-gray-200 disabled:cursor-not-allowed disabled:opacity-40"
                                      onClick={() => handleUpdateQuantity(item, item.quantity + 1)}
                                    >
                                      <FiPlus size={14} />
                                    </button>
                                  </div>
                                  {stock !== Infinity && stock > 0 && stock <= 10 && (
                                    <span className="text-[10px] text-amber-600">
                                      {t('stockRemaining', { count: stock })}
                                    </span>
                                  )}
                                  {stock === 0 && (
                                    <span className="text-[10px] text-red-500">{t('outOfStock')}</span>
                                  )}
                                </>
                              );
                            })()}
                          </div>

                          <div className="ml-auto flex shrink-0 items-center gap-3 whitespace-nowrap text-xs">
                            {item.itemType === 'Combo' && item.components.length > 0 ? (
                              <button
                                type="button"
                                className="whitespace-nowrap text-gray-500 hover:text-primary"
                                onClick={() => toggleComponents(item.id)}
                              >
                                {expandedComponents.has(item.id)
                                  ? `${tCommon('hide')} ${tCommon('details')}`
                                  : tCommon('viewDetail')}
                              </button>
                            ) : item.productId ? (
                              <Link
                                to={`/products/${item.productId}`}
                                className="whitespace-nowrap text-gray-500 hover:text-primary"
                              >
                                {tCommon('viewDetail')}
                              </Link>
                            ) : null}
                            <button
                              type="button"
                              className="whitespace-nowrap font-medium text-amber-600 hover:underline"
                              onClick={() => handleRemove(item)}
                            >
                              {t('removeItem')}
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Combo components expandable */}
                    {item.itemType === 'Combo' &&
                      expandedComponents.has(item.id) &&
                      item.components.length > 0 && (
                        <div className="border-t bg-orange-50 px-4 py-3">
                          <p className="text-xs font-semibold text-orange-700 mb-2">
                            {t('comboContains')}
                          </p>
                          <ul className="space-y-1">
                            {item.components.map((c, idx) => (
                              <li key={idx} className="flex justify-between text-xs text-gray-600">
                                <span>
                                  {c.productName}
                                  {c.sizeLabel && (
                                    <span className="text-gray-400"> ({c.sizeLabel})</span>
                                  )}
                                  {' '}× {c.quantityPerCombo}
                                </span>
                                <span className="text-gray-400">
                                  {c.unitPriceSnapshot.toLocaleString('vi-VN')} {tCommon('currency')}{tCommon('perUnit')}
                                </span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                  </div>
                ))}
              </div>

              {/* Voucher cá nhân trong ví */}
              <details className="mt-6 rounded-xl border border-gray-200 bg-gray-50/60 p-3">
                <summary className="cursor-pointer text-sm font-semibold text-gray-700">
                  {tCommon('myVouchers')}
                </summary>
                <div className="mt-3">
                  <VoucherWallet selectable onSelect={handleVoucherSelect} />
                </div>
              </details>

              {/* Mã giảm giá */}
              <div className="mt-6">
                <CouponInput
                  orderTotal={originalTotal}
                  onApplied={handleCouponApplied}
                  onClear={handleCouponClear}
                  appliedCode={appliedCode}
                />
              </div>

              {/* Bảng giá */}
              <div className="space-y-2 text-lg mb-4">
                <div className="flex justify-between">
                  <span className="font-semibold">{tCommon('subtotal')}</span>
                  <span className="text-rose-600 font-semibold">
                    {originalTotal.toLocaleString('vi-VN')} <span className="underline">{tCommon('currency')}</span>
                  </span>
                </div>
                {discountAmount > 0 && (
                  <div className="flex justify-between">
                    <span className="font-semibold">{t('discount')} ({appliedCode})</span>
                    <span className="text-green-600 font-semibold">
                      -{discountAmount.toLocaleString('vi-VN')} <span className="underline">{tCommon('currency')}</span>
                    </span>
                  </div>
                )}
                <div className="flex justify-between font-bold text-xl border-t pt-2">
                  <span>{t('grandTotal')}</span>
                  <span className="text-rose-600">
                    {finalTotal.toLocaleString('vi-VN')} <span className="underline">{tCommon('currency')}</span>
                  </span>
                </div>
              </div>

              <button
                onClick={() => navigate('/checkout')}
                className="hidden w-full min-h-11 rounded-xl bg-primary py-3 font-semibold text-white transition-colors hover:bg-primary-hover md:block"
              >
                {t('confirmOrder')}
              </button>
            </div>
          )}

          {cart && cart.items.length > 0 && (
            <div
              className={`fixed inset-x-0 bottom-[calc(64px+env(safe-area-inset-bottom,0px))] z-30 border-t border-border bg-surface/95 px-4 py-3 shadow-[0_-8px_24px_rgba(28,25,23,0.08)] backdrop-blur transition-transform duration-300 will-change-transform motion-reduce:transition-none md:hidden ${
                actionBarHidden ? 'translate-y-full opacity-0 pointer-events-none' : 'translate-y-0 opacity-100'
              }`}
            >
              <div className="mx-auto flex max-w-7xl items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-text-subtle">{t('grandTotal')}</p>
                  <p className="text-lg font-bold text-primary">{finalTotal.toLocaleString('vi-VN')} <span className="underline">{tCommon('currency')}</span></p>
                </div>
                <button onClick={() => navigate('/checkout')} className="inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-5 text-sm font-semibold text-white">{t('confirmOrder')}</button>
              </div>
            </div>
          )}
        </div>

        {/* Cột phải: Món đề xuất */}
        {suggestions.length > 0 && (
          <div
            id="cart-suggestion"
            className="w-full md:w-[420px] bg-surface rounded-3xl shadow-sm p-5 sm:p-6 flex-shrink-0 border border-border"
          >
            <h2 id="suggestion-title" className="text-lg font-semibold mb-1 text-text">
              {t('suggestedItems')}
            </h2>
            <p className="text-xs text-text-muted mb-4">{t('suggestedSubtitle')}</p>
            <div id="suggestion-list" className="grid grid-cols-2 gap-3 max-h-[calc(100vh-240px)] overflow-y-auto pr-1">
              {suggestions.map((p) => {
                const flashSale = flashSaleMap[p.id];
                return (
                  <ProductCard
                    key={p.id}
                    product={p}
                    variant="compact"
                    flashSale={flashSale}
                    onFlashSaleExpire={() => expireItem(p.id)}
                    action={
                      <button
                        disabled={addingId === p.id}
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          void handleAddSuggestion(p);
                        }}
                        className="inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-primary/30 text-primary px-3 py-2 text-xs font-semibold hover:bg-primary-soft transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <FiShoppingCart size={13} aria-hidden="true" />
                        {addingId === p.id ? tProduct('adding') : p.hasSizes ? tProduct('selectSize') : tProduct('addItem')}
                      </button>
                    }
                  />
                );
              })}
            </div>
          </div>
        )}
      </div>
      <Footer />

      {confirmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
          <div className="bg-white rounded-2xl shadow-xl p-6 max-w-sm w-full space-y-4">
            <p className="text-sm text-gray-700">{confirmModal.message}</p>
            <div className="flex gap-3 justify-end">
              <button
                onClick={() => setConfirmModal(null)}
                className="px-4 py-2 text-sm rounded-lg border text-gray-600 hover:bg-gray-50"
              >
                {tCommon('cancel')}
              </button>
              <button
                onClick={() => {
                  confirmModal.onConfirm();
                  setConfirmModal(null);
                }}
                className="px-4 py-2 text-sm rounded-lg bg-rose-600 text-white hover:bg-rose-700"
              >
                {tCommon('confirm')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
