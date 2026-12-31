import { useEffect, useMemo, useState } from 'react';

interface WheelEffectsProps {
  spinning: boolean;
  celebrate: boolean;
  /** tăng để phát ripple khi bấm quay */
  burstKey: number;
}

type Particle = { id: number; left: number; top?: number; size: number; delay: number; duration: number; drift: number; hue: number };

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const m = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReduced(m.matches);
    m.addEventListener?.('change', onChange);
    return () => m.removeEventListener?.('change', onChange);
  }, []);
  return reduced;
}

function useIsSmall() {
  const [small, setSmall] = useState(() => (typeof window !== 'undefined' ? window.innerWidth < 640 : false));
  useEffect(() => {
    const on = () => setSmall(window.innerWidth < 640);
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return small;
}

export function WheelEffects({ spinning, celebrate, burstKey }: WheelEffectsProps) {
  const reduced = usePrefersReducedMotion();
  const small = useIsSmall();
  const starCount = small ? 3 : 6;
  const bubbleCount = small ? 4 : 8;
  const confettiCount = small ? 18 : 36;

  const stars = useMemo<Particle[]>(
    () =>
      Array.from({ length: 6 }, (_, i) => ({
        id: i,
        left: 10 + ((i * 17) % 80),
        top: 8 + ((i * 23) % 78),
        size: 8 + (i % 3) * 4,
        delay: i * 0.45,
        duration: 1.8 + (i % 3) * 0.5,
        drift: 0,
        hue: 340,
      })),
    []
  );

  const bubbles = useMemo<Particle[]>(
    () =>
      Array.from({ length: 10 }, (_, i) => ({
        id: i,
        left: 6 + ((i * 11) % 88),
        size: 10 + (i % 4) * 6,
        delay: i * 0.55,
        duration: 4.8 + (i % 4) * 0.9,
        drift: (i % 2 === 0 ? 1 : -1) * (6 + (i % 3) * 4),
        hue: [350, 20, 330, 15, 345, 25, 355, 10, 335, 30][i],
      })),
    []
  );

  const confetti = useMemo<Particle[]>(
    () =>
      Array.from({ length: 36 }, (_, i) => ({
        id: i,
        left: 20 + ((i * 7) % 60),
        top: 35,
        size: 6 + (i % 3) * 3,
        delay: (i % 9) * 0.03,
        duration: 1.4 + (i % 5) * 0.15,
        drift: (i % 2 === 0 ? 1 : -1) * (18 + (i % 6) * 10),
        hue: [348, 38, 350, 45, 340, 25, 355, 15, 330][i % 9],
      })),
    []
  );

  const [showConfetti, setShowConfetti] = useState(false);
  useEffect(() => {
    if (!celebrate || reduced) return;
    const t1 = window.setTimeout(() => setShowConfetti(true), 0);
    const t2 = window.setTimeout(() => setShowConfetti(false), 1800);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [celebrate, reduced]);

  const [ripples, setRipples] = useState<number[]>([]);
  useEffect(() => {
    if (!burstKey || reduced) return;
    const t1 = window.setTimeout(() => setRipples((r) => [...r, burstKey]), 0);
    const t2 = window.setTimeout(() => setRipples((r) => r.filter((x) => x !== burstKey)), 900);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [burstKey, reduced]);

  return (
    <div className="pointer-events-none absolute inset-0 z-0" aria-hidden="true">
      {/* Hào quang */}
      <div
        className="absolute left-1/2 top-1/2 h-[118%] w-[118%] -translate-x-1/2 -translate-y-1/2 rounded-full"
        style={{
          background:
            'conic-gradient(from 0deg, rgba(251,113,133,0.22), rgba(255,255,255,0) 18%, rgba(253,164,175,0.28) 30%, rgba(255,255,255,0) 48%, rgba(251,113,133,0.2) 60%, rgba(255,255,255,0) 76%, rgba(253,164,175,0.24) 88%, rgba(251,113,133,0.22))',
          filter: 'blur(2px)',
          animation: reduced ? undefined : `wheel-halo-spin ${spinning ? 6 : 24}s linear infinite`,
        }}
      />
      <div
        className="absolute left-1/2 top-1/2 h-[104%] w-[104%] -translate-x-1/2 -translate-y-1/2 rounded-full"
        style={{
          background: 'radial-gradient(circle, rgba(255,241,242,0.85) 0%, rgba(254,205,211,0.35) 55%, rgba(255,255,255,0) 72%)',
        }}
      />

      {/* Sao lấp lánh */}
      {!reduced && stars.slice(0, starCount).map((s) => (
        <span
          key={`star-${s.id}`}
          className="absolute text-rose-300"
          style={{ left: `${s.left}%`, top: `${s.top}%`, fontSize: s.size, animation: `wheel-twinkle ${s.duration}s ease-in-out ${s.delay}s infinite` }}
        >
          ✦
        </span>
      ))}

      {/* Bong bóng */}
      {!reduced && bubbles.slice(0, bubbleCount).map((b) => (
        <span
          key={`bubble-${b.id}`}
          className="absolute bottom-0 rounded-full"
          style={{
            left: `${b.left}%`,
            width: b.size,
            height: b.size,
            background: `hsla(${b.hue}, 90%, 88%, 0.75)`,
            boxShadow: 'inset 0 1px 2px rgba(255,255,255,0.9)',
            animation: `wheel-bubble ${b.duration}s ease-in ${b.delay}s infinite`,
            ['--drift' as string]: `${b.drift}px`,
          }}
        />
      ))}

      {/* Ripple từ nút */}
      {ripples.map((r) => (
        <span
          key={`ripple-${r}`}
          className="absolute left-1/2 top-1/2 rounded-full border-2 border-rose-300"
          style={{ width: 72, height: 72, transform: 'translate(-50%, -50%)', animation: 'wheel-ripple 800ms ease-out forwards' }}
        />
      ))}

      {/* Pháo giấy khi trúng */}
      {showConfetti && confetti.slice(0, confettiCount).map((c) => (
        <span
          key={`conf-${c.id}`}
          className="absolute rounded-[2px]"
          style={{
            left: `${c.left}%`,
            top: `${c.top}%`,
            width: c.size,
            height: c.size * 0.6,
            background: `hsl(${c.hue}, 90%, 72%)`,
            animation: `wheel-confetti ${c.duration}s ease-out ${c.delay}s forwards`,
            ['--drift' as string]: `${c.drift}px`,
          }}
        />
      ))}
    </div>
  );
}
