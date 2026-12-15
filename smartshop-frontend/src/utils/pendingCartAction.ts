// Hành động mua hàng đang chờ đăng nhập (sessionStorage, tự hết hạn sau 30').
// Không chứa PII/token — chỉ id sản phẩm và số lượng.

export type PendingCartAction =
  | { type: 'product'; productId: string; quantity: number; sizeId?: string; redirectTo?: string }
  | { type: 'combo'; comboId: string; quantity: number; redirectTo?: string };

const STORAGE_KEY = 'smartshop_pending_cart_action';
const TTL_MS = 30 * 60 * 1000;

export function savePendingCartAction(action: PendingCartAction): void {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ action, savedAt: Date.now() }));
  } catch {
    // Storage đầy/bị chặn → bỏ qua, user vẫn quay lại đúng trang sau login.
  }
}

export function takePendingCartAction(): PendingCartAction | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    sessionStorage.removeItem(STORAGE_KEY);
    if (!raw) return null;

    const parsed = JSON.parse(raw) as { action: PendingCartAction; savedAt: number };
    if (Date.now() - parsed.savedAt > TTL_MS) return null;
    return parsed.action;
  } catch {
    return null;
  }
}
