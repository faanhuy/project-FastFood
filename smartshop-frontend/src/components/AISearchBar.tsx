import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { FiSearch, FiX, FiCpu } from 'react-icons/fi';
import { Link } from 'react-router-dom';
import { aiService } from '../services/aiService';
import type { SemanticSearchResultDto } from '../types/ai';
import { formatPrice } from '../utils/formatters';
import { useStoreSelectionStore } from '../store/useStoreSelectionStore';

interface AISearchBarProps {
  onClose?: () => void;
}

const CLIENT_CACHE_LIMIT = 20;
const DEBOUNCE_MS = 600;
const AUTO_SEARCH_MIN_CHARS = 3;

const isCanceledError = (err: unknown) => {
  if (typeof err !== 'object' || err === null) return false;
  const e = err as { code?: string; name?: string };
  return e.code === 'ERR_CANCELED' || e.name === 'CanceledError' || e.name === 'AbortError';
};

export default function AISearchBar({ onClose }: AISearchBarProps) {
  const { t } = useTranslation('product');
  const { selectedStore } = useStoreSelectionStore();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SemanticSearchResultDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const requestSeqRef = useRef(0);
  const cacheRef = useRef<Map<string, SemanticSearchResultDto[]>>(new Map());

  const cancelPending = () => {
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
    abortRef.current?.abort();
    abortRef.current = null;
    requestSeqRef.current += 1;
  };

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      abortRef.current?.abort();
    };
  }, []);

  const runSearch = async (value: string) => {
    const trimmed = value.trim();
    if (trimmed.length < 2) return;

    const cacheKey = `${selectedStore?.id ?? 'all'}|${trimmed.toLowerCase()}`;
    const cached = cacheRef.current.get(cacheKey);
    if (cached) {
      cancelPending();
      setResults(cached);
      setSearched(true);
      setErrorMsg(null);
      setLoading(false);
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const seq = ++requestSeqRef.current;

    setLoading(true);
    setErrorMsg(null);

    try {
      const res = await aiService.semanticSearch(
        { query: trimmed, topN: 8, storeId: selectedStore?.id },
        controller.signal
      );
      if (seq !== requestSeqRef.current || controller.signal.aborted) return;

      cacheRef.current.set(cacheKey, res);
      if (cacheRef.current.size > CLIENT_CACHE_LIMIT) {
        const oldestKey = cacheRef.current.keys().next().value;
        if (oldestKey) cacheRef.current.delete(oldestKey);
      }

      setResults(res);
      setSearched(true);
    } catch (err) {
      if (controller.signal.aborted || seq !== requestSeqRef.current || isCanceledError(err)) return;
      setResults([]);
      setSearched(true);
      setErrorMsg(aiService.extractErrorMessage(err, t('aiSearchFailed')));
    } finally {
      if (seq === requestSeqRef.current) setLoading(false);
    }
  };

  const handleInput = (value: string) => {
    setQuery(value);

    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }

    const trimmed = value.trim();
    if (trimmed.length < 2) {
      cancelPending();
      setResults([]);
      setSearched(false);
      setLoading(false);
      setErrorMsg(null);
      return;
    }

    abortRef.current?.abort();
    abortRef.current = null;
    requestSeqRef.current += 1;
    setLoading(false);

    if (trimmed.length >= AUTO_SEARCH_MIN_CHARS) {
      debounceRef.current = setTimeout(() => {
        void runSearch(value);
      }, DEBOUNCE_MS);
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose?.();
      return;
    }
    if (e.key !== 'Enter') return;
    e.preventDefault();
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
    if (query.trim().length >= 2) {
      void runSearch(query);
    }
  };

  const handleClear = () => {
    cancelPending();
    setQuery('');
    setResults([]);
    setSearched(false);
    setLoading(false);
    setErrorMsg(null);
  };

  return (
    <div className="relative w-full min-w-0">
      <div className="flex min-h-11 items-center gap-2 rounded-xl border border-rose-300 bg-surface px-3 py-1.5 shadow-sm focus-within:ring-2 focus-within:ring-ring">
        <FiCpu className="shrink-0 text-primary" size={16} aria-hidden="true" />
        <input
          className="min-w-0 flex-1 bg-transparent text-sm text-text outline-none placeholder:text-text-subtle"
          placeholder={t('aiSearchPlaceholder')}
          value={query}
          onChange={(e) => handleInput(e.target.value)}
          onKeyDown={handleKeyDown}
          aria-label={t('aiSearchPlaceholder')}
        />
        {loading && (
          <span className="shrink-0 text-xs text-primary/80 animate-pulse">{t('aiSearching')}</span>
        )}
        {query && !loading && (
          <button
            type="button"
            onClick={handleClear}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-text-subtle hover:bg-surface-muted hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label={t('clear', { ns: 'common', defaultValue: 'Xóa' })}
          >
            <FiX size={16} aria-hidden="true" />
          </button>
        )}
        <button
          type="button"
          onClick={onClose}
          className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg bg-primary px-2.5 text-xs font-semibold text-white hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-pressed="true"
          aria-label={t('switchToNormalSearch', { ns: 'common', defaultValue: 'Tắt tìm kiếm AI' })}
          title={t('switchToNormalSearch', { ns: 'common', defaultValue: 'Tắt tìm kiếm AI' })}
        >
          <FiCpu size={13} aria-hidden="true" />
          <span>AI</span>
        </button>
        <FiSearch className="shrink-0 text-text-subtle" size={16} aria-hidden="true" />
      </div>

      {searched && (
        <div className="absolute z-50 top-full mt-1 w-full overflow-hidden rounded-xl border border-border bg-surface shadow-lg">
          {errorMsg ? (
            <p className="px-4 py-3 text-sm text-red-500">{errorMsg}</p>
          ) : results.length === 0 ? (
            <p className="px-4 py-3 text-sm text-text-muted">{t('aiNoResults')}</p>
          ) : (
            <ul>
              {results.map((item) => {
                const displayPrice = item.effectivePrice ?? item.price;
                const hasDiscount = displayPrice < item.price;
                return (
                  <li key={item.id}>
                    <Link
                      to={`/products/${item.slug}`}
                      onClick={onClose}
                      className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-primary-soft"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-text">{item.name}</p>
                        <p className="truncate text-xs text-text-muted">{item.description}</p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-sm font-semibold text-primary">{formatPrice(displayPrice)}</p>
                        {hasDiscount && (
                          <p className="text-xs text-text-subtle line-through">{formatPrice(item.price)}</p>
                        )}
                        <p className="text-xs text-text-subtle">{t('aiMatchScore', { score: Math.round(item.score * 100) })}</p>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
