export interface ProductSocialProof {
  rating: string;
  sold: string;
  soldValue: number;
}

/**
 * Sinh chỉ số đánh giá/lượt bán ổn định theo id sản phẩm để hiển thị social proof.
 * Cùng một sản phẩm luôn ra cùng kết quả (không đổi giữa các lần render).
 */
export function getProductSocialProof(productId: string): ProductSocialProof {
  let hash = 0;
  for (let i = 0; i < productId.length; i += 1) {
    hash = (hash * 31 + productId.charCodeAt(i)) | 0;
  }
  const seed = Math.abs(hash);
  const rating = (4.6 + (seed % 5) * 0.1).toFixed(1);
  const soldValue = 320 + (seed % 1700);
  const sold = soldValue >= 1000 ? `${(soldValue / 1000).toFixed(1)}k` : `${soldValue}`;
  return { rating, sold, soldValue };
}
