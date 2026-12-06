import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';
import { apiRequest, setInMemoryAuthToken } from '../lib/api';
import { LocaleCode } from '../lib/i18n';
import {
  CartItem,
  Category,
  CurrencyCode,
  Product,
  SiteSettings,
  UserProfile,
} from '../types';

export type AppRoute =
  | { name: 'home' }
  | { name: 'shop'; category?: string; search?: string; flag?: string }
  | { name: 'product'; slug: string }
  | { name: 'checkout' }
  | { name: 'track'; orderNumber?: string }
  | { name: 'account'; tab?: 'profile' | 'orders' | 'addresses' | 'wishlist' }
  | { name: 'admin' }
  | { name: 'not-found' };

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  text: string;
}

const DEFAULT_SETTINGS: SiteSettings = {
  kigali_delivery_fee_rwf: '3500',
  provincial_delivery_fee_rwf: '7500',
  free_delivery_threshold_rwf: '250000',
  store_slogan: 'SHOP SMART • LIVE BETTER',
  support_email: 'support@1000hills.rw',
  support_phone: '+250 788 000 100',
};

interface StoreContextValue {
  route: AppRoute;
  navigate: (next: AppRoute) => void;
  user: UserProfile | null;
  authLoading: boolean;
  currency: CurrencyCode;
  setCurrency: (c: CurrencyCode) => void;
  locale: LocaleCode;
  setLocale: (l: LocaleCode) => void;
  siteSettings: SiteSettings;
  refreshSiteSettings: () => Promise<void>;
  categories: Category[];
  cart: CartItem[];
  cartOpen: boolean;
  setCartOpen: (open: boolean) => void;
  wishlistIds: number[];
  compareProducts: Product[];
  compareOpen: boolean;
  setCompareOpen: (open: boolean) => void;
  toggleCompare: (product: Product) => void;
  removeFromCompare: (productId: number) => void;
  clearCompare: () => void;
  toasts: ToastMessage[];
  notify: (type: ToastMessage['type'], text: string) => void;
  dismissToast: (id: string) => void;
  refreshUser: () => Promise<void>;
  refreshCart: () => Promise<void>;
  refreshWishlist: () => Promise<void>;
  refreshCategories: () => Promise<void>;
  addToBag: (productId: number, quantity?: number, openDrawer?: boolean) => Promise<void>;
  updateBagQty: (cartItemId: number, quantity: number) => Promise<void>;
  removeFromBag: (cartItemId: number) => Promise<void>;
  toggleWishlist: (productId: number) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (payload: {
    fullName: string;
    email: string;
    phone: string;
    password: string;
  }) => Promise<{ verificationPreviewCode?: string }>;
  setSessionFromAdminAuth: (token: string, profile: UserProfile) => void;
  logout: () => Promise<void>;
  appliedCoupon: {
    code: string;
    discountRwf: number;
    discountType: string;
    discountValue: number;
  } | null;
  setAppliedCoupon: (
    coupon: {
      code: string;
      discountRwf: number;
      discountType: string;
      discountValue: number;
    } | null
  ) => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

function parseInitialRoute(): AppRoute {
  const params = new URLSearchParams(window.location.search);
  if (params.get('payment_callback') === '1' && params.get('order')) {
    return { name: 'track', orderNumber: params.get('order') || undefined };
  }
  const hash = window.location.hash.replace(/^#/, '');
  if (!hash || hash === '/' || hash === 'home') return { name: 'home' };
  if (hash.startsWith('shop')) {
    const [, query] = hash.split('?');
    const q = new URLSearchParams(query || '');
    return {
      name: 'shop',
      category: q.get('category') || undefined,
      search: q.get('search') || undefined,
      flag: q.get('flag') || undefined,
    };
  }
  if (hash.startsWith('product/')) {
    return { name: 'product', slug: hash.slice('product/'.length) };
  }
  if (hash === 'checkout') return { name: 'checkout' };
  if (hash.startsWith('track')) {
    const [, orderNum] = hash.split('/');
    return { name: 'track', orderNumber: orderNum || undefined };
  }
  if (hash.startsWith('account')) {
    const [, query] = hash.split('?');
    const q = new URLSearchParams(query || '');
    const tab = q.get('tab') as
      | 'profile'
      | 'orders'
      | 'addresses'
      | 'wishlist'
      | null;
    return { name: 'account', tab: tab || undefined };
  }
  if (hash === 'admin') return { name: 'admin' };
  return { name: 'home' };
}

export const StoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [route, setRoute] = useState<AppRoute>(parseInitialRoute);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [currency, setCurrency] = useState<CurrencyCode>('RWF');
  const [locale, setLocale] = useState<LocaleCode>('en');
  const [siteSettings, setSiteSettings] = useState<SiteSettings>(DEFAULT_SETTINGS);
  const [categories, setCategories] = useState<Category[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [wishlistIds, setWishlistIds] = useState<number[]>([]);
  const [compareProducts, setCompareProducts] = useState<Product[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string;
    discountRwf: number;
    discountType: string;
    discountValue: number;
  } | null>(null);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback((type: ToastMessage['type'], text: string) => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, type, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const navigate = useCallback((next: AppRoute) => {
    setRoute(next);
    let hash = '#home';
    if (next.name === 'shop') {
      const p = new URLSearchParams();
      if (next.category) p.set('category', next.category);
      if (next.search) p.set('search', next.search);
      if (next.flag) p.set('flag', next.flag);
      const qs = p.toString();
      hash = qs ? `#shop?${qs}` : '#shop';
    } else if (next.name === 'product') {
      hash = `#product/${next.slug}`;
    } else if (next.name === 'checkout') {
      hash = '#checkout';
    } else if (next.name === 'track') {
      hash = next.orderNumber ? `#track/${next.orderNumber}` : '#track';
    } else if (next.name === 'account') {
      hash = next.tab ? `#account?tab=${next.tab}` : '#account';
    } else if (next.name === 'admin') {
      hash = '#admin';
    }
    window.history.replaceState(null, '', hash);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const refreshSiteSettings = useCallback(async () => {
    try {
      const res = await apiRequest<{ settings: SiteSettings }>('/api/settings');
      setSiteSettings({ ...DEFAULT_SETTINGS, ...res.settings });
    } catch {
      // Fallback to defaults silently
    }
  }, []);

  const refreshCategories = useCallback(async () => {
    try {
      const res = await apiRequest<{ categories: Category[] }>('/api/categories');
      setCategories(res.categories);
    } catch {
      // Handled gracefully
    }
  }, []);

  const refreshCart = useCallback(async () => {
    try {
      const res = await apiRequest<{ items: CartItem[] }>('/api/cart');
      setCart(res.items);
    } catch {
      // Handled gracefully
    }
  }, []);

  const refreshWishlist = useCallback(async () => {
    try {
      const res = await apiRequest<{ items: Product[] }>('/api/account/wishlist');
      setWishlistIds(res.items.map((p) => p.id));
    } catch {
      setWishlistIds([]);
    }
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const res = await apiRequest<{ user: UserProfile }>('/api/auth/me');
      setUser(res.user);
    } catch {
      // Ignore if unauthenticated
    }
  }, []);

  useEffect(() => {
    refreshSiteSettings();
    refreshCategories();
    refreshCart();
  }, [refreshSiteSettings, refreshCategories, refreshCart]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser) {
        try {
          const idToken = await fbUser.getIdToken();
          setInMemoryAuthToken(idToken);
          const res = await apiRequest<{ user: UserProfile }>('/api/auth/firebase-sync', {
            method: 'POST',
          });
          setUser(res.user);
          await Promise.all([refreshCart(), refreshWishlist()]);
        } catch {
          setUser(null);
        }
      } else {
        setAuthLoading(false);
      }
      setAuthLoading(false);
    });
    return () => unsubscribe();
  }, [refreshCart, refreshWishlist]);

  const signInWithGoogle = useCallback(async () => {
    const credential = await signInWithPopup(auth, googleAuthProvider);
    const idToken = await credential.user.getIdToken();
    setInMemoryAuthToken(idToken);
    const res = await apiRequest<{ user: UserProfile }>('/api/auth/firebase-sync', {
      method: 'POST',
    });
    setUser(res.user);
    await Promise.all([refreshCart(), refreshWishlist()]);
    notify('success', `Welcome, ${res.user.fullName || res.user.email}`);
  }, [notify, refreshCart, refreshWishlist]);

  const signInWithEmail = useCallback(
    async (email: string, password: string) => {
      const res = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setInMemoryAuthToken(res.token);
      setUser(res.user);
      await Promise.all([refreshCart(), refreshWishlist()]);
      notify('success', `Signed in as ${res.user.fullName || res.user.email}`);
    },
    [notify, refreshCart, refreshWishlist]
  );

  const registerWithEmail = useCallback(
    async (payload: { fullName: string; email: string; phone: string; password: string }) => {
      const res = await apiRequest<{
        token: string;
        user: UserProfile;
        verificationPreviewCode?: string;
      }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setInMemoryAuthToken(res.token);
      setUser(res.user);
      await Promise.all([refreshCart(), refreshWishlist()]);
      notify('success', 'Your 1000HILLS account has been created.');
      return { verificationPreviewCode: res.verificationPreviewCode };
    },
    [notify, refreshCart, refreshWishlist]
  );

  const setSessionFromAdminAuth = useCallback(
    (token: string, profile: UserProfile) => {
      setInMemoryAuthToken(token);
      setUser(profile);
      refreshCart();
      refreshWishlist();
    },
    [refreshCart, refreshWishlist]
  );

  const logout = useCallback(async () => {
    try {
      await signOut(auth);
    } catch {
      // Ignore if not signed into Firebase
    }
    setInMemoryAuthToken(null);
    setUser(null);
    setWishlistIds([]);
    setAppliedCoupon(null);
    await refreshCart();
    notify('info', 'You have signed out.');
  }, [notify, refreshCart]);

  const addToBag = useCallback(
    async (productId: number, quantity = 1, openDrawer = true) => {
      try {
        const res = await apiRequest<{ items: CartItem[] }>('/api/cart', {
          method: 'POST',
          body: JSON.stringify({ productId, quantity }),
        });
        setCart(res.items);
        if (openDrawer) setCartOpen(true);
        notify('success', 'Added to your shopping bag.');
      } catch (err: any) {
        notify('error', err.message || 'Could not add item to bag.');
      }
    },
    [notify]
  );

  const updateBagQty = useCallback(
    async (cartItemId: number, quantity: number) => {
      try {
        const res = await apiRequest<{ items: CartItem[] }>(`/api/cart/${cartItemId}`, {
          method: 'PATCH',
          body: JSON.stringify({ quantity }),
        });
        setCart(res.items);
      } catch (err: any) {
        notify('error', err.message || 'Could not update quantity.');
      }
    },
    [notify]
  );

  const removeFromBag = useCallback(
    async (cartItemId: number) => {
      try {
        const res = await apiRequest<{ items: CartItem[] }>(`/api/cart/${cartItemId}`, {
          method: 'DELETE',
        });
        setCart(res.items);
      } catch (err: any) {
        notify('error', err.message || 'Could not remove item.');
      }
    },
    [notify]
  );

  const toggleWishlist = useCallback(
    async (productId: number) => {
      if (!user) {
        notify('info', 'Sign in to save items to your wishlist.');
        navigate({ name: 'account' });
        return;
      }
      try {
        const res = await apiRequest<{ saved: boolean; items: Product[] }>(
          '/api/account/wishlist/toggle',
          {
            method: 'POST',
            body: JSON.stringify({ productId }),
          }
        );
        setWishlistIds(res.items.map((p) => p.id));
        notify(
          'success',
          res.saved ? 'Saved to your wishlist.' : 'Removed from your wishlist.'
        );
      } catch (err: any) {
        notify('error', err.message || 'Unable to update wishlist.');
      }
    },
    [navigate, notify, user]
  );

  const toggleCompare = useCallback(
    (product: Product) => {
      setCompareProducts((prev) => {
        const exists = prev.some((p) => p.id === product.id);
        if (exists) {
          return prev.filter((p) => p.id !== product.id);
        }
        if (prev.length >= 4) {
          notify('info', 'You can compare up to 4 products side by side.');
          return prev;
        }
        notify('success', `${product.name} added to comparison.`);
        return [...prev, product];
      });
    },
    [notify]
  );

  const removeFromCompare = useCallback((productId: number) => {
    setCompareProducts((prev) => prev.filter((p) => p.id !== productId));
  }, []);

  const clearCompare = useCallback(() => {
    setCompareProducts([]);
    setCompareOpen(false);
  }, []);

  return (
    <StoreContext.Provider
      value={{
        route,
        navigate,
        user,
        authLoading,
        currency,
        setCurrency,
        locale,
        setLocale,
        siteSettings,
        refreshSiteSettings,
        categories,
        cart,
        cartOpen,
        setCartOpen,
        wishlistIds,
        compareProducts,
        compareOpen,
        setCompareOpen,
        toggleCompare,
        removeFromCompare,
        clearCompare,
        toasts,
        notify,
        dismissToast,
        refreshUser,
        refreshCart,
        refreshWishlist,
        refreshCategories,
        addToBag,
        updateBagQty,
        removeFromBag,
        toggleWishlist,
        signInWithGoogle,
        signInWithEmail,
        registerWithEmail,
        setSessionFromAdminAuth,
        logout,
        appliedCoupon,
        setAppliedCoupon,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
};

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
