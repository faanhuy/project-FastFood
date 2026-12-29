import type { IconType } from 'react-icons';
import {
  FiBox,
  FiCoffee,
  FiDroplet,
  FiGift,
  FiHeart,
  FiHome,
  FiPackage,
  FiShoppingBag,
  FiStar,
  FiTruck,
  FiPercent,
  FiShield,
} from 'react-icons/fi';

export const siteConfig = {
  name: 'SmartShop',
  /** Mô tả ngắn. */
  tagline: 'Đặt món nhanh, giao tận nơi',
  hero: {
    eyebrowKey: 'heroEyebrow',
    titleKey: 'heroTitle',
    subtitleKey: 'heroSubtitle',
    primaryCtaKey: 'heroCta',
    secondaryCtaKey: 'heroCtaSecondary',
    /** Số slide spotlight tối đa lấy từ sản phẩm/flash-sale thật. */
    maxSpotlights: 5,
    /** Ảnh món tách nền (PNG nền trong suốt). Để trống nếu chưa có -> dùng ảnh thường trong khung tròn. */
    cutoutImage: '',
  },
  media: {
    /** Ảnh tách nền dùng object-contain trên nền kem; ảnh thường dùng object-cover. */
    cutoutImages: [] as string[],
  },
  /** Thông tin liên hệ: ưu tiên env, fallback sang key i18n ở Footer khi chưa cấu hình. */
  contact: {
    email: import.meta.env.VITE_CONTACT_EMAIL?.trim() || '',
    phone: import.meta.env.VITE_CONTACT_PHONE?.trim() || '',
    address: import.meta.env.VITE_CONTACT_ADDRESS?.trim() || '',
    github: import.meta.env.VITE_CONTACT_GITHUB?.trim() || 'https://github.com/faanhuy/project-SmartShop',
  },
  /** Thông tin vận hành thật (cập nhật theo thực tế). Không bịa số liệu. */
  service: {
    /** Để trống nếu chưa có giờ cố định; UI sẽ hiển thị "Liên hệ chi nhánh". */
    openingHours: '',
    /** Để trống nếu chưa có thông tin cố định. */
    deliveryNote: '',
  },
  placeholder: {
    icon: FiShoppingBag,
  },
  features: [
    { icon: FiTruck, titleKey: 'feature1Title', descKey: 'feature1Desc' },
    { icon: FiShield, titleKey: 'feature2Title', descKey: 'feature2Desc' },
    { icon: FiPercent, titleKey: 'feature3Title', descKey: 'feature3Desc' },
  ] as { icon: IconType; titleKey: string; descKey: string }[],
} as const;

type CategoryIconRule = { pattern: RegExp; icon: IconType };

const CATEGORY_ICON_RULES: CategoryIconRule[] = [
  { pattern: /đồ uống|drink|beverage|juice|tea|coffee|cà phê|nước|soda|trà|sinh tố/i, icon: FiCoffee },
  { pattern: /gia vị|sauce|spice|condiment/i, icon: FiDroplet },
  { pattern: /chăm sóc|care|personal|beauty|skin/i, icon: FiHeart },
  { pattern: /nhà|home|gia dụng|house/i, icon: FiHome },
  { pattern: /quà|gift|combo|set/i, icon: FiGift },
  { pattern: /snack|bánh|kẹo|ăn vặt/i, icon: FiStar },
  { pattern: /hộp|đóng gói|package/i, icon: FiPackage },
  { pattern: /khuyến|sale|deal|hot/i, icon: FiGift },
];

const CATEGORY_TONES = [
  { bg: 'bg-primary-soft', iconBg: 'bg-rose-100', text: 'text-primary', ring: 'ring-rose-100' },
  { bg: 'bg-accent-soft', iconBg: 'bg-amber-100', text: 'text-accent-strong', ring: 'ring-amber-100' },
  { bg: 'bg-surface-muted', iconBg: 'bg-stone-100', text: 'text-text', ring: 'ring-stone-200' },
  { bg: 'bg-primary-soft', iconBg: 'bg-rose-100', text: 'text-primary', ring: 'ring-rose-100' },
  { bg: 'bg-accent-soft', iconBg: 'bg-amber-100', text: 'text-accent-strong', ring: 'ring-amber-100' },
  { bg: 'bg-surface-muted', iconBg: 'bg-stone-100', text: 'text-text', ring: 'ring-stone-200' },
] as const;

export function getCategoryIcon(name: string): IconType {
  for (const rule of CATEGORY_ICON_RULES) {
    if (rule.pattern.test(name)) return rule.icon;
  }
  return FiBox;
}

export function getCategoryTone(index: number) {
  return CATEGORY_TONES[index % CATEGORY_TONES.length];
}

export function isCutoutImage(url?: string | null): boolean {
  if (!url) return false;
  const normalized = url.trim();
  return siteConfig.media.cutoutImages.some((item) => item === normalized || normalized.endsWith(item));
}
