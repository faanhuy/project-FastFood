import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { FiAlertCircle, FiCheck, FiChevronDown, FiCopy, FiInfo, FiRefreshCw, FiZap } from 'react-icons/fi';
import { loyaltyService } from '../../services/loyaltyService';
import type { SpinConfigDto, SpinResultDto } from '../../types/loyalty';
import { getApiError } from '../../utils/errorHandler';
import { getImageUrl } from '../../utils/imageUrl';
import { notifyLoyaltyPointsChanged } from '../../utils/loyaltyEvents';
import { SpinHistoryList } from './SpinHistoryList';
import { SpinResultPopup } from './SpinResultPopup';
import { WheelGraphic } from './WheelGraphic';
import { WheelEffects } from './WheelEffects';
import { WheelInfoPopup } from './WheelInfoPopup';
import { segmentColor, segmentFill } from './wheelColors';
import { EXTRA_TURNS, SPIN_DURATION, capitalizePrizeLabel, easeInOutSine, normalizeWheelDegree } from './wheelConfig';

function prizeIcon(type: string): string {
  switch (type) {
    case 'Points': return '✦';
    case 'Voucher': return '🎫';
    case 'SpinTicket': return '⟳';
    case 'Product': return '🎁';
    default: return '•';
  }
}

/** Thumbnail chương trình trong dropdown; lỗi hoặc thiếu ảnh thì fallback về icon tia chớp */
function ProgramThumb({ url, active, size = 'sm' }: { url?: string | null; active: boolean; size?: 'sm' | 'lg' }) {
  const [failed, setFailed] = useState(false);
  const src = url && !failed ? getImageUrl(url) : '';
  const sizeClass = size === 'lg' ? 'h-12 w-12' : 'h-10 w-10';
  if (src) {
    return (
      <img
        src={src}
        alt=""
        onError={() => setFailed(true)}
        className={`${sizeClass} shrink-0 rounded-lg object-cover ring-1 ring-black/5`}
        loading="lazy"
      />
    );
  }
  return (
    <span
      className={`${sizeClass} flex shrink-0 items-center justify-center rounded-lg ${
        active ? 'bg-rose-100 text-primary' : 'bg-orange-50 text-orange-500'
      }`}
    >
      <FiZap size={size === 'lg' ? 18 : 15} aria-hidden="true" />
    </span>
  );
}

export function SpinWheel() {
  const { t } = useTranslation('loyalty');
  const [configs, setConfigs] = useState<SpinConfigDto[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [spinning, setSpinning] = useState(false);
  const [ticketsToConvert, setTicketsToConvert] = useState(1);
  const [converting, setConverting] = useState(false);
  const [historyVersion, setHistoryVersion] = useState(0);
  const [result, setResult] = useState<SpinResultDto | null>(null);
  const [spinError, setSpinError] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [burstKey, setBurstKey] = useState(0);
  const [resultPopup, setResultPopup] = useState<SpinResultDto | null>(null);
  const [failedBgUrl, setFailedBgUrl] = useState<string | null>(null);
  const [isWheelSelectorOpen, setIsWheelSelectorOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const mounted = useRef(true);
  const spinLockRef = useRef(false);
  const wheelRef = useRef<HTMLDivElement>(null);
  const rotationRef = useRef(0);
  const rafRef = useRef<number | null>(null);
  const resolveSpinRef = useRef<(() => void) | null>(null);
  const convertRef = useRef<HTMLDivElement>(null);
  const convertInputRef = useRef<HTMLInputElement>(null);
  const selectorRef = useRef<HTMLDivElement>(null);

  const scrollToConvert = () => {
    convertRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    window.setTimeout(() => convertInputRef.current?.focus({ preventScroll: true }), 350);
  };

  // Đóng dropdown chọn vòng quay khi bấm ra ngoài
  useEffect(() => {
    if (!isWheelSelectorOpen) return;
    const onPointerDown = (event: MouseEvent | TouchEvent) => {
      if (selectorRef.current && !selectorRef.current.contains(event.target as Node)) {
        setIsWheelSelectorOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('touchstart', onPointerDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('touchstart', onPointerDown);
    };
  }, [isWheelSelectorOpen]);

  const config = configs.find((item) => item.programId === selectedId) ?? configs[0] ?? null;

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      resolveSpinRef.current?.();
      resolveSpinRef.current = null;
    };
  }, []);

  useEffect(() => {
    setCopiedCode(false);
  }, [result?.voucherCode]);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const programs = await loyaltyService.getSpinPrograms();
      if (!mounted.current) return;
      setConfigs(programs);
      setSelectedId((current) =>
        current && programs.some((program) => program.programId === current)
          ? current
          : programs[0]?.programId ?? null
      );
    } catch (err) {
      if (!mounted.current) return;
      setLoadError(getApiError(err, t('loadFailed')));
    } finally {
      if (mounted.current) setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  const patchConfig = (programId: string, patch: Partial<SpinConfigDto>) =>
    setConfigs((current) =>
      current.map((item) => (item.programId === programId ? { ...item, ...patch } : item))
    );

  const selectProgram = (programId: string) => {
    if (spinning || converting || programId === config?.programId) return;
    setSelectedId(programId);
    setTicketsToConvert(1);
    setResult(null);
    setResultPopup(null);
    setSpinError(null);
    rotationRef.current = 0;
    if (wheelRef.current) wheelRef.current.style.transform = 'rotate(0deg)';
    setIsWheelSelectorOpen(false);
  };

  const handleConvert = async () => {
    if (!config || converting || ticketsToConvert < 1) return;
    setConverting(true);
    try {
      const available = await loyaltyService.convertPointsToTickets(config.programId, ticketsToConvert);
      patchConfig(config.programId, {
        availableTickets: available,
        ticketsConvertedToday: config.ticketsConvertedToday + ticketsToConvert,
        pointBalance: config.pointBalance - ticketsToConvert * config.pointsPerTicket,
      });
      notifyLoyaltyPointsChanged();
      toast.success(t('spinConvertSuccess', { count: ticketsToConvert }));
      setTicketsToConvert(1);
    } catch (err) {
      toast.error(getApiError(err, t('spinConvertFailed')));
    } finally {
      if (mounted.current) setConverting(false);
    }
  };

  const spinTo = (target: number, duration: number) =>
    new Promise<void>((resolve) => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      resolveSpinRef.current = resolve;
      const from = rotationRef.current;
      const startedAt = performance.now();

      const step = (now: number) => {
        if (!mounted.current) {
          rafRef.current = null;
          resolveSpinRef.current = null;
          resolve();
          return;
        }
        const progress = Math.min(1, (now - startedAt) / duration);
        const eased = easeInOutSine(progress);
        const value = from + (target - from) * eased;
        rotationRef.current = value;
        if (wheelRef.current) {
          wheelRef.current.style.transform = `rotate(${value}deg)`;
        }
        if (progress < 1) {
          rafRef.current = requestAnimationFrame(step);
        } else {
          rafRef.current = null;
          resolveSpinRef.current = null;
          resolve();
        }
      };

      rafRef.current = requestAnimationFrame(step);
    });

  const handleSpin = async () => {
    if (!config || spinLockRef.current || spinning || config.availableTickets < 1 || config.prizes.length === 0) return;
    spinLockRef.current = true;

    setSpinning(true);
    setResult(null);
    setResultPopup(null);
    setSpinError(null);
    setBurstKey((k) => k + 1);

    const programId = config.programId;
    const prizes = config.prizes;
    try {
      const response = await loyaltyService.spin(programId, crypto.randomUUID());

      const index = prizes.findIndex((prize) => prize.id === response.prizeId);

      if (index < 0) {
        // Không tìm thấy ô trúng: hiển thị kết quả từ server và tải lại cấu hình, không dừng giả ở ô 0.
        if (!mounted.current) return;
        setResult(response);
        setResultPopup(response);
        setHistoryVersion((version) => version + 1);
        notifyLoyaltyPointsChanged();
        await load();
        return;
      }

      const segment = 360 / prizes.length;
      const jitter = (Math.random() - 0.5) * segment * 0.45;
      const targetMod = normalizeWheelDegree(-(index * segment + segment / 2 + jitter));
      const currentMod = normalizeWheelDegree(rotationRef.current);
      const delta = normalizeWheelDegree(targetMod - currentMod);
      const target = rotationRef.current + 360 * EXTRA_TURNS + delta;

      // Bánh luôn quay thật bằng rAF kể cả khi prefers-reduced-motion; chỉ tắt hiệu ứng trang trí.
      await spinTo(target, SPIN_DURATION);
      if (!mounted.current) return;

      setResult(response);
      setResultPopup(response);
      setHistoryVersion((version) => version + 1);
      patchConfig(response.programId, {
        availableTickets:
          response.remainingTickets + (response.prizeType === 'SpinTicket' ? response.spinTickets : 0),
        spinsToday: config.spinsToday + 1,
        pointBalance: config.pointBalance + response.points,
      });
      notifyLoyaltyPointsChanged();
    } catch (err) {
      if (mounted.current) setSpinError(getApiError(err, t('spinFailed')));
    } finally {
      spinLockRef.current = false;
      if (mounted.current) setSpinning(false);
    }
  };

  const handleCopyCode = async (code: string) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(code);
      } else {
        const input = document.createElement('textarea');
        input.value = code;
        input.style.position = 'fixed';
        input.style.opacity = '0';
        document.body.appendChild(input);
        input.select();
        const copied = document.execCommand('copy');
        input.remove();
        if (!copied) return;
      }
      if (mounted.current) setCopiedCode(true);
    } catch {
      // Trình duyệt chặn clipboard: vẫn để mã hiển thị để user tự sao chép.
    }
  };

  const closeResultPopup = () => {
    setResultPopup(null);
    // Tắt làm mờ các múi để vòng quay sáng rõ trở lại
    setResult(null);
  };
  const spinAgainFromPopup = () => {
    closeResultPopup();
    void handleSpin();
  };
  const convertFromPopup = () => {
    closeResultPopup();
    scrollToConvert();
  };

  if (loading) {
    return (
      <div className="rounded-3xl border-2 border-white bg-white/90 p-4 shadow-sm">
        <div className="h-5 w-40 animate-pulse rounded bg-rose-50" />
        <div className="wheel-size mx-auto mt-4 aspect-square animate-pulse rounded-full bg-rose-50" />
        <div className="mt-4 h-12 animate-pulse rounded-xl bg-rose-100/70" />
      </div>
    );
  }

  if (loadError && !config) {
    return (
      <div className="rounded-3xl border-2 border-white bg-white/90 p-4 shadow-sm sm:p-5">
        <h3 className="flex items-center gap-2 text-base font-semibold text-text">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 to-rose-500 text-white shadow-sm">
            <FiZap size={16} aria-hidden="true" />
          </span>
          {t('spinTitle')}
        </h3>
        <div className="mt-4 rounded-xl border border-rose-100 bg-rose-50/60 px-4 py-4 text-sm text-text-muted">
          <div className="flex items-start gap-2">
            <FiAlertCircle className="mt-0.5 shrink-0 text-primary" aria-hidden="true" />
            <p>{loadError}</p>
          </div>
          <button
            type="button"
            onClick={() => void load()}
            className="mt-3 inline-flex min-h-11 cursor-pointer items-center rounded-xl bg-white px-4 py-2 text-sm font-semibold text-primary ring-1 ring-rose-200 transition hover:bg-rose-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {t('retry', { ns: 'common', defaultValue: 'Thử lại' })}
          </button>
        </div>
      </div>
    );
  }

  if (!config) {
    return (
      <div className="rounded-3xl border-2 border-white bg-white/90 p-4 shadow-sm sm:p-5">
        <h3 className="flex items-center gap-2 text-base font-semibold text-text">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 to-rose-500 text-white shadow-sm">
            <FiZap size={16} aria-hidden="true" />
          </span>
          {t('spinTitle')}
        </h3>
        <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          {t('spinPaused')}
        </div>
      </div>
    );
  }

  const canSpin =
    config.enabled &&
    !spinning &&
    config.availableTickets > 0 &&
    config.prizes.length > 0 &&
    (config.dailySpinLimit === 0 || config.spinsToday < config.dailySpinLimit);

  const maxConvertibleByPoints =
    config.pointsPerTicket > 0 ? Math.floor(config.pointBalance / config.pointsPerTicket) : 0;
  const remainingConvertToday =
    config.maxTicketsPerDayFromPoints > 0
      ? Math.max(0, config.maxTicketsPerDayFromPoints - config.ticketsConvertedToday)
      : Number.POSITIVE_INFINITY;
  const maxTickets = Math.max(0, Math.min(maxConvertibleByPoints, remainingConvertToday));
  const remainingSpins =
    config.dailySpinLimit > 0 ? Math.max(0, config.dailySpinLimit - config.spinsToday) : null;

  const isWin = !!result && result.prizeType !== 'None';
  const outOfTickets = !spinning && config.availableTickets < 1;
  const limitReached =
    !spinning && !outOfTickets && config.dailySpinLimit > 0 && config.spinsToday >= config.dailySpinLimit;
  const centerLabel = outOfTickets
    ? t('spinWheelCenterConvert', { defaultValue: 'Đổi vé' })
    : limitReached
      ? t('spinLimitReachedShort', { defaultValue: 'Hết lượt' })
      : t('spinWheelCenterSpin', { defaultValue: 'Quay' });
  const bannerSrc = config.bannerImageUrl ? getImageUrl(config.bannerImageUrl) : '';
  const showBgImage = !!bannerSrc && failedBgUrl !== bannerSrc;
  const displayTitle = config.headerTitle || t('spinTitle');
  const displaySubtitle = config.headerSubtitle || t('spinSubtitle');
  const canQuickConvert = outOfTickets && maxTickets >= 1;
  const spinCtaLabel = spinning
    ? t('spinning')
    : outOfTickets
      ? t('spinNoTicketsShort', { defaultValue: 'Hết vé' })
      : limitReached
        ? t('spinLimitReachedShort', { defaultValue: 'Hết lượt' })
        : t('spinButton');
  const ctaButton = canQuickConvert ? (
    <button
      type="button"
      onClick={scrollToConvert}
      className="inline-flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-500 via-orange-500 to-orange-600 px-4 py-3 text-sm font-bold text-white shadow-lg shadow-orange-900/20 transition hover:brightness-105 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
    >
      <FiRefreshCw size={16} aria-hidden="true" />
      {t('spinConvertQuick', { defaultValue: 'Đổi điểm lấy vé ngay' })}
    </button>
  ) : (
    <button
      type="button"
      onClick={handleSpin}
      disabled={!canSpin}
      className="inline-flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-rose-600 via-rose-500 to-amber-500 px-4 py-3 text-sm font-bold text-white shadow-lg shadow-rose-900/15 transition hover:brightness-105 active:scale-[0.99] disabled:cursor-not-allowed disabled:from-stone-200 disabled:via-stone-200 disabled:to-stone-200 disabled:text-stone-500 disabled:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
    >
      <FiZap aria-hidden="true" className={spinning ? 'animate-pulse motion-reduce:animate-none' : ''} />
      {spinCtaLabel}
    </button>
  );

  return (
    <div className="rounded-3xl border-2 border-white bg-white/90 px-3.5 pb-6 pt-3.5 shadow-[0_12px_32px_-18px_rgba(244,63,94,0.35)] sm:p-5 md:grid md:h-full md:min-h-0 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:items-stretch md:gap-x-4 md:overflow-hidden md:p-0">
      {/* Cột trái: khung nền poster chương trình + thanh chọn vòng quay + bánh xe */}
      <div className="relative flex min-w-0 flex-col items-center overflow-hidden rounded-2xl bg-gradient-to-br from-amber-50 via-orange-50 to-rose-50 p-3 sm:p-4 md:h-full md:min-h-0">
        {showBgImage && (
          <>
            <img
              src={bannerSrc}
              alt=""
              className="pointer-events-none absolute inset-0 h-full w-full object-cover"
              onError={() => setFailedBgUrl(bannerSrc)}
            />
            <div className="pointer-events-none absolute inset-0 bg-black/15" aria-hidden="true" />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/25 via-transparent to-black/10" aria-hidden="true" />
          </>
        )}
        <div className="relative z-10 flex w-full flex-col items-center md:h-full md:min-h-0 md:justify-between">
        {!config.enabled ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            {t('spinPaused')}
          </div>
        ) : (
          <>
            {/* Thẻ chọn vòng quay: nền trắng sạch, thumbnail bên trái (không đè ảnh poster) */}
            <div ref={selectorRef} className="relative mb-2 w-full">
              <div className="overflow-hidden rounded-xl border border-white/30 bg-black/15 p-2.5 shadow-sm backdrop-blur-[2px]">
                {/* Dòng 1: thumbnail chương trình + tên vòng quay đầy đủ (tối đa 2 dòng) */}
                <div className="flex items-start gap-2.5">
                  <ProgramThumb url={config.bannerImageUrl} active size="lg" />
                  <p className="line-clamp-2 min-w-0 flex-1 break-words text-sm font-semibold leading-snug text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]">
                    {config.name || displayTitle}
                  </p>
                </div>

                {/* Dòng 2: badge vé bên trái; Thể lệ + Đổi vòng quay bên phải */}
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <span className="whitespace-nowrap rounded-full border border-amber-400/30 bg-amber-500/20 px-2 py-1 text-[11px] font-semibold text-amber-200">
                    {t('spinTicketsCount', { count: config.availableTickets })}
                  </span>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setInfoOpen(true)}
                      aria-label={t('spinInfoTitle', { defaultValue: 'Thể lệ' })}
                      className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold text-white/90 drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)] transition hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <FiInfo size={13} aria-hidden="true" />
                      {t('spinInfoTitle', { defaultValue: 'Thể lệ' })}
                    </button>
                    {configs.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setIsWheelSelectorOpen((open) => !open)}
                        disabled={spinning || converting}
                        aria-expanded={isWheelSelectorOpen}
                        aria-haspopup="listbox"
                        className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-white/25 bg-white/15 px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-white/25 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        {t('spinChangeWheel', { defaultValue: 'Đổi vòng quay' })}
                        <FiChevronDown
                          size={14}
                          aria-hidden="true"
                          className={`transition-transform duration-200 ${isWheelSelectorOpen ? 'rotate-180' : ''}`}
                        />
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {isWheelSelectorOpen && configs.length > 1 && (
                <div
                  role="listbox"
                  className="absolute left-0 right-0 top-full z-30 mt-2 max-h-56 overflow-y-auto rounded-xl border border-orange-100 bg-white/95 p-1 shadow-2xl backdrop-blur-md"
                >
                  {configs.map((program) => {
                    const active = program.programId === config.programId;
                    return (
                      <button
                        key={program.programId}
                        type="button"
                        role="option"
                        aria-selected={active}
                        onClick={() => selectProgram(program.programId)}
                        disabled={spinning || converting}
                        className={`flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                          active ? 'bg-rose-50 text-primary' : 'text-text hover:bg-surface-muted'
                        }`}
                      >
                        <ProgramThumb url={program.bannerImageUrl} active={active} />
                        <span className="min-w-0 flex-1">
                          <span className="line-clamp-2 block break-words text-xs font-bold leading-snug">{program.name}</span>
                          <span className="mt-0.5 block text-[10px] font-medium text-text-subtle">
                            {t('spinTicketsCount', { count: program.availableTickets })}
                          </span>
                        </span>
                        {active && <FiCheck size={15} className="shrink-0 text-amber-500" aria-hidden="true" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="wheel-size relative mx-auto mb-5 aspect-square w-full md:mb-0 md:h-[260px] md:w-[260px]">
              <WheelEffects spinning={spinning} celebrate={isWin} burstKey={burstKey} />

              <WheelGraphic
                prizes={config.prizes}
                winningPrizeId={result?.prizeId ?? null}
                showResult={!!result && !spinning}
                wheelRef={wheelRef}
                spinning={spinning}
                label={config.name || t('spinTitle')}
              />

              {/* Nút giữa nằm ngoài wheelRef nên không xoay theo bánh, là tâm kim cố định */}
              <div className="absolute inset-0 z-20 flex items-center justify-center">
                <button
                  type="button"
                  onClick={() => {
                    if (outOfTickets) {
                      scrollToConvert();
                      return;
                    }
                    void handleSpin();
                  }}
                  disabled={!config.enabled || spinning || limitReached || config.prizes.length === 0}
                  aria-label={
                    spinning
                      ? t('spinning')
                      : outOfTickets
                        ? t('spinWheelCenterConvert', { defaultValue: 'Đổi vé' })
                        : t('spinWheelCenterSpin', { defaultValue: 'Quay' })
                  }
                  className={`flex h-16 w-16 cursor-pointer flex-col items-center justify-center rounded-full border-[3px] border-white text-center text-[10px] font-extrabold uppercase leading-[1.05] tracking-tight transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed sm:h-[4.75rem] sm:w-[4.75rem] sm:text-[11px] ${
                    outOfTickets
                      ? 'bg-gradient-to-br from-amber-300 via-amber-400 to-orange-500 text-white shadow-[0_10px_22px_-6px_rgba(217,119,6,0.75),inset_0_-3px_6px_rgba(120,53,0,0.3),inset_0_3px_6px_rgba(255,255,255,0.45)] hover:scale-[1.05] active:scale-95'
                      : limitReached
                        ? 'bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-[0_10px_22px_-6px_rgba(217,119,6,0.75),inset_0_-3px_6px_rgba(120,53,0,0.3),inset_0_3px_6px_rgba(255,255,255,0.45)]'
                        : 'bg-gradient-to-br from-rose-500 via-red-500 to-orange-500 text-white shadow-[0_12px_24px_-8px_rgba(220,38,38,0.8),inset_0_-3px_6px_rgba(120,33,0,0.35),inset_0_3px_6px_rgba(255,255,255,0.45)] hover:scale-[1.05] active:scale-95'
                  } ${canSpin && !spinning ? 'animate-pulse motion-reduce:animate-none' : ''} ${spinning ? 'animate-pulse motion-reduce:animate-none' : ''}`}
                >
                  {centerLabel}
                </button>
              </div>
            </div>

            {/* Một hàng trạng thái gom điểm + lượt/cvé (mobile; desktop hiển thị bảng bên phải) */}
            <div className="mb-3 mt-3 flex flex-wrap items-center justify-center gap-2 text-[11px] md:hidden">
              <span className="rounded-full bg-rose-50 px-3 py-1.5 font-semibold text-primary ring-1 ring-rose-200">
                {t('spinPointBalance', { count: config.pointBalance })}
              </span>
              <span className="rounded-full bg-amber-50 px-3 py-1.5 font-semibold text-amber-800 ring-1 ring-amber-200">
                {remainingSpins !== null
                  ? t('spinRemainingSpins', { count: remainingSpins })
                  : t('spinTicketsCount', { count: config.availableTickets })}
              </span>
            </div>

            {(outOfTickets || limitReached) && (
              <div className="mb-3 flex flex-col items-center gap-2 text-center md:hidden">
                <p className="text-[11px] leading-relaxed text-text-muted">
                  {outOfTickets ? t('spinNoTickets') : t('spinLimitReachedHint', { defaultValue: 'Bạn đã hết lượt quay hôm nay. Quay lại ngày mai nhé.' })}
                </p>
                {outOfTickets && (
                  <button
                    type="button"
                    onClick={scrollToConvert}
                    className="inline-flex min-h-10 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-amber-500 to-orange-500 px-4 py-2 text-xs font-bold text-white shadow-md shadow-amber-500/25 transition hover:brightness-105 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
                  >
                    <FiRefreshCw size={13} aria-hidden="true" />
                    {t('spinConvertQuick', { defaultValue: 'Đổi điểm lấy vé ngay' })}
                  </button>
                )}
              </div>
            )}

          </>
        )}
        </div>
      </div>

      {/* Cột phải: cuộn độc lập trên desktop; mobile nằm dưới vòng quay */}
      <div className="mt-4 min-w-0 space-y-4 md:col-start-2 md:mt-0 md:h-full md:min-h-0 md:overflow-y-auto md:py-4 md:pl-2 md:pr-2">
        {/* Desktop CTA */}
        <div className="hidden md:block">{ctaButton}</div>

        {result && (
          <div className={`wheel-result-in rounded-2xl border px-4 py-3 text-center ${isWin ? 'border-amber-200 bg-gradient-to-br from-amber-50 to-rose-50' : 'border-stone-200 bg-stone-50'}`}>
            <p className={`text-sm font-bold ${isWin ? 'text-primary' : 'text-text'}`}>
              {isWin ? t('spinResultWin', { prize: capitalizePrizeLabel(result.label) }) : t('spinResultTryAgain')}
            </p>
            {isWin && (
              <div className="mt-2 flex flex-col items-center gap-1.5">
                <div className="flex flex-wrap justify-center gap-1.5 text-[11px] font-semibold text-amber-800">
                  {result.points > 0 && <span className="rounded-full bg-amber-100 px-2.5 py-1">{t('rewardPoints', { count: result.points })}</span>}
                  {result.spinTickets > 0 && <span className="rounded-full bg-amber-100 px-2.5 py-1">{t('rewardTickets', { count: result.spinTickets })}</span>}
                </div>
                {result.voucherCode && (
                  <div className="flex flex-wrap items-center justify-center gap-1.5">
                    <span className="rounded-full bg-rose-100 px-2.5 py-1 font-mono text-xs font-semibold text-rose-700">
                      {t('spinVoucherCode')}: {result.voucherCode}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleCopyCode(result.voucherCode ?? '')}
                      className="inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-primary ring-1 ring-rose-200 transition hover:bg-rose-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      aria-label={t('voucherCopy')}
                    >
                      {copiedCode ? <FiCheck size={12} aria-hidden="true" /> : <FiCopy size={12} aria-hidden="true" />}
                      <span>{copiedCode ? t('spinCodeCopied', { defaultValue: 'Đã sao chép' }) : t('voucherCopy')}</span>
                    </button>
                  </div>
                )}
              </div>
            )}
            {!isWin && <p className="mt-1 text-xs text-text-muted">{t('spinTryAgainHint', { defaultValue: 'Đừng buồn, bạn vẫn có thể thử lại ở lượt sau.' })}</p>}
          </div>
        )}

        {spinError && !spinning && (
          <div role="alert" className="wheel-result-in rounded-2xl border border-rose-200 bg-rose-50/80 px-4 py-3 text-center text-sm text-rose-800">
            <p className="inline-flex items-center justify-center gap-2 font-medium">
              <FiAlertCircle size={16} aria-hidden="true" />
              {spinError}
            </p>
            <button
              type="button"
              onClick={handleSpin}
              disabled={!canSpin}
              className="mt-2 inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-semibold text-primary ring-1 ring-rose-200 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <FiRefreshCw size={13} aria-hidden="true" />
              {t('retry', { ns: 'common', defaultValue: 'Thử lại' })}
            </button>
          </div>
        )}

        <div className="hidden rounded-2xl border border-rose-100 bg-gradient-to-br from-rose-50/80 to-amber-50/60 p-4 ring-1 ring-white md:block">
          <h4 className="text-xs font-bold uppercase tracking-[0.14em] text-primary">{t('spinTitle')}</h4>
          <p className="mt-1 text-xs leading-relaxed text-text-muted">{displaySubtitle}</p>
          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-white px-2 py-2.5 ring-1 ring-rose-100">
              <p className="text-base font-extrabold text-primary">{config.pointBalance}</p>
              <p className="text-[10px] font-medium text-text-muted">{t('spinPointsLabel')}</p>
            </div>
            <div className="rounded-xl bg-white px-2 py-2.5 ring-1 ring-amber-100">
              <p className="text-base font-extrabold text-amber-700">{config.availableTickets}</p>
              <p className="text-[10px] font-medium text-text-muted">{t('spinTicketsLabel')}</p>
            </div>
            <div className="rounded-xl bg-white px-2 py-2.5 ring-1 ring-stone-200">
              <p className="text-base font-extrabold text-text">
                {remainingSpins !== null ? remainingSpins : config.dailySpinLimit > 0 ? 0 : '∞'}
              </p>
              <p className="text-[10px] font-medium text-text-muted">{t('spinTurnsLeftLabel')}</p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-surface-muted/40 p-3">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-text-subtle">{t('spinPrizeListTitle', { defaultValue: 'Danh sách giải' })}</p>
          <ul className="mt-3 space-y-2">
            {config.prizes.map((prize, index) => (
              <li key={prize.id} title={capitalizePrizeLabel(prize.label)} className="flex items-center gap-3 rounded-xl bg-white px-3 py-2 ring-1 ring-border/60">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm shadow-sm ring-1 ring-white/70" style={{ backgroundColor: segmentFill(prize.color, index) }} aria-hidden="true">
                  <span className="text-[#881337]">{prizeIcon(prize.prizeType)}</span>
                </span>
                <span className="flex min-w-0 flex-1 items-center gap-2 text-sm text-text">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-white"
                    style={{ backgroundColor: segmentColor(prize.color, index), boxShadow: `0 0 0 1px ${segmentColor(prize.color, index)}` }}
                    aria-hidden="true"
                  />
                  <span className="min-w-0 truncate">{capitalizePrizeLabel(prize.label)}</span>
                </span>
                <span className="shrink-0 text-[11px] font-medium text-text-subtle">
                  {prize.points > 0
                    ? t('rewardPoints', { count: prize.points })
                    : prize.spinTickets > 0
                      ? t('rewardTickets', { count: prize.spinTickets })
                      : ''}
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div ref={convertRef} className="rounded-2xl border border-amber-100 bg-gradient-to-br from-amber-50/80 to-white p-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
              <FiRefreshCw size={16} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-text">{t('spinConvertTitle')}</p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-text-muted">
                {t('spinConvertHint', {
                  points: config.pointsPerTicket,
                  max: config.maxTicketsPerDayFromPoints > 0 ? config.maxTicketsPerDayFromPoints : '∞',
                })}
              </p>
            </div>
          </div>

          <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="flex h-11 items-center self-start overflow-hidden rounded-xl border border-amber-200 bg-white">
              <button
                type="button"
                onClick={() => setTicketsToConvert((value) => Math.max(1, value - 1))}
                disabled={converting || ticketsToConvert <= 1}
                className="inline-flex h-11 w-11 cursor-pointer items-center justify-center text-base font-bold text-amber-700 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                aria-label={t('decrease', { ns: 'common', defaultValue: 'Giảm' })}
              >
                -
              </button>
              <input
                ref={convertInputRef}
                type="number"
                min={1}
                max={Math.max(1, maxTickets)}
                value={ticketsToConvert}
                onChange={(event) =>
                  setTicketsToConvert(
                    Math.max(1, Math.min(Number(event.target.value) || 1, Math.max(1, maxTickets)))
                  )
                }
                disabled={converting || maxTickets < 1}
                className="h-full w-14 border-x border-amber-100 text-center text-sm font-semibold outline-none"
                aria-label={t('spinTicketsCount', { count: ticketsToConvert })}
              />
              <button
                type="button"
                onClick={() => setTicketsToConvert((value) => Math.min(Math.max(1, maxTickets), value + 1))}
                disabled={converting || ticketsToConvert >= maxTickets}
                className="inline-flex h-11 w-11 cursor-pointer items-center justify-center text-base font-bold text-amber-700 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                aria-label={t('increase', { ns: 'common', defaultValue: 'Tăng' })}
              >
                +
              </button>
            </div>
            <button
              type="button"
              onClick={handleConvert}
              disabled={converting || maxTickets < 1}
              className="inline-flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:from-amber-600 hover:to-amber-700 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <FiRefreshCw className={converting ? 'animate-spin motion-reduce:animate-none' : ''} aria-hidden="true" />
              {t('spinConvertButton', { points: ticketsToConvert * config.pointsPerTicket })}
            </button>
          </div>
        </div>

        <SpinHistoryList refreshToken={historyVersion} />
      </div>

      {/* Mobile: CTA cố định đáy sheet, có safe-area */}
      {config.enabled && (
        <div className="loyalty-sticky-cta -mx-3.5 mt-4 px-3.5 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] md:hidden">
          {ctaButton}
        </div>
      )}

      {/* Popup kết quả quay: luôn hiển thị cho cả trúng quà lẫn không trúng */}
      <SpinResultPopup
        open={!!resultPopup}
        result={resultPopup}
        canSpinAgain={canSpin}
        canConvert={canQuickConvert}
        onSpinAgain={spinAgainFromPopup}
        onConvert={convertFromPopup}
        onClose={closeResultPopup}
      />

      {/* Popup Thể lệ: ảnh chương trình khổ lớn + mô tả */}
      <WheelInfoPopup
        open={infoOpen}
        title={config.name || displayTitle}
        subtitle={config.headerSubtitle || displaySubtitle}
        imageUrl={bannerSrc || null}
        onClose={() => setInfoOpen(false)}
      />
    </div>
  );
}
