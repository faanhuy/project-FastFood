import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { orderService } from '../services/orderService';
import { cartService } from '../services/cartService';
import { addressService } from '../services/addressService';
import { paymentService } from '../services/paymentService';
import { sizeService } from '../services/sizeService';
import { loyaltyService } from '../services/loyaltyService';
import type { CartDto, CartItemDto } from '../types/cart';
import type { AddressDto, PaymentMethod } from '../types/order';
import type { EffectivePriceItem } from '../types/size';
import type { LoyaltyAccountDto } from '../types/loyalty';
import { FiArrowLeft, FiShoppingBag, FiMapPin, FiRepeat } from 'react-icons/fi';
import { getApiError } from '../utils/errorHandler';
import { SkeletonCartSummary, SkeletonAddressList } from '../components/ui';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import { couponSession } from '../utils/couponSession';
import { getImageUrl } from '../utils/imageUrl';
import StoreSelectorModal from '../components/StoreSelectorModal';
import { AddressSelector } from '../components/AddressSelector';
import { useStoreSelectionStore } from '../store/useStoreSelectionStore';
import { useFlashSaleMap } from '../hooks/useFlashSaleMap';
import { useMobileActionBarHidden } from '../hooks/useMobileActionBarHidden';
import { formatPrice } from '../utils/formatters';

export default function CheckoutPage() {
  const actionBarHidden = useMobileActionBarHidden();
  const { t } = useTranslation('cart');
  const { t: tCommon } = useTranslation('common');
  const { t: tToast } = useTranslation('toast');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [cart, setCart] = useState<CartDto | null>(null);
  const [cartLoading, setCartLoading] = useState(true);

  // Address picker
  const [addresses, setAddresses] = useState<AddressDto[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string>('');
  const [addrLoading, setAddrLoading] = useState(true);

  // Inline add-address form
  const [newAddrForm, setNewAddrForm] = useState({
    recipientName: '',
    phone: '',
    street: '',
    label: '',
    provinceId: 0,
    provinceName: '',
    wardId: 0,
    wardName: '',
  });
  const [savingAddr, setSavingAddr] = useState(false);

  // Payment method
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('COD');

  // Store selection
  const { selectedStore, fetchStores } = useStoreSelectionStore();
  const [storeModalOpen, setStoreModalOpen] = useState(false);

  // Effective prices from pricing table
  const [effectivePrices, setEffectivePrices] = useState<Map<string, EffectivePriceItem>>(new Map());

  // Loyalty account
  const [loyaltyAccount, setLoyaltyAccount] = useState<LoyaltyAccountDto | null>(null);
  const [usePoints, setUsePoints] = useState(0);

  const navigate = useNavigate();
  const { flashSaleItemMap } = useFlashSaleMap();

  const savedCoupon = couponSession.load();
  const couponCode = savedCoupon?.code ?? null;
  const discountAmount = savedCoupon?.result.discountAmount ?? 0;

  const loadEffectivePrices = async (cartData: CartDto, storeId: string) => {
    const productItems = cartData.items.filter((i) => i.itemType === 'Product' && i.productId);
    if (productItems.length === 0) { setEffectivePrices(new Map()); return; }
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

  const handleSaveAddress = async () => {
    if (!newAddrForm.recipientName.trim() || !newAddrForm.phone.trim()) {
      toast.error(t('validation:recipientRequired'));
      return;
    }
    if (!newAddrForm.provinceId || !newAddrForm.wardId || !newAddrForm.street.trim()) {
      toast.error(t('validation:addressFieldsRequired'));
      return;
    }
    setSavingAddr(true);
    try {
      const saved = await addressService.add({
        recipientName: newAddrForm.recipientName.trim(),
        phone: newAddrForm.phone.trim(),
        street: newAddrForm.street.trim(),
        label: newAddrForm.label.trim(),
        provinceId: newAddrForm.provinceId,
        wardId: newAddrForm.wardId,
        provinceName: newAddrForm.provinceName,
        wardName: newAddrForm.wardName,
      });
      const updated = [...addresses, saved];
      setAddresses(updated);
      setSelectedAddressId(saved.id);
      setNewAddrForm({
        recipientName: '',
        phone: '',
        street: '',
        label: '',
        provinceId: 0,
        provinceName: '',
        wardId: 0,
        wardName: '',
      });
      toast.success(t('addressSaved'));
    } catch {
      toast.error(tToast('loadFailed'));
    } finally {
      setSavingAddr(false);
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

  useEffect(() => {
    cartService.getCart()
      .then(setCart)
      .catch(() => {})
      .finally(() => setCartLoading(false));

    addressService.getAll()
      .then((list) => {
        setAddresses(list);
        const def = list.find((a) => a.isDefault) ?? list[0];
        if (def) setSelectedAddressId(def.id);
      })
      .catch(() => {})
      .finally(() => setAddrLoading(false));

    loyaltyService.getAccount()
      .then(setLoyaltyAccount)
      .catch(() => {});

    fetchStores().catch(() => {});
  }, [fetchStores]);

  useEffect(() => {
    if (!cart || !selectedStore) { setEffectivePrices(new Map()); return; }
    loadEffectivePrices(cart, selectedStore.id);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cart, selectedStore]);

  // Auto-open store modal if no store selected
  useEffect(() => {
    if (!selectedStore) {
      setStoreModalOpen(true);
    }
  }, [selectedStore]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStore) {
      toast.error(tToast('selectBranchFirst'));
      setStoreModalOpen(true);
      return;
    }
    if (!selectedAddressId) {
      setError(t('noSavedAddresses'));
      return;
    }
    setLoading(true);
    setError('');

    try {
      const order = await orderService.placeOrder({
        addressId: selectedAddressId,
        notes: notes.trim() || undefined,
        couponCode: couponCode ?? '',
        paymentMethod,
        storeId: selectedStore.id,
        usePoints: usePoints > 0 ? usePoints : undefined,
      });
      couponSession.clear();

      if (paymentMethod === 'VNPay') {
        const paymentUrl = await paymentService.createVNPayUrl(order.id);
        window.location.href = paymentUrl;
      } else if (paymentMethod === 'BankTransfer') {
        toast.success(tToast('orderPlacedBankTransfer'));
        navigate(`/orders/${order.id}`, { replace: true, state: { showBankInfo: true } });
      } else {
        toast.success(tToast('orderPlacedSuccess'));
        navigate(`/orders/${order.id}`, { replace: true });
      }
    } catch (err) {
      const msg = getApiError(err, tToast('checkoutFailed'));
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const hasAddresses = addresses.length > 0;

  const effectiveTotal = cart
    ? cart.items.reduce((sum, i) => sum + getEffectiveUnitPrice(i) * i.quantity, 0)
    : 0;

  // Backend chỉ cho đổi tối đa 30% giá trị đơn (PlaceOrderCommandHandler) và
  // 1 điểm = 10đ. Clamp ở client để khách không nhập quá rồi bị 409 ở bước cuối.
  const pointsBase = Math.max(0, effectiveTotal - discountAmount);
  const maxRedeemablePoints = loyaltyAccount
    ? Math.min(loyaltyAccount.totalPoints, Math.floor((pointsBase * 0.3) / 10))
    : 0;

  useEffect(() => {
    setUsePoints((current) => Math.min(current, maxRedeemablePoints));
  }, [maxRedeemablePoints]);

  return (
    <div className="min-h-screen bg-gray-50 pb-36 md:pb-0">
      <Navbar />
      <div className="max-w-4xl mx-auto px-4 py-8">
        <h1 className="text-2xl font-bold mb-6">{t('checkoutTitle')}</h1>

        <StoreSelectorModal
          isOpen={storeModalOpen}
          onClose={() => setStoreModalOpen(false)}
          required={!selectedStore}
        />

        <div className="flex flex-col lg:flex-row gap-6">
          {/* Left — Form */}
          <div className="flex-1 space-y-4">
            {/* Store selector section */}
            <div className="bg-white rounded-2xl shadow-sm p-6">
              <div className="flex items-center justify-between mb-2">
                <h2 className="text-base font-semibold text-gray-800">{t('pickupBranch')}</h2>
                <button
                  type="button"
                  onClick={() => setStoreModalOpen(true)}
                  className="text-xs text-rose-600 hover:text-rose-700 flex items-center gap-1"
                >
                  <FiRepeat size={12} />
                  {t('changeBranch')}
                </button>
              </div>
              {selectedStore ? (
                <div className="flex items-start gap-2 text-sm text-gray-700">
                  <FiMapPin size={14} className="shrink-0 mt-0.5 text-rose-500" />
                  <div>
                    <p className="font-medium">{selectedStore.name}</p>
                    <p className="text-xs text-gray-500">{selectedStore.address}</p>
                    <p className="text-xs text-gray-500">{selectedStore.phone}</p>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-amber-600">
                  {t('noBranchSelected')}{' '}
                  <button
                    type="button"
                    onClick={() => setStoreModalOpen(true)}
                    className="underline hover:text-amber-700"
                  >
                    {tCommon('selectNow')}
                  </button>
                </p>
              )}
            </div>

            {/* Address section */}
            <div className="bg-white rounded-2xl shadow-sm p-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-base font-semibold text-gray-800">{t('shippingAddress')}</h2>
                <Link
                  to="/profile"
                  state={{ tab: 'addresses' }}
                  className="text-xs text-rose-600 hover:text-rose-700 flex items-center gap-1"
                >
                  <FiMapPin size={12} />
                  {t('manageAddresses')}
                </Link>
              </div>

              {error && (
                <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg mb-4 text-sm">
                  {error}
                </div>
              )}

              {addrLoading ? (
                <SkeletonAddressList />
              ) : hasAddresses ? (
                <div className="space-y-2">
                  {addresses.map((addr) => (
                    <label
                      key={addr.id}
                      className={`flex items-start gap-3 p-3 rounded-xl border-2 cursor-pointer transition-colors ${
                        selectedAddressId === addr.id
                          ? 'border-rose-400 bg-rose-50'
                          : 'border-gray-200 hover:border-gray-300'
                      }`}
                    >
                      <input
                        type="radio"
                        name="address"
                        value={addr.id}
                        checked={selectedAddressId === addr.id}
                        onChange={() => setSelectedAddressId(addr.id)}
                        className="mt-0.5 accent-rose-600"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-medium text-gray-800">{addr.recipientName}</span>
                          <span className="text-sm text-gray-500">{addr.phone}</span>
                          {addr.label && (
                            <span className="text-xs bg-gray-100 text-gray-600 px-1.5 py-0.5 rounded-full">
                              {addr.label}
                            </span>
                          )}
                          {addr.isDefault && (
                            <span className="text-xs bg-rose-100 text-rose-600 px-1.5 py-0.5 rounded-full">
                              {t('defaultBadge')}
                            </span>
                          )}
                        </div>
                        <p className="text-sm text-gray-500 mt-0.5">
                          {[addr.street, addr.wardName, addr.provinceName].filter(Boolean).join(', ')}
                        </p>
                      </div>
                    </label>
                  ))}
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                    {t('addAddressPrompt')}
                  </p>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">{tCommon('recipient')} *</label>
                      <input
                        type="text"
                        value={newAddrForm.recipientName}
                        onChange={(e) => setNewAddrForm((f) => ({ ...f, recipientName: e.target.value }))}
                        className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-rose-400"
                        placeholder={t('recipientNamePlaceholder')}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">{tCommon('phone')} *</label>
                      <input
                        type="tel"
                        value={newAddrForm.phone}
                        onChange={(e) => setNewAddrForm((f) => ({ ...f, phone: e.target.value }))}
                        className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-rose-400"
                        placeholder={t('phonePlaceholder')}
                      />
                    </div>
                  </div>
                  <AddressSelector
                    value={{
                      provinceId: newAddrForm.provinceId || undefined,
                      wardId: newAddrForm.wardId || undefined,
                      street: newAddrForm.street,
                    }}
                    onChange={(selection) =>
                      setNewAddrForm((f) => ({
                        ...f,
                        provinceId: selection.provinceId,
                        provinceName: selection.provinceName,
                        wardId: selection.wardId,
                        wardName: selection.wardName,
                        street: selection.street,
                      }))
                    }
                  />
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">{tCommon('labelOptional')}</label>
                    <input
                      type="text"
                      value={newAddrForm.label}
                      onChange={(e) => setNewAddrForm((f) => ({ ...f, label: e.target.value }))}
                      className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-rose-400"
                      placeholder={tCommon('labelPlaceholder')}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleSaveAddress}
                    disabled={savingAddr || !newAddrForm.recipientName.trim() || !newAddrForm.phone.trim() || !newAddrForm.street.trim()}
                    className="w-full bg-rose-600 text-white py-2 rounded-lg hover:bg-rose-700 disabled:opacity-50 text-sm font-medium"
                  >
                    {savingAddr ? tCommon('savingAddress') : tCommon('saveAddress')}
                  </button>
                </div>
              )}
            </div>

            {/* Payment method */}
            <div className="bg-white rounded-2xl shadow-sm p-6">
              <h2 className="text-base font-semibold text-gray-800 mb-4">{t('paymentMethod')}</h2>
              <div className="space-y-2">
                <label
                  className={`flex items-center gap-3 p-3 rounded-xl border-2 cursor-pointer transition-colors ${
                    paymentMethod === 'COD'
                      ? 'border-rose-400 bg-rose-50'
                      : 'border-gray-200 hover:border-gray-300'
                  }`}
                >
                  <input
                    type="radio"
                    name="payment"
                    value="COD"
                    checked={paymentMethod === 'COD'}
                    onChange={() => setPaymentMethod('COD')}
                    className="accent-rose-600"
                  />
                  <div>
                    <p className="text-sm font-medium text-gray-800">{t('codLabel')}</p>
                    <p className="text-xs text-gray-500">{t('codDesc')}</p>
                  </div>
                </label>

                <label
                  className={`flex items-center gap-3 p-3 rounded-xl border-2 cursor-pointer transition-colors ${
                    paymentMethod === 'VNPay'
                      ? 'border-rose-400 bg-rose-50'
                      : 'border-gray-200 hover:border-gray-300'
                  }`}
                >
                  <input
                    type="radio"
                    name="payment"
                    value="VNPay"
                    checked={paymentMethod === 'VNPay'}
                    onChange={() => setPaymentMethod('VNPay')}
                    className="accent-rose-600"
                  />
                  <div>
                    <p className="text-sm font-medium text-gray-800">{t('vnpayLabel')}</p>
                    <p className="text-xs text-gray-500">{t('vnpayDesc')}</p>
                  </div>
                </label>

                <label
                  className={`flex items-center gap-3 p-3 rounded-xl border-2 cursor-pointer transition-colors ${
                    paymentMethod === 'BankTransfer'
                      ? 'border-rose-400 bg-rose-50'
                      : 'border-gray-200 hover:border-gray-300'
                  }`}
                >
                  <input
                    type="radio"
                    name="payment"
                    value="BankTransfer"
                    checked={paymentMethod === 'BankTransfer'}
                    onChange={() => setPaymentMethod('BankTransfer')}
                    className="accent-rose-600"
                  />
                  <div>
                    <p className="text-sm font-medium text-gray-800">{t('bankTransferLabel')}</p>
                    <p className="text-xs text-gray-500">{t('bankTransferInfo')}</p>
                  </div>
                </label>

                {paymentMethod === 'BankTransfer' && (
                  <div className="mt-2 p-4 bg-amber-50 border border-amber-200 rounded-xl text-sm space-y-1.5">
                    <p className="font-semibold text-amber-800">{t('bankTransferLabel')}</p>
                    <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-amber-900">
                      <span className="text-gray-500">{t('bankName')}</span><span className="font-medium">ACB</span>
                      <span className="text-gray-500">{t('accountNumber')}</span>
                      <span className="font-bold tracking-widest select-all">YOUR_ACCOUNT_NUMBER</span>
                      <span className="text-gray-500">{t('accountHolder')}</span><span className="font-medium">SMARTSHOP</span>
                    </div>
                    <p className="text-xs text-amber-700 mt-1">
                      {t('transferContent')}: <span className="font-semibold">{t('transferNote')}</span>
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Notes & Actions */}
            <div className="bg-white rounded-2xl shadow-sm p-6">
              <h2 className="text-base font-semibold text-gray-800 mb-4">{t('additionalInfo')}</h2>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    {t('notesLabel')}
                  </label>
                  <textarea
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    rows={2}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-rose-400"
                    placeholder={t('notesPlaceholder')}
                  />
                </div>

                <div className="h-24 md:hidden" aria-hidden="true" />
                <div
                  className={`fixed inset-x-0 bottom-[calc(64px+env(safe-area-inset-bottom,0px))] z-30 border-t border-border bg-surface/95 p-4 shadow-[0_-8px_24px_rgba(28,25,23,0.08)] backdrop-blur transition-transform duration-300 will-change-transform motion-reduce:transition-none md:static md:translate-y-0 md:border-0 md:bg-transparent md:p-0 md:opacity-100 md:pointer-events-auto md:shadow-none ${
                    actionBarHidden ? 'translate-y-full opacity-0 pointer-events-none' : 'translate-y-0 opacity-100'
                  }`}
                >
                  <div className="mx-auto flex max-w-7xl gap-3 md:max-w-none">
                    <button
                      type="button"
                      onClick={() => navigate('/cart')}
                      className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-border bg-surface px-4 py-2 text-sm font-medium text-text hover:bg-surface-muted"
                    >
                      <FiArrowLeft size={16} />
                      {tCommon('cart')}
                    </button>
                    <button
                      type="submit"
                      disabled={loading || cartLoading || !cart || cart.items.length === 0}
                      className="inline-flex min-h-11 flex-[1.4] items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-hover disabled:opacity-50"
                    >
                      <FiShoppingBag size={16} />
                      {loading
                        ? paymentMethod === 'VNPay' ? t('redirectingToVNPay') : tCommon('processing')
                        : paymentMethod === 'VNPay' ? t('vnpayLabel')
                        : paymentMethod === 'BankTransfer' ? t('placeOrderAndTransfer')
                        : t('confirmOrder')}
                    </button>
                  </div>
                </div>
              </form>
            </div>
          </div>

          {/* Right — Cart Summary */}
          <div className="lg:w-80">
            <div className="bg-white rounded-2xl shadow-sm p-6 sticky top-20">
              <h2 className="text-base font-semibold text-gray-800 mb-4">
                {t('yourOrder')}
                {cart && <span className="ml-2 text-xs text-gray-400 font-normal">({t('itemCount', { count: cart.items.length })})</span>}
              </h2>

              {cartLoading ? (
                <SkeletonCartSummary />
              ) : !cart || cart.items.length === 0 ? (
                <p className="text-sm text-gray-400 text-center py-4">{t('emptyCart')}</p>
              ) : (
                <>
                  <div className="space-y-3 mb-4 max-h-64 overflow-y-auto pr-1">
                    {cart.items.map((item) => (
                      <div key={`${item.productId}-${item.sizeId ?? ''}`} className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-gray-100 rounded-lg shrink-0 overflow-hidden">
                          {item.imageUrl ? (
                            <img src={getImageUrl(item.imageUrl)} alt={item.displayName} className="w-full h-full object-cover" />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-gray-300 text-lg">📦</div>
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-gray-800 truncate">{item.displayName}</p>
                          <p className="text-xs text-gray-500">
                            {t('servingCount', { count: item.quantity })}{item.sizeLabel ? ` · ${item.sizeLabel}` : ''}
                          </p>
                          {(() => {
                            const key = `${item.productId}:${item.sizeId ?? ''}`;
                            const fs = item.itemType === 'Product' ? flashSaleItemMap[key] : undefined;
                            const promo = item.itemType === 'Product'
                              ? effectivePrices.get(key)
                              : undefined;
                            if (fs) return <span className="text-[10px] bg-orange-100 text-orange-600 font-bold px-1.5 py-0.5 rounded-full">⚡ {tCommon('flashSales')}</span>;
                            if (promo?.hasPromotion) return <span className="text-[10px] bg-green-100 text-green-600 font-bold px-1.5 py-0.5 rounded-full">{tCommon('promotion')}</span>;
                            return null;
                          })()}
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-sm font-semibold text-rose-600">
                            {formatPrice(getEffectiveUnitPrice(item) * item.quantity)}
                          </p>
                          {(() => {
                            const effectiveUnit = getEffectiveUnitPrice(item);
                            if (item.itemType === 'Product' && effectiveUnit < item.unitPrice) {
                              return <p className="text-[11px] text-gray-400 line-through">{formatPrice(item.unitPrice * item.quantity)}</p>;
                            }
                            return null;
                          })()}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="border-t pt-3 space-y-1.5">
                    <div className="flex justify-between text-sm text-gray-600">
                      <span>{tCommon('subtotal')}</span>
                      <span>{formatPrice(effectiveTotal)}</span>
                    </div>
                    {couponCode && discountAmount > 0 && (
                      <div className="flex justify-between text-sm text-green-600">
                        <span>{t('discount')} ({couponCode})</span>
                        <span>-{formatPrice(discountAmount)}</span>
                      </div>
                    )}
                    <div className="flex justify-between text-sm text-gray-600">
                      <span>{tCommon('shipping')}</span>
                      <span className="text-green-600">{tCommon('freeShipping')}</span>
                    </div>

                    {loyaltyAccount && loyaltyAccount.totalPoints > 0 && (
                      <div className="border-t pt-2 mt-2">
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-sm font-medium text-gray-700">{tCommon('usePoints')}</span>
                          <span className="text-xs text-gray-500">{t('availablePoints', { count: loyaltyAccount.totalPoints })}</span>
                        </div>
                        <input
                          type="number"
                          min={0}
                          max={maxRedeemablePoints}
                          step={10}
                          value={usePoints}
                          onChange={(e) =>
                            setUsePoints(
                              Math.max(0, Math.min(Number(e.target.value) || 0, maxRedeemablePoints))
                            )
                          }
                          className="w-full border border-gray-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-rose-400"
                          placeholder="0"
                        />
                        <p className="mt-1 text-xs text-gray-400">
                          {t('maxRedeemHint', { max: maxRedeemablePoints })}
                        </p>
                        {usePoints > 0 && (
                          <p className="text-xs text-green-600 mt-1">
                            -{formatPrice(usePoints * 10)}
                          </p>
                        )}
                      </div>
                    )}

                    <div className="flex justify-between text-base font-bold text-gray-900 pt-1 border-t">
                      <span>{t('grandTotal')}</span>
                      <span className="text-rose-600">
                        {formatPrice(Math.max(0, effectiveTotal - discountAmount - usePoints * 10))}
                      </span>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
      <Footer />
    </div>
  );
}
