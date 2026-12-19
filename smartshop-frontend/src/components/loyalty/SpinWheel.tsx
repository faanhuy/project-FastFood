import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { FiGift, FiRefreshCw, FiTag, FiX, FiZap } from 'react-icons/fi';
import { loyaltyService } from '../../services/loyaltyService';
import type { SpinConfigDto, SpinResultDto } from '../../types/loyalty';
import { getApiError } from '../../utils/errorHandler';
import { notifyLoyaltyPointsChanged } from '../../utils/loyaltyEvents';
import { SpinHistoryList } from './SpinHistoryList';

const SEGMENT_COLORS = ['#f43f5e', '#f59e0b', '#10b981', '#3b82f6', '#8b5cf6', '#ec4899', '#eab308', '#14b8a6'];
// Quay bằng rAF và giảm tốc đều (easeOutQuad): vận tốc giảm tuyến tính tới khi dừng.
const SPIN_DURATION = 12000;
const EXTRA_TURNS = 7;
const HEX_COLOR = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

function normalizeDegree(value: number): number {
  return ((value % 360) + 360) % 360;
}

/** Chỉ nhận màu hex hợp lệ từ admin; giá trị lạ rơi về bảng màu mặc định. */
function segmentColor(color: string | null | undefined, index: number): string {
  const value = color?.trim();
  return value && HEX_COLOR.test(value) ? value : SEGMENT_COLORS[index % SEGMENT_COLORS.length];
}

function polar(cx: number, cy: number, radius: number, angle: number) {
  const rad = (angle * Math.PI) / 180;
  return { x: cx + radius * Math.cos(rad), y: cy + radius * Math.sin(rad) };
}

function wedgePath(cx: number, cy: number, radius: number, startAngle: number, endAngle: number): string {
  const start = polar(cx, cy, radius, startAngle);
  const end = polar(cx, cy, radius, endAngle);
  const largeArc = endAngle - startAngle > 180 ? 1 : 0;
  return [
    `M ${cx} ${cy}`,
    `L ${start.x.toFixed(2)} ${start.y.toFixed(2)}`,
    `A ${radius} ${radius} 0 ${largeArc} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`,
    'Z',
  ].join(' ');
}

/** Màu chữ trắng hay nâu đậm tuỳ độ sáng nền ô, để nhãn luôn đọc được. */
function isLightColor(color: string): boolean {
  if (!HEX_COLOR.test(color)) return false;
  let hex = color.slice(1);
  if (hex.length === 3) hex = hex.split('').map((char) => char + char).join('');
  const r = parseInt(hex.slice(0, 2), 16);
  const g = parseInt(hex.slice(2, 4), 16);
  const b = parseInt(hex.slice(4, 6), 16);
  return 0.299 * r + 0.587 * g + 0.114 * b > 175;
}

function shortLabel(label: string, max = 16): string {
  return label.length > max ? `${label.slice(0, max - 1)}…` : label;
}

export function SpinWheel() {
  const { t } = useTranslation('loyalty');
  const wheelUid = useId().replace(/:/g, '');
  const [configs, setConfigs] = useState<SpinConfigDto[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [spinning, setSpinning] = useState(false);
  const [ticketsToConvert, setTicketsToConvert] = useState(1);
  const [converting, setConverting] = useState(false);
  const [historyVersion, setHistoryVersion] = useState(0);
  const mounted = useRef(true);
  const wheelRef = useRef<HTMLDivElement>(null);
  const rotationRef = useRef(0);

  const config = configs.find((item) => item.programId === selectedId) ?? configs[0] ?? null;

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const load = useCallback(async () => {
    try {
      const programs = await loyaltyService.getSpinPrograms();
      setConfigs(programs);
      setSelectedId((current) =>
        current && programs.some((program) => program.programId === current)
          ? current
          : programs[0]?.programId ?? null
      );
    } catch (err) {
      toast.error(getApiError(err, t('loadFailed')));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  /** Cập nhật đúng chương trình trong danh sách, không đụng các vòng quay khác. */
  const patchConfig = (programId: string, patch: Partial<SpinConfigDto>) =>
    setConfigs((current) =>
      current.map((item) => (item.programId === programId ? { ...item, ...patch } : item))
    );

  /** Đổi vòng quay: đưa bánh về góc 0 vì danh sách giải đã khác. */
  const selectProgram = (programId: string) => {
    if (spinning || converting || programId === config?.programId) return;
    setSelectedId(programId);
    setTicketsToConvert(1);
    rotationRef.current = 0;
    if (wheelRef.current) wheelRef.current.style.transform = 'rotate(0deg)';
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
      setConverting(false);
    }
  };

  /** Quay tới góc đích bằng rAF với easeOutQuad: chậm dần đều rồi dừng. */
  const spinTo = (target: number, spinDuration: number) =>
    new Promise<void>((resolve) => {
      const from = rotationRef.current;
      const startedAt = performance.now();

      const step = (now: number) => {
        if (!mounted.current) {
          resolve();
          return;
        }
        const progress = Math.min(1, (now - startedAt) / spinDuration);
        const eased = 1 - Math.pow(1 - progress, 2);
        const value = from + (target - from) * eased;
        rotationRef.current = value;
        if (wheelRef.current) {
          wheelRef.current.style.transform = `rotate(${value}deg)`;
        }
        if (progress < 1) requestAnimationFrame(step);
        else resolve();
      };

      requestAnimationFrame(step);
    });

  /** Thông báo nổi kết quả quay: toast giữ nguyên vị trí trang, không làm nội dung co giãn. */
  const showResultToast = (response: SpinResultDto) => {
    const isWin = response.prizeType !== 'None';
    toast.custom(
      (toastItem) => (
        <div className="w-[300px] rounded-2xl border border-rose-100 bg-white p-4 shadow-2xl">
          <div className="flex items-start justify-between gap-2">
            <p className={`text-sm font-bold ${isWin ? 'text-rose-700' : 'text-gray-700'}`}>
              {isWin ? t('spinResultWin', { prize: response.label }) : t('spinResultTryAgain')}
            </p>
            <button
              type="button"
              onClick={() => toast.dismiss(toastItem.id)}
              aria-label={t('common:close')}
              className="shrink-0 rounded-full p-1 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600"
            >
              <FiX size={14} />
            </button>
          </div>
          {(response.points > 0 || response.spinTickets > 0) && (
            <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] font-semibold text-amber-700">
              {response.points > 0 && (
                <span className="rounded-full bg-amber-100 px-2.5 py-1">
                  {t('rewardPoints', { count: response.points })}
                </span>
              )}
              {response.spinTickets > 0 && (
                <span className="rounded-full bg-amber-100 px-2.5 py-1">
                  {t('rewardTickets', { count: response.spinTickets })}
                </span>
              )}
            </div>
          )}
          {response.voucherCode && (
            <p className="mt-2 text-xs text-rose-600">
              {t('spinVoucherCode')}:{' '}
              <code className="rounded bg-rose-50 px-1.5 py-0.5 font-mono font-bold">
                {response.voucherCode}
              </code>
            </p>
          )}
        </div>
      ),
      { duration: response.voucherCode ? 15000 : isWin ? 7000 : 3000 }
    );
  };

  const handleSpin = async () => {
    if (!config || spinning || config.availableTickets < 1 || config.prizes.length === 0) return;

    setSpinning(true);

    const programId = config.programId;
    const prizes = config.prizes;
    try {
      const response = await loyaltyService.spin(programId, crypto.randomUUID());

      // Xoay nhiều vòng rồi dừng đúng ô trúng; giảm tốc do spinTo đảm nhiệm.
      const index = Math.max(0, prizes.findIndex((prize) => prize.id === response.prizeId));
      const segment = 360 / prizes.length;
      const jitter = (Math.random() - 0.5) * segment * 0.55;
      const targetMod = normalizeDegree(-(index * segment + segment / 2 + jitter));
      const currentMod = normalizeDegree(rotationRef.current);
      const delta = normalizeDegree(targetMod - currentMod);
      const target = rotationRef.current + 360 * EXTRA_TURNS + delta;

      // Luôn quay thật: trước đây bật "giảm hiệu ứng" của hệ điều hành làm bánh nhảy thẳng tới kết quả.
      await spinTo(target, SPIN_DURATION);
      if (!mounted.current) return;

      showResultToast(response);
      setHistoryVersion((version) => version + 1);
      patchConfig(response.programId, {
        availableTickets:
          response.remainingTickets + (response.prizeType === 'SpinTicket' ? response.spinTickets : 0),
        spinsToday: config.spinsToday + 1,
        pointBalance: config.pointBalance + response.points,
      });
      notifyLoyaltyPointsChanged();
    } catch (err) {
      toast.error(getApiError(err, t('spinFailed')));
    } finally {
      if (mounted.current) setSpinning(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-white rounded-2xl shadow-sm p-6 animate-pulse">
        <div className="h-5 w-40 bg-gray-100 rounded" />
        <div className="mx-auto mt-4 h-56 w-56 rounded-full bg-gray-50" />
      </div>
    );
  }

  if (!config) {
    return (
      <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-rose-50">
        <h3 className="flex items-center gap-2 text-base font-semibold text-gray-800">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-amber-400 to-rose-500 text-white shadow-sm">
            <FiZap size={15} />
          </span>
          {t('spinTitle')}
        </h3>
        <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-700">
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

  const segment = config.prizes.length > 0 ? 360 / config.prizes.length : 360;
  const labelMax = config.prizes.length > 8 ? 8 : config.prizes.length > 6 ? 10 : config.prizes.length > 4 ? 12 : 16;
  const labelFontSize = config.prizes.length > 8 ? 6 : config.prizes.length > 6 ? 7 : 8;

  return (
    <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-rose-50">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="flex items-center gap-2 text-base font-semibold text-gray-800">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-amber-400 to-rose-500 text-white shadow-sm">
              <FiZap size={15} />
            </span>
            <span className="truncate">{config.headerTitle || t('spinTitle')}</span>
          </h3>
          <p className="mt-1 text-xs text-gray-500">
            {config.headerSubtitle || t('spinSubtitle')}
          </p>
        </div>
        <span className="flex shrink-0 items-center gap-1 rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">
          <FiTag />
          {t('spinTicketsCount', { count: config.availableTickets })}
        </span>
      </div>

      {!config.enabled ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-700">
          {t('spinPaused')}
        </div>
      ) : (
        <>
          {/* Nhiều chương trình chạy song song: khách chọn vòng quay, mỗi vòng có vé riêng. */}
          {configs.length > 1 && (
            <div className="mb-4">
              <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.14em] text-gray-400">
                {t('spinChooseProgram')}
              </p>
              <div className="-mx-1 flex snap-x snap-mandatory gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {configs.map((program) => {
                  const active = program.programId === config.programId;
                  return (
                    <button
                      key={program.programId}
                      type="button"
                      onClick={() => selectProgram(program.programId)}
                      disabled={spinning || converting}
                      className={`group relative w-36 shrink-0 snap-start overflow-hidden rounded-2xl p-3 text-left transition-all duration-200 disabled:cursor-not-allowed ${
                        active
                          ? 'bg-gradient-to-br from-rose-500 via-rose-500 to-amber-500 text-white shadow-lg shadow-rose-500/30'
                          : 'bg-white text-gray-700 ring-1 ring-gray-200 hover:-translate-y-0.5 hover:shadow-md hover:ring-rose-200'
                      }`}
                    >
                      <span
                        className={`flex h-7 w-7 items-center justify-center rounded-xl ${
                          active ? 'bg-white/20 text-white' : 'bg-rose-50 text-rose-500'
                        }`}
                      >
                        <FiGift size={14} />
                      </span>
                      <span className="mt-2 block truncate text-xs font-bold">{program.name}</span>
                      <span
                        className={`mt-0.5 flex items-center gap-1 text-[10px] font-medium ${
                          active ? 'text-white/85' : 'text-gray-400'
                        }`}
                      >
                        <FiTag size={10} />
                        {t('spinTicketsCount', { count: program.availableTickets })}
                      </span>
                      {active && (
                        <span className="absolute right-2.5 top-2.5 h-1.5 w-1.5 rounded-full bg-white shadow-[0_0_0_3px_rgba(255,255,255,0.25)]" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {config.bannerImageUrl && (
            <img
              src={config.bannerImageUrl}
              alt=""
              className="mb-4 h-28 w-full rounded-xl object-cover"
            />
          )}

          {/* Vòng quay: bánh xoay bằng rAF, mũi tên ở tâm đứng yên chỉ ô trúng. */}
          <div className="relative mx-auto mb-5 h-64 w-64 sm:h-72 sm:w-72">
            <div
              className={`absolute inset-0 overflow-hidden rounded-full bg-gradient-to-br from-rose-400 via-amber-300 to-rose-500 p-[7px] transition-shadow ${
                spinning
                  ? 'shadow-[0_0_45px_rgba(244,63,94,0.55)]'
                  : 'shadow-[0_18px_40px_-18px_rgba(244,63,94,0.65)]'
              }`}
            >
              <div className="h-full w-full rounded-full bg-white p-[5px]">
                <div
                  ref={wheelRef}
                  className="relative h-full w-full overflow-hidden rounded-full will-change-transform"
                >
                  <svg viewBox="0 0 200 200" className="h-full w-full" role="img" aria-label={t('spinTitle')}>
                    <defs>
                      <radialGradient id={`${wheelUid}-depth`} cx="50%" cy="42%" r="62%">
                        <stop offset="0%" stopColor="#ffffff" stopOpacity="0.35" />
                        <stop offset="65%" stopColor="#ffffff" stopOpacity="0" />
                        <stop offset="100%" stopColor="#000000" stopOpacity="0.16" />
                      </radialGradient>
                      <radialGradient id={`${wheelUid}-gloss`} cx="50%" cy="28%" r="62%">
                        <stop offset="0%" stopColor="#ffffff" stopOpacity="0.3" />
                        <stop offset="60%" stopColor="#ffffff" stopOpacity="0" />
                      </radialGradient>
                    </defs>

                    {config.prizes.length === 1 ? (
                      <circle cx="100" cy="100" r="94" fill={segmentColor(config.prizes[0].color, 0)} />
                    ) : (
                      config.prizes.map((prize, index) => {
                        const startAngle = -90 + index * segment;
                        const color = segmentColor(prize.color, index);
                        return (
                          <path
                            key={prize.id}
                            d={wedgePath(100, 100, 94, startAngle, startAngle + segment)}
                            fill={color}
                            stroke="#ffffff"
                            strokeWidth="1.2"
                          />
                        );
                      })
                    )}

                    {/* Chấm sáng ở vành giúp vòng quay có nhịp và dễ nhìn ô hơn. */}
                    {config.prizes.length > 1 &&
                      config.prizes.map((prize, index) => {
                        const dot = polar(100, 100, 88, -90 + index * segment + segment / 2);
                        return (
                          <circle
                            key={`dot-${prize.id}`}
                            cx={dot.x}
                            cy={dot.y}
                            r="1.7"
                            fill="#ffffff"
                            opacity="0.75"
                          />
                        );
                      })}

                    <circle cx="100" cy="100" r="94" fill={`url(#${wheelUid}-depth)`} pointerEvents="none" />
                    <circle cx="100" cy="100" r="94" fill={`url(#${wheelUid}-gloss)`} pointerEvents="none" />

                    {config.prizes.map((prize, index) => {
                      const color = segmentColor(prize.color, index);
                      const labelAngle = -90 + index * segment + segment / 2;
                      const flip = normalizeDegree(labelAngle) > 90 && normalizeDegree(labelAngle) < 270;
                      const light = isLightColor(color);
                      return (
                        <g
                          key={`label-${prize.id}`}
                          transform={`rotate(${labelAngle + 90 + (flip ? 180 : 0)} 100 100)`}
                          pointerEvents="none"
                        >
                          <text
                            x="100"
                            y={flip ? 150 : 50}
                            textAnchor="middle"
                            dominantBaseline="middle"
                            fontSize={labelFontSize}
                            fontWeight="800"
                            letterSpacing="0.2"
                            fill={light ? '#7c2d12' : '#ffffff'}
                            stroke={light ? 'rgba(255,255,255,0.65)' : 'rgba(0,0,0,0.2)'}
                            strokeWidth="0.5"
                            paintOrder="stroke"
                          >
                            {shortLabel(prize.label, labelMax)}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </div>
              </div>
            </div>

            {/* Hub tâm: mũi tên chỉ ô trúng, bấm để quay. */}
            <button
              type="button"
              onClick={handleSpin}
              disabled={!canSpin}
              aria-label={t('spinButton')}
              title={t('spinButton')}
              className={`absolute left-1/2 top-1/2 z-10 flex h-20 w-20 -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center gap-1 rounded-full bg-white shadow-[0_8px_24px_rgba(190,18,60,0.35)] ring-4 transition-all hover:ring-rose-500/50 active:scale-95 disabled:cursor-not-allowed disabled:opacity-80 sm:h-24 sm:w-24 ${
                spinning ? 'animate-pulse ring-rose-500/60' : 'ring-rose-500/25'
              }`}
            >
              <span
                className={`h-0 w-0 border-x-[8px] border-b-[13px] border-x-transparent border-b-rose-500 ${
                  spinning ? 'animate-pulse' : ''
                }`}
              />
              <span className="px-1 text-center text-[9px] font-extrabold uppercase leading-tight tracking-wide text-rose-600 sm:text-[10px]">
                {t('spinButton')}
              </span>
            </button>
          </div>

          <div className="mb-3 flex flex-wrap justify-center gap-2 text-[11px]">
            <span className="rounded-full bg-rose-50 px-3 py-1 font-medium text-rose-600">
              {t('spinPointBalance', { count: config.pointBalance })}
            </span>
            {config.dailySpinLimit > 0 && (
              <span className="rounded-full bg-gray-100 px-3 py-1 font-medium text-gray-600">
                {t('spinDailyLimit', { used: config.spinsToday, max: config.dailySpinLimit })}
              </span>
            )}
          </div>

          {!canSpin && !spinning && config.availableTickets < 1 && (
            <p className="mb-3 text-center text-xs text-amber-600">{t('spinNoTickets')}</p>
          )}

          {/* Đổi điểm thành vé */}
          <div className="rounded-2xl border border-amber-100 bg-gradient-to-br from-amber-50/80 to-white p-4">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-600">
                <FiRefreshCw size={15} />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-gray-800">{t('spinConvertTitle')}</p>
                <p className="text-[11px] text-gray-500">
                  {t('spinConvertHint', {
                    points: config.pointsPerTicket,
                    max: config.maxTicketsPerDayFromPoints > 0 ? config.maxTicketsPerDayFromPoints : '∞',
                  })}
                </p>
              </div>
            </div>

            <div className="mt-3 flex items-center gap-2">
              <div className="flex items-center overflow-hidden rounded-xl border border-amber-200 bg-white">
                <button
                  type="button"
                  onClick={() => setTicketsToConvert((value) => Math.max(1, value - 1))}
                  disabled={converting || ticketsToConvert <= 1}
                  className="px-2.5 py-2 text-sm font-bold text-amber-600 disabled:opacity-40"
                  aria-label="-"
                >
                  −
                </button>
                <input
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
                  className="w-12 border-x border-amber-100 py-1.5 text-center text-sm font-semibold outline-none"
                />
                <button
                  type="button"
                  onClick={() => setTicketsToConvert((value) => Math.min(Math.max(1, maxTickets), value + 1))}
                  disabled={converting || ticketsToConvert >= maxTickets}
                  className="px-2.5 py-2 text-sm font-bold text-amber-600 disabled:opacity-40"
                  aria-label="+"
                >
                  +
                </button>
              </div>
              <button
                type="button"
                onClick={handleConvert}
                disabled={converting || maxTickets < 1}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 px-3 py-2 text-xs font-semibold text-white shadow-sm transition hover:from-amber-600 hover:to-amber-700 disabled:opacity-50"
              >
                <FiRefreshCw className={converting ? 'animate-spin' : ''} />
                {t('spinConvertButton', { points: ticketsToConvert * config.pointsPerTicket })}
              </button>
            </div>
          </div>

          <SpinHistoryList refreshToken={historyVersion} />
        </>
      )}
    </div>
  );
}
