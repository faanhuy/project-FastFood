/**
 * Chuyển đổi image path thành URL đầy đủ.
 * - Nếu path đã là http/https → giữ nguyên (external URL)
 * - Nếu BE trả path dạng /images/products/... hoặc images/products/... → prepend API host
 * - Nếu path có prefix local: → dùng asset trong public/images/products
 * - Nếu path là relative bắt đầu bằng / → prepend API host
 * - Nếu null/undefined → trả về ''
 */
import { API_BASE_URL } from '../config/apiBaseUrl';

const API_BASE = API_BASE_URL.replace(/\/api$/, ''); // "http://localhost:5284" (hoặc '' khi API_BASE_URL='/api' qua Vercel rewrite)

export function getImageUrl(path?: string | null): string {
  if (!path) return '/images/products/default.svg';

  const normalizedPath = path.trim().replace(/\\/g, '/');

  if (normalizedPath.startsWith('local:')) {
    return `/images/products/${normalizedPath.slice('local:'.length)}`;
  }

  if (normalizedPath.startsWith('http://') || normalizedPath.startsWith('https://')) {
    return normalizedPath;
  }

  if (normalizedPath.startsWith('/images/') || normalizedPath.startsWith('images/')) {
    const imagePath = normalizedPath.startsWith('/') ? normalizedPath : `/${normalizedPath}`;
    // Ảnh upload do backend phục vụ (wwwroot/images), không nằm trong dist trên Vercel.
    return `${API_BASE}${imagePath}`;
  }

  const backendRelativePath = `/${normalizedPath.replace(/^\.?\/+/, '')}`;
  return `${API_BASE}${backendRelativePath}`;
}
