import { useEffect } from 'react';

interface PageMeta {
  title?: string;
  description?: string;
}

function upsertMeta(attr: 'name' | 'property', key: string, content: string) {
  let tag = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!tag) {
    tag = document.createElement('meta');
    tag.setAttribute(attr, key);
    document.head.appendChild(tag);
  }
  tag.setAttribute('content', content);
}

/**
 * Cập nhật title + meta description/OG theo trang hiện tại.
 * SPA không có SSR nên đây là mức tối thiểu để tab trình duyệt và preview link đúng.
 */
export function usePageMeta({ title, description }: PageMeta) {
  useEffect(() => {
    if (title) {
      document.title = `${title} · SmartShop`;
      upsertMeta('property', 'og:title', title);
    }
    if (description) {
      upsertMeta('name', 'description', description);
      upsertMeta('property', 'og:description', description);
    }
  }, [title, description]);
}
