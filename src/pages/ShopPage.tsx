import React, { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  GitCompare,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useStore } from '../context/StoreContext';
import { Product } from '../types';
import { ProductCard } from '../components/ProductCard';

export const ShopPage: React.FC = () => {
  const {
    route,
    categories,
    navigate,
    compareProducts,
    setCompareOpen,
  } = useStore();
  const initialCategory = route.name === 'shop' ? route.category || 'all' : 'all';
  const initialSearch = route.name === 'shop' ? route.search || '' : '';
  const initialFlag = route.name === 'shop' ? route.flag || '' : '';

  const [search, setSearch] = useState(initialSearch);
  const [debouncedSearch, setDebouncedSearch] = useState(initialSearch);
  const [suggestions, setSuggestions] = useState<Product[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);

  const [category, setCategory] = useState(initialCategory);
  const [flag, setFlag] = useState(initialFlag);
  const [inStockOnly, setInStockOnly] = useState(false);
  const [maxPrice, setMaxPrice] = useState<string>('');
  const [sort, setSort] = useState<'newest' | 'popular' | 'price_asc' | 'price_desc'>('newest');
  const [page, setPage] = useState(1);

  const [products, setProducts] = useState<Product[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (route.name === 'shop') {
      setCategory(route.category || 'all');
      setFlag(route.flag || '');
      if (route.search !== undefined) setSearch(route.search || '');
      setPage(1);
    }
  }, [route]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 220);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    if (!search.trim()) {
      setSuggestions([]);
      return;
    }
    let active = true;
    apiRequest<{ items: Product[] }>(
      `/api/products?search=${encodeURIComponent(search.trim())}&limit=5`
    )
      .then((res) => {
        if (active) setSuggestions(res.items);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [search]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const params = new URLSearchParams();
    if (debouncedSearch.trim()) params.set('search', debouncedSearch.trim());
    if (category && category !== 'all') params.set('category', category);
    if (flag) params.set('flag', flag);
    if (inStockOnly) params.set('inStock', 'true');
    if (maxPrice && Number(maxPrice) > 0) params.set('maxPrice', maxPrice);
    params.set('sort', sort);
    params.set('page', String(page));
    params.set('limit', '9');

    apiRequest<{
      items: Product[];
      total: number;
      totalPages: number;
    }>(`/api/products?${params.toString()}`)
      .then((res) => {
        if (active) {
          setProducts(res.items);
          setTotal(res.total);
          setTotalPages(res.totalPages);
        }
      })
      .catch(() => {
        if (active) setProducts([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [debouncedSearch, category, flag, inStockOnly, maxPrice, sort, page]);

  const resetFilters = () => {
    setSearch('');
    setCategory('all');
    setFlag('');
    setInStockOnly(false);
    setMaxPrice('');
    setSort('newest');
    setPage(1);
  };

  return (
    <main className="max-w-[1320px] mx-auto px-5 sm:px-8 py-12">
      <div className="border-b border-neutral-200 pb-8 mb-8 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <div>
          <p className="text-xs font-mono tracking-[0.2em] uppercase text-neutral-500 mb-2">
            1000HILLS Marketplace
          </p>
          <h1 className="font-display text-4xl sm:text-5xl font-semibold text-[#080808]">
            Shop All Products
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3 w-full lg:w-auto">
          {compareProducts.length > 0 && (
            <button
              type="button"
              onClick={() => setCompareOpen(true)}
              className="px-4 py-2.5 rounded-lg border border-[#080808] bg-white text-[#080808] text-xs font-medium inline-flex items-center gap-2 hover:bg-[#080808] hover:text-white transition-colors whitespace-nowrap"
            >
              <GitCompare className="w-3.5 h-3.5" />
              <span>Compare ({compareProducts.length})</span>
            </button>
          )}

          {/* Live Search with Suggestions */}
          <div className="relative flex-1 lg:w-96">
            <Search className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onFocus={() => setShowSuggestions(true)}
              onBlur={() => setTimeout(() => setShowSuggestions(false), 180)}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search electronics, shoes, fashion, SKU..."
              className="w-full pl-10 pr-9 py-2.5 text-sm bg-[#F5F5F5] border border-neutral-200 rounded-lg focus:outline-none focus:bg-white focus:border-[#080808]"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear search"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-[#080808]"
              >
                <X className="w-4 h-4" />
              </button>
            )}

            {showSuggestions && suggestions.length > 0 && (
              <div className="absolute left-0 right-0 top-full mt-1.5 bg-white border border-neutral-200 rounded-xl shadow-lg z-30 divide-y divide-neutral-100 overflow-hidden">
                {suggestions.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onMouseDown={() => navigate({ name: 'product', slug: item.slug })}
                    className="w-full px-4 py-2.5 text-left hover:bg-[#F5F5F5] flex items-center justify-between gap-3"
                  >
                    <span className="text-sm font-medium text-[#080808] truncate">
                      {item.name}
                    </span>
                    <span className="text-xs font-mono text-neutral-500 shrink-0">
                      {item.priceRwf.toLocaleString()} RWF
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-8 border-b border-neutral-200 mb-10">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setCategory('all');
              setPage(1);
            }}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              category === 'all'
                ? 'bg-[#080808] text-white'
                : 'bg-[#F5F5F5] text-neutral-700 hover:text-[#080808]'
            }`}
          >
            All Categories
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => {
                setCategory(cat.slug);
                setPage(1);
              }}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                category === cat.slug
                  ? 'bg-[#080808] text-white'
                  : 'bg-[#F5F5F5] text-neutral-700 hover:text-[#080808]'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 text-xs text-neutral-600">
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <select
              value={flag}
              onChange={(e) => {
                setFlag(e.target.value);
                setPage(1);
              }}
              aria-label="Filter collection edit"
              className="px-3 py-2 rounded-lg bg-[#F5F5F5] border border-neutral-200 text-xs font-medium text-[#080808] focus:outline-none"
            >
              <option value="">All Edits</option>
              <option value="featured">Featured</option>
              <option value="trending">Trending</option>
              <option value="bestseller">Best Sellers</option>
              <option value="new">New Arrivals</option>
              <option value="offer">Discounted</option>
            </select>
          </div>

          <select
            value={maxPrice}
            onChange={(e) => {
              setMaxPrice(e.target.value);
              setPage(1);
            }}
            aria-label="Filter maximum price"
            className="px-3 py-2 rounded-lg bg-[#F5F5F5] border border-neutral-200 text-xs font-medium text-[#080808] focus:outline-none"
          >
            <option value="">Any Price</option>
            <option value="100000">Up to 100,000 RWF</option>
            <option value="200000">Up to 200,000 RWF</option>
            <option value="400000">Up to 400,000 RWF</option>
            <option value="1000000">Up to 1,000,000 RWF</option>
          </select>

          <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-[#F5F5F5] border border-neutral-200 text-xs font-medium text-[#080808] cursor-pointer">
            <input
              type="checkbox"
              checked={inStockOnly}
              onChange={(e) => {
                setInStockOnly(e.target.checked);
                setPage(1);
              }}
              className="accent-[#080808]"
            />
            <span>In Stock</span>
          </label>

          <select
            value={sort}
            onChange={(e) => {
              setSort(e.target.value as typeof sort);
              setPage(1);
            }}
            aria-label="Sort products"
            className="px-3 py-2 rounded-lg bg-[#F5F5F5] border border-neutral-200 text-xs font-medium text-[#080808] focus:outline-none"
          >
            <option value="newest">Sort: Newest</option>
            <option value="popular">Sort: Popularity</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
          </select>
        </div>
      </div>

      {/* Result Count */}
      <div className="flex items-center justify-between mb-6 text-xs text-neutral-500 tabular-nums">
        <span>Showing {products.length} of {total} products</span>
        {(search || category !== 'all' || flag || inStockOnly || maxPrice) && (
          <button
            type="button"
            onClick={resetFilters}
            className="text-[#080808] underline underline-offset-4"
          >
            Reset Filters
          </button>
        )}
      </div>

      {/* Product Grid */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="space-y-3 animate-pulse">
              <div className="aspect-[4/3] bg-[#F5F5F5] rounded-xl" />
              <div className="h-3 w-20 bg-[#F5F5F5] rounded" />
              <div className="h-5 w-44 bg-[#F5F5F5] rounded" />
            </div>
          ))}
        </div>
      ) : products.length === 0 ? (
        <div className="py-20 text-center bg-[#F5F5F5] rounded-2xl border border-neutral-200">
          <h2 className="font-display text-3xl font-semibold text-[#080808] mb-2">
            No matching products found
          </h2>
          <p className="text-sm text-neutral-600 mb-6">
            Adjust your search keywords or clear active filters to browse all items.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="px-6 py-3 rounded-lg bg-[#080808] text-white text-xs font-medium"
          >
            Clear All Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8">
          {products.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="mt-14 flex items-center justify-center gap-2 tabular-nums">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="px-3.5 py-2 rounded-lg border border-neutral-200 text-xs font-medium flex items-center gap-1 disabled:opacity-40 hover:border-[#080808]"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>Previous</span>
          </button>
          {Array.from({ length: totalPages }, (_, i) => i + 1).map((pNum) => (
            <button
              key={pNum}
              type="button"
              onClick={() => setPage(pNum)}
              className={`w-9 h-9 rounded-lg text-xs font-medium transition-colors ${
                page === pNum
                  ? 'bg-[#080808] text-white'
                  : 'border border-neutral-200 text-neutral-700 hover:border-[#080808]'
              }`}
            >
              {pNum}
            </button>
          ))}
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="px-3.5 py-2 rounded-lg border border-neutral-200 text-xs font-medium flex items-center gap-1 disabled:opacity-40 hover:border-[#080808]"
          >
            <span>Next</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </main>
  );
};
