// Ghép các phần địa chỉ, bỏ phần rỗng: ["123 Lê Lợi", "Bến Nghé", "TP.HCM"].
export function fullAddress(parts: (string | null | undefined)[]): string {
  return parts.filter(Boolean).join(', ');
}
