import type { ReactNode } from 'react';
import Navbar from './Navbar';
import Footer from './Footer';

interface ProductDetailLayoutProps {
  /** Breadcrumb nav content (custom segments) */
  breadcrumb: ReactNode;
  /** Hero card + các section dưới hero (reviews, recommendations, ...) */
  children: ReactNode;
  /** Mobile sticky bottom CTA (tùy chọn) */
  stickyBar?: ReactNode;
  /** Modal tùy chọn (ví dụ StoreSelectorModal) render trên đầu */
  storeModal?: ReactNode;
}

/**
 * Shell dùng chung của trang chi tiết sản phẩm/combo:
 * wrapper có data-hide-floating-widgets, Navbar, container max-w-6xl,
 * breadcrumb + children, sticky bar (nếu có) và Footer.
 */
export default function ProductDetailLayout({
  breadcrumb,
  children,
  stickyBar,
  storeModal,
}: ProductDetailLayoutProps) {
  return (
    <div data-hide-floating-widgets className="min-h-screen bg-[#faf8f6] dark:bg-surface">
      {storeModal}
      <Navbar />
      <div className="mx-auto max-w-6xl px-4 pb-28 pt-4 md:pb-12 md:pt-6">
        {breadcrumb}
        {children}
      </div>
      {stickyBar}
      <Footer />
    </div>
  );
}
