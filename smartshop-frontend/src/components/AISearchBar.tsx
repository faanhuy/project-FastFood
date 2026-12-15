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

    // Gõ tiếp khi request cũ đang chạy → hủy để tránh kết quả cũ đè kết quả mới.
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
    <div className="relative w-full max-w-xl">
      <div className="flex items-center border border-rose-300 rounded-xl bg-white shadow-sm px-3 py-2 gap-2">
        <FiCpu className="text-rose-500 shrink-0" size={16} />
        <input
          className="flex-1 text-sm outline-none text-gray-800 placeholder-gray-400"
          placeholder={t('aiSearchPlaceholder')}
          value={query}
          onChange={(e) => handleInput(e.target.value)}
          onKeyDown={handleKeyDown}
        />
        {loading && (
          <span className="text-xs text-rose-400 animate-pulse">{t('aiSearching')}</span>
        )}
        {query && !loading && (
          <button onClick={handleClear} className="text-gray-400 hover:text-gray-600">
            <FiX size={14} />
          </button>
        )}
        <FiSearch className="text-gray-400 shrink-0" size={16} />
      </div>

      {searched && (
        <div className="absolute z-50 top-full mt-1 w-full bg-white rounded-xl shadow-lg border border-gray-100 overflow-hidden">
          {errorMsg ? (
            <p className="px-4 py-3 text-sm text-red-500">{errorMsg}</p>
          ) : results.length === 0 ? (
            <p className="px-4 py-3 text-sm text-gray-500">{t('aiNoResults')}</p>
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
                      className="flex items-center gap-3 px-4 py-3 hover:bg-rose-50 transition-colors"
                    >
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-gray-800 truncate">{item.name}</p>
                        <p className="text-xs text-gray-500 truncate">{item.description}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-sm font-semibold text-rose-600">{formatPrice(displayPrice)}</p>
                        {hasDiscount && (
                          <p className="text-xs text-gray-400 line-through">{formatPrice(item.price)}</p>
                        )}
                        <p className="text-xs text-gray-400">{t('aiMatchScore', { score: Math.round(item.score * 100) })}</p>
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
