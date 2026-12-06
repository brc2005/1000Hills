import React, { useEffect, useState } from 'react';
import { Heart, Menu, Search, ShoppingBag, User, X } from 'lucide-react';
import { apiRequest, formatMoney } from '../lib/api';
import { t } from '../lib/i18n';
import { useStore } from '../context/StoreContext';
import { Product } from '../types';

export const Navbar: React.FC = () => {
  const {
    route,
    navigate,
    cart,
    setCartOpen,
    user,
    wishlistIds,
    categories,
    currency,
    locale,
  } = useStore();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [suggestions, setSuggestions] = useState<Product[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);

  const totalQty = cart.reduce((sum, item) => sum + item.quantity, 0);

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setSuggestions([]);
      return;
    }
    let active = true;
    const timer = setTimeout(() => {
      apiRequest<{ items: Product[] }>(
        `/api/products?search=${encodeURIComponent(trimmed)}&limit=5`
      )
        .then((res) => {
          if (active) setSuggestions(res.items);
        })
        .catch(() => {});
    }, 180);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [searchQuery]);

  const submitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setShowSuggestions(false);
    setMobileOpen(false);
    navigate({ name: 'shop', search: searchQuery.trim() || undefined });
  };

  const navItems: Array<{ label: string; active: boolean; action: () => void }> = [
    {
      label: t(locale, 'navHome'),
      active: route.name === 'home',
      action: () => navigate({ name: 'home' }),
    },
    {
      label: t(locale, 'navShop'),
      active: route.name === 'shop' || route.name === 'product',
      action: () => navigate({ name: 'shop' }),
    },
    {
      label: t(locale, 'navTrack'),
      active: route.name === 'track',
      action: () => navigate({ name: 'track' }),
    },
    {
      label: user ? t(locale, 'navAccount') : t(locale, 'navSignIn'),
      active: route.name === 'account',
      action: () => navigate({ name: 'account' }),
    },
    {
      label: t(locale, 'navAdmin'),
      active: route.name === 'admin',
      action: () => navigate({ name: 'admin' }),
    },
  ];

  return (
    <>
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-[#BFC3C7]/60">
        <div className="max-w-[1320px] mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: 1000HILLS mountain logo */}
          <button
            type="button"
            onClick={() => navigate({ name: 'home' })}
            aria-label="1000HILLS Home"
            className="shrink-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#080808]"
          >
            <img
              src="/assets/aistudio/Silver_1000HILLS_Online_Store_Logo_ed0fe5aa.png"
              alt="1000HILLS"
              className="h-11 w-auto rounded-lg bg-[#080808] px-2 py-0.5 object-contain"
            />
          </button>

          {/* Zone 2: 5 concise single-line navigation links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#252525]">
            {navItems.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={item.action}
                className={`whitespace-nowrap shrink-0 py-1 transition-colors border-b ${
                  item.active
                    ? 'text-[#080808] border-[#080808]'
                    : 'border-transparent hover:text-[#080808] hover:border-[#BFC3C7]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Primary Bag & Wishlist/Account actions */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => navigate({ name: 'account', tab: 'wishlist' })}
              aria-label="Wishlist"
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-medium text-[#080808] hover:bg-[#F5F5F5] transition-colors whitespace-nowrap tabular-nums"
            >
              <Heart className={`w-4 h-4 ${wishlistIds.length > 0 ? 'fill-current' : ''}`} />
              <span>{wishlistIds.length}</span>
            </button>

            <button
              type="button"
              onClick={() => navigate({ name: 'account' })}
              aria-label="Account"
              className="hidden sm:inline-flex items-center justify-center w-9 h-9 rounded-lg text-[#080808] hover:bg-[#F5F5F5] transition-colors"
            >
              <User className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="px-4 py-2 rounded-lg bg-[#080808] text-white text-xs font-medium flex items-center gap-2 hover:bg-[#252525] transition-colors whitespace-nowrap shrink-0 tabular-nums"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>
                {t(locale, 'navBag')} ({totalQty})
              </span>
            </button>

            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
              className="md:hidden w-11 h-11 flex items-center justify-center rounded-lg border border-neutral-200 text-[#080808]"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Navigation Drawer */}
        {mobileOpen && (
          <div className="md:hidden border-t border-neutral-200 bg-white px-5 py-4 space-y-4 max-h-[80vh] overflow-y-auto">
            <form onSubmit={submitSearch} className="relative">
              <Search className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t(locale, 'searchPlaceholder')}
                className="w-full pl-10 pr-4 py-2.5 text-sm bg-[#F5F5F5] border border-neutral-200 rounded-lg focus:outline-none focus:border-[#080808]"
              />
            </form>

            <div className="flex flex-col gap-1">
              {navItems.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => {
                    item.action();
                    setMobileOpen(false);
                  }}
                  className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                    item.active
                      ? 'bg-[#F5F5F5] text-[#080808]'
                      : 'text-neutral-600 hover:bg-[#F5F5F5] hover:text-[#080808]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {categories.length > 0 && (
              <div className="pt-3 border-t border-neutral-200">
                <p className="text-[11px] font-medium uppercase tracking-[0.15em] text-neutral-500 mb-2">
                  Categories
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  {categories.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        navigate({ name: 'shop', category: cat.slug });
                        setMobileOpen(false);
                      }}
                      className="text-left px-2.5 py-2 rounded-lg text-xs text-[#252525] bg-[#F5F5F5] hover:bg-[#080808] hover:text-white truncate"
                    >
                      {cat.name}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </header>

      {/* Non-sticky Storefront Search + 10-Category Navigation Bar */}
      <div className="border-b border-[#BFC3C7]/40 bg-[#F5F5F5]/75">
        <div className="max-w-[1320px] mx-auto px-5 sm:px-8 py-2.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <form onSubmit={submitSearch} className="relative w-full lg:w-80 shrink-0">
            <Search className="w-3.5 h-3.5 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onFocus={() => setShowSuggestions(true)}
              onBlur={() => setTimeout(() => setShowSuggestions(false), 180)}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t(locale, 'searchPlaceholder')}
              className="w-full pl-9 pr-8 py-1.5 text-xs bg-white border border-[#BFC3C7]/70 rounded-lg focus:outline-none focus:border-[#080808]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-[#080808]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}

            {showSuggestions && suggestions.length > 0 && (
              <div className="absolute left-0 right-0 top-full mt-1 bg-white border border-neutral-200 rounded-xl shadow-lg z-30 divide-y divide-neutral-100 overflow-hidden">
                {suggestions.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onMouseDown={() => {
                      setShowSuggestions(false);
                      navigate({ name: 'product', slug: item.slug });
                    }}
                    className="w-full px-3.5 py-2 text-left hover:bg-[#F5F5F5] flex items-center justify-between gap-3"
                  >
                    <span className="text-xs font-medium text-[#080808] truncate">
                      {item.name}
                    </span>
                    <span className="text-[11px] font-mono text-neutral-500 shrink-0 tabular-nums">
                      {formatMoney(item.priceRwf, currency)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </form>

          <div className="flex items-center gap-4 overflow-x-auto no-scrollbar py-0.5 text-xs text-[#252525]">
            {categories.map((cat) => {
              const active =
                route.name === 'shop' && route.category === cat.slug;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => navigate({ name: 'shop', category: cat.slug })}
                  className={`whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'text-[#080808] font-semibold underline underline-offset-4'
                      : 'text-[#252525] hover:text-[#080808]'
                  }`}
                >
                  {cat.name}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </>
  );
};
