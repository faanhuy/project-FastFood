import { useMemo, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import type { SpinPrizePublicDto } from '../../types/loyalty';
import {
  getWheelSegmentLabel,
  segmentFill,
  splitWheelLabel,
} from './wheelConfig';
import { segmentTextColor } from './wheelColors';

const LABEL_RADIUS = 64; // nằm giữa bán kính 38..90 của ô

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

function normalizeDegree(value: number): number {
  return ((value % 360) + 360) % 360;
}

function prizeIcon(type: string): string {
  switch (type) {
    case 'Points': return '✦';
    case 'Voucher': return '🎫';
    case 'SpinTicket': return '⟳';
    case 'Product': return '🎁';
    default: return '';
  }
}

export interface WheelGraphicProps {
  prizes: SpinPrizePublicDto[];
  /** id giải trúng để làm nổi bật sau khi dừng; null = bình thường */
  winningPrizeId?: string | null;
  showResult: boolean;
  wheelRef: RefObject<HTMLDivElement | null>;
  spinning: boolean;
  label: string;
}

export function WheelGraphic({ prizes, winningPrizeId, showResult, wheelRef, spinning, label }: WheelGraphicProps) {
  const { t } = useTranslation('loyalty');
  const segment = prizes.length > 0 ? 360 / prizes.length : 360;
  const dots = useMemo(() => Array.from({ length: 16 }, (_, i) => i), []);

  const labels = useMemo(() => {
    const counts = new Map<string, number>();
    prizes.forEach((prize) => {
      const key = prize.label.trim().toLowerCase();
      counts.set(key, (counts.get(key) ?? 0) + 1);
    });
    const noneCount = prizes.filter((p) => p.prizeType === 'None').length;
    const compact = prizes.length > 8;

    const texts = prizes.map((prize) =>
      getWheelSegmentLabel(prize, t, {
        compact,
        duplicate: (counts.get(prize.label.trim().toLowerCase()) ?? 0) > 1,
        repeatedMiss: prize.prizeType === 'None' && noneCount > 1,
      })
    );

    const countBase = prizes.length <= 3 ? 8.2 : prizes.length <= 6 ? 7.6 : prizes.length <= 8 ? 7.1 : 7.1;
    const longest = Math.max(...texts.map((s) => s.length), 1);
    const lengthFactor = longest > 11 ? 0.92 : 1;
    // viewBox 200: 7.1 đơn vị ≥ 10px ở vòng 288px (màn 360px)
    const fontSize = Math.max(7.1, countBase * lengthFactor);
    const maxChars = Math.min(14, Math.max(10, Math.floor(52 / (fontSize * 0.56))));
    const lineHeight = fontSize + 1.4;

    return prizes.map((prize, i) => {
      const showIcon = !compact && (prize.prizeType === 'Voucher' || prize.prizeType === 'Product' || prize.prizeType === 'SpinTicket');
      return {
        text: texts[i],
        lines: splitWheelLabel(texts[i], maxChars),
        fontSize,
        lineHeight,
        showIcon,
      };
    });
  }, [prizes, t]);

  return (
    <div className="relative z-10 mx-auto aspect-square w-full" aria-label={label} role="img">
      {/* Bezel gradient ấm + đèn LED chấm tròn phát sáng */}
      <div className="absolute inset-0 rounded-full bg-gradient-to-br from-[#fef3c7] via-[#fbbf24] to-[#fb7185] p-[12px] shadow-[0_20px_44px_-18px_rgba(190,18,60,0.55)] ring-[5px] ring-white">
        <div className="relative h-full w-full rounded-full bg-white p-[5px] ring-1 ring-rose-200/80">
          {/* 16 đèn LED chấm tròn so le, phát sáng nhẹ */}
          {dots.map((i) => {
            const angle = (i * 360) / 16;
            const rad = ((angle - 90) * Math.PI) / 180;
            const r = 46.2;
            const left = 50 + r * Math.cos(rad);
            const top = 50 + r * Math.sin(rad);
            const warm = i % 2 === 0;
            return (
              <span
                key={i}
                data-wheel-dot
                className="pointer-events-none absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-1 ring-white/70 sm:h-3 sm:w-3"
                style={{
                  left: `${left}%`,
                  top: `${top}%`,
                  backgroundColor: warm ? '#fde047' : '#fb923c',
                  boxShadow: warm
                    ? '0 0 7px 1.5px rgba(253,224,71,0.95), 0 0 0 1px rgba(255,255,255,0.75)'
                    : '0 0 7px 1.5px rgba(251,146,60,0.95), 0 0 0 1px rgba(255,255,255,0.75)',
                  opacity: warm ? 1 : 0.55,
                  animation: spinning
                    ? undefined
                    : `wheel-dot 2.6s ease-in-out ${warm ? 0 : 1.3}s infinite`,
                }}
                aria-hidden="true"
              />
            );
          })}

          <div ref={wheelRef} className="relative h-full w-full overflow-hidden rounded-full will-change-transform">
            <svg viewBox="0 0 200 200" className="h-full w-full">
              {prizes.length === 1 ? (
                <circle cx="100" cy="100" r="96" fill={segmentFill(prizes[0].color, 0)} stroke="#ffffff" strokeWidth="3.5" />
              ) : (
                prizes.map((prize, index) => {
                  const startAngle = -90 + index * segment;
                  const dimmed = showResult && winningPrizeId ? prize.id !== winningPrizeId : false;
                  return (
                    <path
                      key={prize.id}
                      d={wedgePath(100, 100, 96, startAngle, startAngle + segment)}
                      fill={segmentFill(prize.color, index)}
                      style={{ opacity: dimmed ? 0.4 : 1, transition: 'opacity 300ms ease' }}
                      stroke="#ffffff"
                      strokeWidth="3.5"
                    />
                  );
                })
              )}

              {prizes.map((prize, index) => {
                const mid = -90 + index * segment + segment / 2;
                const norm = normalizeDegree(mid);
                // Nửa trái (90°..270°): lật thêm 180° để chữ luôn đọc được
                const flip = prizes.length > 1 && norm > 90 && norm < 270;
                const pos = polar(100, 100, LABEL_RADIUS, mid);
                const angle = flip ? mid + 180 : mid;
                const { lines, fontSize, lineHeight, showIcon } = labels[index];
                const dimmed = showResult && winningPrizeId ? prize.id !== winningPrizeId : false;
                const iconOffset = showIcon ? fontSize * 0.85 : 0;
                return (
                  <g
                    key={`label-${prize.id}`}
                    transform={`translate(${pos.x.toFixed(2)} ${pos.y.toFixed(2)}) rotate(${angle})`}
                    style={{ opacity: dimmed ? 0.4 : 1, transition: 'opacity 300ms ease' }}
                    pointerEvents="none"
                  >
                    <title>{prize.label}</title>
                    {showIcon && (
                      <text
                        x="0"
                        y={-((lines.length - 1) / 2) * lineHeight - fontSize * 0.55}
                        textAnchor="middle"
                        dominantBaseline="middle"
                        fontSize={fontSize}
                        fill={segmentTextColor(prize.color, index)}
                      >
                        {prizeIcon(prize.prizeType)}
                      </text>
                    )}
                    {lines.map((line, li) => (
                      <text
                        key={li}
                        x="0"
                        y={(li - (lines.length - 1) / 2) * lineHeight + iconOffset}
                        textAnchor="middle"
                        dominantBaseline="middle"
                        fontSize={fontSize}
                        fontWeight="800"
                        fill={segmentTextColor(prize.color, index)}
                      >
                        {line}
                      </text>
                    ))}
                  </g>
                );
              })}
            </svg>
          </div>
        </div>
      </div>

      {/* Kim (không xoay) có bóng đổ tách lớp */}
      <div className="wheel-pointer-shadow pointer-events-none absolute left-1/2 top-0 z-20 -translate-x-1/2 -translate-y-[6%]" aria-hidden="true">
        <div className={spinning ? 'wheel-pointer-tick' : ''}>
          <svg width="34" height="44" viewBox="0 0 34 44" fill="none">
            <path d="M17 43C17 43 3 24 3 14.5C3 7.044 9.268 1 17 1C24.732 1 31 7.044 31 14.5C31 24 17 43 17 43Z" fill="#f43f5e" stroke="#ffffff" strokeWidth="2.5" />
            <circle cx="17" cy="15" r="5" fill="#ffffff" fillOpacity="0.9" />
          </svg>
        </div>
      </div>
    </div>
  );
}
