import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  Bell,
  Check,
  Download,
  Edit3,
  FolderKanban,
  Lock,
  MessageSquare,
  Package,
  Plus,
  Receipt,
  Settings,
  Tag,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  apiRequest,
  formatMoney,
  getInMemoryAuthToken,
} from '../lib/api';
import { useStore } from '../context/StoreContext';
import {
  AdminStats,
  Category,
  Coupon,
  Order,
  OrderDeliveryStatus,
  Product,
  ProductSpecification,
  SiteSettings,
  UserProfile,
} from '../types';
import { ProductImage } from '../components/ProductCard';

type AdminTab =
  | 'overview'
  | 'products'
  | 'categories'
  | 'orders'
  | 'customers'
  | 'transactions'
  | 'coupons'
  | 'reviews'
  | 'settings';

type RevenueRange = 'daily' | 'weekly' | 'monthly';

interface AdminReviewRow {
  review: {
    id: number;
    productId: number;
    authorName: string;
    rating: number;
    title: string;
    comment: string;
    isApproved: boolean;
    createdAt: string;
  };
  productName: string | null;
}

interface AdminTxRow {
  transaction: {
    id: number;
    txRef: string;
    provider: string;
    paymentMethod: string;
    amountRwf: number;
    status: string;
    mode: string;
    payerPhone: string | null;
    createdAt: string;
    verifiedAt: string | null;
  };
  orderNumber: string | null;
  customerName: string | null;
  customerEmail: string | null;
}

interface AdminCustomerRow {
  id: number;
  email: string;
  fullName: string;
  phone: string;
  role: string;
  orderCount: number;
  totalSpentRwf: number;
  createdAt: string;
}

interface AdminNotificationRow {
  id: number;
  userId: number | null;
  orderId: number | null;
  type: string;
  channel: string;
  recipientEmail: string;
  subject: string;
  message: string;
  status: string;
  createdAt: string;
}

const ORDER_STATUS_OPTIONS: Array<{
  value: OrderDeliveryStatus;
  label: string;
}> = [
  { value: 'pending_payment', label: 'Pending Payment' },
  { value: 'paid', label: 'Paid' },
  { value: 'processing', label: 'Processing' },
  { value: 'ready_for_delivery', label: 'Ready for Delivery' },
  { value: 'shipped', label: 'Shipped' },
  { value: 'delivered', label: 'Delivered' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'refunded', label: 'Refunded' },
];

export const AdminDashboardPage: React.FC = () => {
  const {
    user,
    signInWithGoogle,
    setSessionFromAdminAuth,
    refreshCategories,
    refreshSiteSettings,
    siteSettings,
    notify,
  } = useStore();

  const [bootstrap, setBootstrap] = useState<{
    configuredViaEnv: boolean;
    claimed: boolean;
  } | null>(null);
  const [claimEmail, setClaimEmail] = useState('');
  const [claimPasscode, setClaimPasscode] = useState('');
  const [verifyPasscode, setVerifyPasscode] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [revenueRange, setRevenueRange] = useState<RevenueRange>('daily');
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [customers, setCustomers] = useState<AdminCustomerRow[]>([]);
  const [transactions, setTransactions] = useState<AdminTxRow[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [reviews, setReviews] = useState<AdminReviewRow[]>([]);
  const [notifications, setNotifications] = useState<AdminNotificationRow[]>(
    []
  );
  const [loading, setLoading] = useState(false);
  const [exportingCsv, setExportingCsv] = useState(false);

  // Product Form Modal
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [showProductForm, setShowProductForm] = useState(false);
  const [pName, setPName] = useState('');
  const [pSlug, setPSlug] = useState('');
  const [pSku, setPSku] = useState('');
  const [pCategoryId, setPCategoryId] = useState<number | ''>('');
  const [pShortDesc, setPShortDesc] = useState('');
  const [pDesc, setPDesc] = useState('');
  const [pPrice, setPPrice] = useState('120000');
  const [pComparePrice, setPComparePrice] = useState('');
  const [pStock, setPStock] = useState('10');
  const [pImageUrl, setPImageUrl] = useState(
    '/src/assets/images/product_virunga_coat_1796491956179.jpg'
  );
  const [pGalleryUrls, setPGalleryUrls] = useState<string[]>([]);
  const [pGalleryInput, setPGalleryInput] = useState('');
  const [pSpecs, setPSpecs] = useState<ProductSpecification[]>([]);
  const [pFeatured, setPFeatured] = useState(false);
  const [pTrending, setPTrending] = useState(false);
  const [pBestSeller, setPBestSeller] = useState(false);
  const [pNewArrival, setPNewArrival] = useState(true);
  const [pSpecialOffer, setPSpecialOffer] = useState(false);
  const [uploadingImg, setUploadingImg] = useState(false);
  const [uploadingGalleryImg, setUploadingGalleryImg] = useState(false);

  // Category Form (Create & Edit)
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [cName, setCName] = useState('');
  const [cSlug, setCSlug] = useState('');
  const [cDesc, setCDesc] = useState('');
  const [cSortOrder, setCSortOrder] = useState('0');

  // Coupon Form
  const [cpCode, setCpCode] = useState('');
  const [cpType, setCpType] = useState<'percentage' | 'fixed'>('percentage');
  const [cpValue, setCpValue] = useState('10');
  const [cpMinOrder, setCpMinOrder] = useState('50000');

  // Settings Form
  const [settingsForm, setSettingsForm] = useState({
    kigali_delivery_fee_rwf: '3500',
    provincial_delivery_fee_rwf: '6500',
    free_delivery_threshold_rwf: '250000',
    store_slogan: 'SHOP SMART • LIVE BETTER',
    support_email: 'concierge@1000hills.rw',
    support_phone: '+250 788 100 000',
  });
  const [savingSettings, setSavingSettings] = useState(false);

  useEffect(() => {
    apiRequest<{ configuredViaEnv: boolean; claimed: boolean }>(
      '/api/auth/admin-bootstrap'
    )
      .then(setBootstrap)
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (siteSettings) {
      setSettingsForm({
        kigali_delivery_fee_rwf: siteSettings.kigali_delivery_fee_rwf || '3500',
        provincial_delivery_fee_rwf:
          siteSettings.provincial_delivery_fee_rwf || '6500',
        free_delivery_threshold_rwf:
          siteSettings.free_delivery_threshold_rwf || '250000',
        store_slogan: siteSettings.store_slogan || 'SHOP SMART • LIVE BETTER',
        support_email: siteSettings.support_email || 'concierge@1000hills.rw',
        support_phone: siteSettings.support_phone || '+250 788 100 000',
      });
    }
  }, [siteSettings]);

  const loadAdminData = async () => {
    if (!user || user.role !== 'admin') return;
    setLoading(true);
    try {
      const [
        sRes,
        pRes,
        cRes,
        oRes,
        custRes,
        txRes,
        cpRes,
        revRes,
        notifRes,
      ] = await Promise.all([
        apiRequest<AdminStats>('/api/admin/stats'),
        apiRequest<{ items: Product[] }>('/api/admin/products'),
        apiRequest<{ categories: Category[] }>('/api/categories'),
        apiRequest<{ orders: Order[] }>('/api/admin/orders'),
        apiRequest<{ customers: AdminCustomerRow[] }>('/api/admin/customers'),
        apiRequest<{ transactions: AdminTxRow[] }>('/api/admin/transactions'),
        apiRequest<{ coupons: Coupon[] }>('/api/admin/coupons'),
        apiRequest<{ reviews: AdminReviewRow[] }>('/api/admin/reviews'),
        apiRequest<{ notifications: AdminNotificationRow[] }>(
          '/api/admin/notifications'
        ),
      ]);
      setStats(sRes);
      setProducts(pRes.items);
      setCategories(cRes.categories);
      setOrders(oRes.orders);
      setCustomers(custRes.customers);
      setTransactions(txRes.transactions);
      setCoupons(cpRes.coupons);
      setReviews(revRes.reviews);
      setNotifications(notifRes.notifications);
    } catch (err: any) {
      notify('error', err.message || 'Unable to load admin records.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAdminData();
  }, [user]);

  const handleClaimAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthSubmitting(true);
    try {
      const res = await apiRequest<{ token: string; user: UserProfile }>(
        '/api/auth/admin-claim',
        {
          method: 'POST',
          body: JSON.stringify({ email: claimEmail, passcode: claimPasscode }),
        }
      );
      setSessionFromAdminAuth(res.token, res.user);
      notify('success', 'Administrator access claimed and unlocked.');
    } catch (err: any) {
      notify('error', err.message || 'Claim failed.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleVerifyPasscode = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthSubmitting(true);
    try {
      const res = await apiRequest<{ token: string; user: UserProfile }>(
        '/api/auth/admin-passcode',
        {
          method: 'POST',
          body: JSON.stringify({ passcode: verifyPasscode }),
        }
      );
      setSessionFromAdminAuth(res.token, res.user);
      notify('success', 'Administrator session unlocked.');
    } catch (err: any) {
      notify('error', err.message || 'Invalid passcode.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const openNewProductModal = () => {
    setEditingProduct(null);
    setPName('');
    setPSlug('');
    setPSku(`1KH-${Date.now().toString().slice(-4)}`);
    setPCategoryId(categories[0]?.id || '');
    setPShortDesc('');
    setPDesc('');
    setPPrice('150000');
    setPComparePrice('');
    setPStock('10');
    const defaultImg =
      '/src/assets/images/product_virunga_coat_1796491956179.jpg';
    setPImageUrl(defaultImg);
    setPGalleryUrls([defaultImg]);
    setPGalleryInput('');
    setPSpecs([{ label: 'Origin', value: 'Kigali Curated' }]);
    setPFeatured(false);
    setPTrending(false);
    setPBestSeller(false);
    setPNewArrival(true);
    setPSpecialOffer(false);
    setShowProductForm(true);
  };

  const openEditProductModal = (prod: Product) => {
    setEditingProduct(prod);
    setPName(prod.name);
    setPSlug(prod.slug);
    setPSku(prod.sku);
    setPCategoryId(prod.categoryId || '');
    setPShortDesc(prod.shortDescription || '');
    setPDesc(prod.description);
    setPPrice(String(prod.priceRwf));
    setPComparePrice(prod.compareAtPriceRwf ? String(prod.compareAtPriceRwf) : '');
    setPStock(String(prod.stock));
    setPImageUrl(prod.imageUrl);
    setPGalleryUrls(
      prod.galleryUrls && prod.galleryUrls.length > 0
        ? prod.galleryUrls
        : [prod.imageUrl]
    );
    setPGalleryInput('');
    setPSpecs(
      Array.isArray(prod.specifications) ? prod.specifications : []
    );
    setPFeatured(prod.isFeatured);
    setPTrending(Boolean(prod.isTrending));
    setPBestSeller(prod.isBestSeller);
    setPNewArrival(prod.isNewArrival);
    setPSpecialOffer(prod.isSpecialOffer);
    setShowProductForm(true);
  };

  const handleImageUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'primary' | 'gallery'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (target === 'primary') setUploadingImg(true);
    else setUploadingGalleryImg(true);

    try {
      const formData = new FormData();
      formData.append('image', file);
      const res = await apiRequest<{ imageUrl: string }>('/api/admin/upload', {
        method: 'POST',
        body: formData,
      });
      if (target === 'primary') {
        setPImageUrl(res.imageUrl);
        if (!pGalleryUrls.includes(res.imageUrl)) {
          setPGalleryUrls((prev) => [res.imageUrl, ...prev]);
        }
      } else {
        setPGalleryUrls((prev) =>
          prev.includes(res.imageUrl) ? prev : [...prev, res.imageUrl]
        );
      }
      notify('success', 'Product image uploaded.');
    } catch (err: any) {
      notify('error', err.message || 'Upload failed.');
    } finally {
      if (target === 'primary') setUploadingImg(false);
      else setUploadingGalleryImg(false);
      e.target.value = '';
    }
  };

  const handleAddGalleryUrl = () => {
    const clean = pGalleryInput.trim();
    if (!clean) return;
    if (!pGalleryUrls.includes(clean)) {
      setPGalleryUrls((prev) => [...prev, clean]);
    }
    setPGalleryInput('');
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedSpecs = pSpecs
      .map((s) => ({ label: s.label.trim(), value: s.value.trim() }))
      .filter((s) => s.label && s.value);

    const gallery = Array.from(
      new Set([pImageUrl.trim(), ...pGalleryUrls.map((g) => g.trim())])
    ).filter(Boolean);

    const payload = {
      name: pName,
      slug:
        pSlug ||
        pName
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, ''),
      sku: pSku,
      categoryId: pCategoryId ? Number(pCategoryId) : null,
      shortDescription: pShortDesc,
      description: pDesc,
      specifications: cleanedSpecs,
      priceRwf: Number(pPrice),
      compareAtPriceRwf: pComparePrice ? Number(pComparePrice) : null,
      stock: Number(pStock),
      imageUrl: pImageUrl,
      galleryUrls: gallery.length > 0 ? gallery : [pImageUrl],
      isFeatured: pFeatured,
      isTrending: pTrending,
      isBestSeller: pBestSeller,
      isNewArrival: pNewArrival,
      isSpecialOffer: pSpecialOffer,
      isActive: true,
    };

    try {
      if (editingProduct) {
        await apiRequest(`/api/admin/products/${editingProduct.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        notify('success', 'Product updated.');
      } else {
        await apiRequest('/api/admin/products', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        notify('success', 'Product created.');
      }
      setShowProductForm(false);
      await loadAdminData();
    } catch (err: any) {
      notify('error', err.message || 'Unable to save product.');
    }
  };

  const handleDeleteProduct = async (id: number) => {
    try {
      await apiRequest(`/api/admin/products/${id}`, { method: 'DELETE' });
      notify('success', 'Product deleted.');
      await loadAdminData();
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const handleQuickStockChange = async (prod: Product, delta: number) => {
    const nextStock = Math.max(0, prod.stock + delta);
    try {
      await apiRequest(`/api/admin/products/${prod.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ stock: nextStock }),
      });
      await loadAdminData();
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const startEditCategory = (cat: Category) => {
    setEditingCategory(cat);
    setCName(cat.name);
    setCSlug(cat.slug);
    setCDesc(cat.description);
    setCSortOrder(String(cat.sortOrder ?? 0));
  };

  const cancelEditCategory = () => {
    setEditingCategory(null);
    setCName('');
    setCSlug('');
    setCDesc('');
    setCSortOrder('0');
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingCategory) {
        await apiRequest(`/api/admin/categories/${editingCategory.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            name: cName,
            description: cDesc,
            sortOrder: Number(cSortOrder) || 0,
          }),
        });
        notify('success', 'Category updated.');
        cancelEditCategory();
      } else {
        await apiRequest('/api/admin/categories', {
          method: 'POST',
          body: JSON.stringify({
            name: cName,
            slug:
              cSlug ||
              cName
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, '-')
                .replace(/^-|-$/g, ''),
            description: cDesc,
            sortOrder: Number(cSortOrder) || 0,
          }),
        });
        cancelEditCategory();
        notify('success', 'Category added.');
      }
      await Promise.all([loadAdminData(), refreshCategories()]);
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const handleDeleteCategory = async (id: number) => {
    try {
      await apiRequest(`/api/admin/categories/${id}`, { method: 'DELETE' });
      if (editingCategory?.id === id) cancelEditCategory();
      notify('success', 'Category deleted.');
      await Promise.all([loadAdminData(), refreshCategories()]);
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const handleOrderStatusUpdate = async (
    orderId: number,
    deliveryStatus: string
  ) => {
    try {
      await apiRequest(`/api/admin/orders/${orderId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ deliveryStatus }),
      });
      notify(
        'success',
        `Order delivery status updated to ${deliveryStatus.replace(/_/g, ' ')}.`
      );
      await loadAdminData();
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const handleDownloadOrdersCsv = async () => {
    setExportingCsv(true);
    try {
      const headers = new Headers();
      const token = getInMemoryAuthToken();
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
      const res = await fetch('/api/admin/reports/orders.csv', { headers });
      if (!res.ok) {
        throw new Error('Failed to export orders report.');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `1000hills-orders-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      notify('success', 'Orders CSV report downloaded.');
    } catch (err: any) {
      notify('error', err.message || 'CSV export failed.');
    } finally {
      setExportingCsv(false);
    }
  };

  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/coupons', {
        method: 'POST',
        body: JSON.stringify({
          code: cpCode,
          discountType: cpType,
          discountValue: Number(cpValue),
          minOrderRwf: Number(cpMinOrder),
          isActive: true,
        }),
      });
      setCpCode('');
      notify('success', 'Discount coupon created.');
      await loadAdminData();
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const handleToggleCoupon = async (coupon: Coupon) => {
    try {
      await apiRequest(`/api/admin/coupons/${coupon.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !coupon.isActive }),
      });
      await loadAdminData();
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const handleDeleteCoupon = async (id: number) => {
    try {
      await apiRequest(`/api/admin/coupons/${id}`, { method: 'DELETE' });
      await loadAdminData();
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const handleToggleReview = async (id: number, current: boolean) => {
    try {
      await apiRequest(`/api/admin/reviews/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isApproved: !current }),
      });
      await loadAdminData();
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const handleDeleteReview = async (id: number) => {
    try {
      await apiRequest(`/api/admin/reviews/${id}`, { method: 'DELETE' });
      await loadAdminData();
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      await apiRequest<{ settings: SiteSettings }>('/api/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          kigali_delivery_fee_rwf: String(
            Number(settingsForm.kigali_delivery_fee_rwf) || 0
          ),
          provincial_delivery_fee_rwf: String(
            Number(settingsForm.provincial_delivery_fee_rwf) || 0
          ),
          free_delivery_threshold_rwf: String(
            Number(settingsForm.free_delivery_threshold_rwf) || 0
          ),
          store_slogan: settingsForm.store_slogan.trim(),
          support_email: settingsForm.support_email.trim(),
          support_phone: settingsForm.support_phone.trim(),
        }),
      });
      await refreshSiteSettings();
      notify('success', 'Store and Rwanda delivery settings updated.');
    } catch (err: any) {
      notify('error', err.message || 'Unable to save settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  // Unauthorized / Admin Gate View
  if (!user || user.role !== 'admin') {
    const needsFirstRunClaim =
      bootstrap && !bootstrap.configuredViaEnv && !bootstrap.claimed;

    return (
      <main className="max-w-[520px] mx-auto px-5 sm:px-8 py-14">
        <div className="bg-white border border-neutral-200 rounded-2xl overflow-hidden shadow-sm">
          <div className="bg-[#080808] px-8 py-6 flex flex-col items-center text-center border-b border-neutral-800">
            <img
              src="/assets/aistudio/Silver_1000HILLS_Online_Store_Logo_ed0fe5aa.png"
              alt="1000HILLS Online Store"
              className="h-14 w-auto object-contain"
            />
            <p className="text-[11px] font-mono uppercase tracking-[0.25em] text-[#BFC3C7] mt-2">
              Merchant Console
            </p>
          </div>

          <div className="p-8 sm:p-10 space-y-6">
            <div className="text-center space-y-2">
              <div className="w-11 h-11 rounded-full bg-[#F5F5F5] border border-neutral-200 flex items-center justify-center mx-auto mb-2">
                <Lock className="w-4 h-4 text-[#080808]" />
              </div>
              <h1 className="font-display text-2xl font-semibold text-[#080808]">
                Administrator Access
              </h1>
              <p className="text-xs text-neutral-600 leading-relaxed">
                Sign in with the authorized owner Google account, or unlock with
                your server administrator passcode.
              </p>
            </div>

            <button
              type="button"
              onClick={signInWithGoogle}
              className="w-full py-3 rounded-lg border border-neutral-300 text-sm font-medium text-[#080808] hover:border-[#080808] transition-colors"
            >
              Sign In with Google (Owner Account)
            </button>

            <div className="relative flex items-center">
              <div className="flex-grow border-t border-neutral-200" />
              <span className="shrink mx-4 text-xs text-neutral-400">
                or passcode
              </span>
              <div className="flex-grow border-t border-neutral-200" />
            </div>

            {needsFirstRunClaim ? (
              <form onSubmit={handleClaimAdmin} className="space-y-4">
                <div className="p-3.5 rounded-lg bg-[#F5F5F5] border border-neutral-200 text-xs text-neutral-700">
                  First-run setup: claim your administrator passcode to lock and
                  manage the 1000HILLS console.
                </div>
                <input
                  type="email"
                  required
                  value={claimEmail}
                  onChange={(e) => setClaimEmail(e.target.value)}
                  placeholder="Administrator email"
                  className="w-full px-4 py-3 text-sm bg-[#F5F5F5] border border-neutral-200 rounded-lg"
                />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={claimPasscode}
                  onChange={(e) => setClaimPasscode(e.target.value)}
                  placeholder="Choose passcode (8+ chars)"
                  className="w-full px-4 py-3 text-sm bg-[#F5F5F5] border border-neutral-200 rounded-lg"
                />
                <button
                  type="submit"
                  disabled={authSubmitting}
                  className="w-full py-3.5 rounded-lg bg-[#080808] text-white text-sm font-medium hover:bg-[#252525] transition-colors"
                >
                  {authSubmitting ? 'Claiming...' : 'Claim & Enter Console'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleVerifyPasscode} className="space-y-4">
                <input
                  type="password"
                  required
                  value={verifyPasscode}
                  onChange={(e) => setVerifyPasscode(e.target.value)}
                  placeholder="Administrator passcode"
                  className="w-full px-4 py-3 text-sm bg-[#F5F5F5] border border-neutral-200 rounded-lg"
                />
                <button
                  type="submit"
                  disabled={authSubmitting}
                  className="w-full py-3.5 rounded-lg bg-[#080808] text-white text-sm font-medium hover:bg-[#252525] transition-colors"
                >
                  {authSubmitting ? 'Verifying...' : 'Unlock Console'}
                </button>
              </form>
            )}
          </div>
        </div>
      </main>
    );
  }

  const sidebarItems: Array<{
    id: AdminTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'overview', label: 'Overview', icon: BarChart3 },
    { id: 'products', label: 'Products & Stock', icon: Package },
    { id: 'categories', label: 'Categories', icon: FolderKanban },
    { id: 'orders', label: 'Orders', icon: Receipt },
    { id: 'customers', label: 'Customers', icon: Users },
    { id: 'transactions', label: 'Transactions', icon: Check },
    { id: 'coupons', label: 'Coupons', icon: Tag },
    { id: 'reviews', label: 'Reviews', icon: MessageSquare },
    { id: 'settings', label: 'Settings & Logs', icon: Settings },
  ];

  const activeRevenueSeries = stats
    ? revenueRange === 'daily'
      ? stats.dailyRevenue
      : revenueRange === 'weekly'
        ? stats.weeklyRevenue
        : stats.monthlyRevenue
    : [];

  return (
    <main className="max-w-[1400px] mx-auto px-5 sm:px-8 py-10">
      <div className="flex flex-col lg:flex-row gap-8 items-start">
        {/* Sidebar */}
        <aside className="w-full lg:w-64 shrink-0 bg-[#F5F5F5] border border-neutral-200 rounded-2xl p-4 space-y-1">
          <div className="px-3 py-3 border-b border-neutral-200 mb-2">
            <p className="text-[11px] font-mono uppercase tracking-[0.15em] text-neutral-500">
              1000HILLS Admin
            </p>
            <p className="text-sm font-semibold text-[#080808] truncate mt-0.5">
              {user.email}
            </p>
          </div>
          {sidebarItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full px-3.5 py-2.5 rounded-lg text-xs font-medium flex items-center gap-2.5 transition-colors ${
                  activeTab === item.id
                    ? 'bg-[#080808] text-white'
                    : 'text-neutral-700 hover:bg-white hover:text-[#080808]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </aside>

        {/* Main Viewport */}
        <div className="flex-1 min-w-0 w-full space-y-8">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-neutral-200 pb-5">
            <div>
              <p className="text-xs text-neutral-500">
                Admin Console /{' '}
                {sidebarItems.find((s) => s.id === activeTab)?.label}
              </p>
              <h1 className="font-display text-3xl font-semibold text-[#080808]">
                {sidebarItems.find((s) => s.id === activeTab)?.label}
              </h1>
            </div>

            <div className="flex items-center gap-3">
              {activeTab === 'orders' && (
                <button
                  type="button"
                  onClick={handleDownloadOrdersCsv}
                  disabled={exportingCsv}
                  className="px-4 py-2.5 rounded-lg border border-neutral-300 bg-white text-[#080808] hover:border-[#080808] text-xs font-medium inline-flex items-center gap-2 whitespace-nowrap transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>
                    {exportingCsv ? 'Exporting...' : 'Download Orders CSV'}
                  </span>
                </button>
              )}

              {activeTab === 'products' && (
                <button
                  type="button"
                  onClick={openNewProductModal}
                  className="px-4 py-2.5 rounded-lg bg-[#080808] hover:bg-[#252525] text-white text-xs font-medium inline-flex items-center gap-2 whitespace-nowrap transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Product</span>
                </button>
              )}
            </div>
          </div>

          {loading && !stats ? (
            <div className="py-16 text-center text-sm text-neutral-500">
              Loading analytics and inventory...
            </div>
          ) : (
            <>
              {activeTab === 'overview' && stats && (
                <div className="space-y-8">
                  {/* KPI Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                    {[
                      {
                        label: 'Verified Revenue',
                        value: formatMoney(stats.totalRevenueRwf, 'RWF'),
                        sub: `${stats.paidOrders} paid orders`,
                      },
                      {
                        label: 'Orders & Fulfillment',
                        value: String(stats.totalOrders),
                        sub: `${stats.completedOrders} delivered · ${stats.pendingOrders} active`,
                      },
                      {
                        label: 'Registered Customers',
                        value: String(stats.totalCustomers),
                        sub: 'Active customer directory',
                      },
                      {
                        label: 'Catalog & Stock',
                        value: String(stats.totalProducts),
                        sub: `${stats.lowStockCount} low-stock alerts`,
                      },
                    ].map((kpi) => (
                      <div
                        key={kpi.label}
                        className="p-5 rounded-xl bg-white border border-neutral-200 space-y-1.5"
                      >
                        <p className="text-xs text-neutral-500">{kpi.label}</p>
                        <p className="text-2xl font-semibold text-[#080808] tabular-nums font-mono">
                          {kpi.value}
                        </p>
                        <p className="text-xs text-neutral-500 tabular-nums">
                          {kpi.sub}
                        </p>
                      </div>
                    ))}
                  </div>

                  {/* Sales Revenue Recharts + Payment Channels */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    <div className="lg:col-span-8 p-6 rounded-xl bg-white border border-neutral-200 space-y-5">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <h2 className="text-sm font-semibold text-[#080808]">
                            Sales & Revenue Analytics (RWF)
                          </h2>
                          <p className="text-xs text-neutral-500">
                            Verified storefront revenue grouped by{' '}
                            {revenueRange} interval
                          </p>
                        </div>
                        <div className="inline-flex rounded-lg border border-neutral-200 bg-[#F5F5F5] p-0.5 text-xs">
                          {(
                            [
                              { id: 'daily', label: 'Daily' },
                              { id: 'weekly', label: 'Weekly' },
                              { id: 'monthly', label: 'Monthly' },
                            ] as Array<{ id: RevenueRange; label: string }>
                          ).map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => setRevenueRange(opt.id)}
                              className={`px-3 py-1.5 rounded-md font-medium transition-colors ${
                                revenueRange === opt.id
                                  ? 'bg-[#080808] text-white'
                                  : 'text-neutral-600 hover:text-[#080808]'
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {activeRevenueSeries.length === 0 ? (
                        <div className="h-64 flex items-center justify-center text-xs text-neutral-500 bg-[#F5F5F5] rounded-lg">
                          Revenue charts populate automatically as orders are
                          placed and verified.
                        </div>
                      ) : (
                        <div className="h-64 w-full">
                          <ResponsiveContainer width="100%" height="100%">
                            <BarChart
                              data={activeRevenueSeries}
                              margin={{
                                top: 8,
                                right: 12,
                                left: 4,
                                bottom: 0,
                              }}
                            >
                              <CartesianGrid
                                strokeDasharray="3 3"
                                vertical={false}
                                stroke="#E5E5E5"
                              />
                              <XAxis
                                dataKey="label"
                                tick={{ fontSize: 11, fill: '#525252' }}
                                axisLine={{ stroke: '#E5E5E5' }}
                                tickLine={false}
                              />
                              <YAxis
                                tick={{ fontSize: 11, fill: '#525252' }}
                                axisLine={false}
                                tickLine={false}
                                tickFormatter={(val: number) =>
                                  val >= 1000
                                    ? `${Math.round(val / 1000)}k`
                                    : String(val)
                                }
                              />
                              <Tooltip
                                cursor={{ fill: '#F5F5F5' }}
                                contentStyle={{
                                  backgroundColor: '#080808',
                                  border: '1px solid #252525',
                                  borderRadius: '8px',
                                  color: '#FFFFFF',
                                  fontSize: '12px',
                                }}
                                formatter={(value: any, name: any) => {
                                  if (name === 'revenue') {
                                    return [
                                      `${Number(value || 0).toLocaleString()} RWF`,
                                      'Verified Revenue',
                                    ];
                                  }
                                  return [value, name];
                                }}
                                labelFormatter={(label, payload) => {
                                  const count =
                                    payload?.[0]?.payload?.ordersCount ?? 0;
                                  return `${label} (${count} orders)`;
                                }}
                              />
                              <Bar
                                dataKey="revenue"
                                fill="#080808"
                                radius={[6, 6, 0, 0]}
                                maxBarSize={44}
                              />
                            </BarChart>
                          </ResponsiveContainer>
                        </div>
                      )}
                    </div>

                    <div className="lg:col-span-4 p-6 rounded-xl bg-white border border-neutral-200 space-y-4">
                      <h2 className="text-sm font-semibold text-[#080808]">
                        Payment Channels
                      </h2>
                      {stats.methodBreakdown.length === 0 ? (
                        <p className="text-xs text-neutral-500">
                          No transactions yet.
                        </p>
                      ) : (
                        <div className="space-y-3">
                          {stats.methodBreakdown.map((m) => (
                            <div
                              key={m.method}
                              className="flex items-center justify-between text-xs border-b border-neutral-100 pb-2.5"
                            >
                              <span className="font-medium text-[#080808] uppercase">
                                {m.method.replace('_', ' ')} ({m.count})
                              </span>
                              <span className="font-mono text-neutral-700 tabular-nums">
                                {m.revenue.toLocaleString()} RWF
                              </span>
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="pt-3 border-t border-neutral-100 space-y-2.5">
                        <p className="text-xs font-semibold text-[#080808]">
                          Recent Activity
                        </p>
                        {stats.recentOrders.length === 0 ? (
                          <p className="text-xs text-neutral-500">
                            No recent orders.
                          </p>
                        ) : (
                          stats.recentOrders.slice(0, 4).map((ro) => (
                            <div
                              key={ro.id}
                              className="flex items-center justify-between text-xs"
                            >
                              <span className="font-mono text-[#080808]">
                                {ro.orderNumber}
                              </span>
                              <span className="text-neutral-500 capitalize">
                                {ro.deliveryStatus.replace(/_/g, ' ')}
                              </span>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'products' && (
                <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-[#F5F5F5] border-b border-neutral-200 text-neutral-600">
                          <th className="py-3 px-4 font-medium">Product</th>
                          <th className="py-3 px-4 font-medium">SKU</th>
                          <th className="py-3 px-4 font-medium">Visibility</th>
                          <th className="py-3 px-4 font-medium text-right">
                            Price
                          </th>
                          <th className="py-3 px-4 font-medium text-center">
                            Stock
                          </th>
                          <th className="py-3 px-4 font-medium text-right">
                            Actions
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-neutral-200">
                        {products.map((prod) => (
                          <tr
                            key={prod.id}
                            className="hover:bg-[#F5F5F5]/60 transition-colors"
                          >
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-3">
                                <div className="w-11 h-9 rounded overflow-hidden bg-[#F5F5F5] border border-neutral-200 shrink-0">
                                  <ProductImage
                                    src={prod.imageUrl}
                                    alt={prod.name}
                                    className="w-full h-full object-cover"
                                  />
                                </div>
                                <div>
                                  <p className="font-semibold text-[#080808]">
                                    {prod.name}
                                  </p>
                                  <p className="text-neutral-500">
                                    {prod.categoryName || 'Uncategorized'}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="py-3 px-4 font-mono text-neutral-600">
                              {prod.sku}
                            </td>
                            <td className="py-3 px-4">
                              <div className="flex flex-wrap gap-1">
                                {prod.isFeatured && (
                                  <span className="px-1.5 py-0.5 rounded bg-[#080808] text-white text-[10px]">
                                    Featured
                                  </span>
                                )}
                                {prod.isTrending && (
                                  <span className="px-1.5 py-0.5 rounded bg-[#252525] text-white text-[10px]">
                                    Trending
                                  </span>
                                )}
                                {prod.isBestSeller && (
                                  <span className="px-1.5 py-0.5 rounded bg-[#F5F5F5] border border-neutral-300 text-[#080808] text-[10px]">
                                    Best Seller
                                  </span>
                                )}
                                {prod.stock === 0 && (
                                  <span className="px-1.5 py-0.5 rounded bg-neutral-200 text-neutral-700 text-[10px]">
                                    Out of Stock
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-3 px-4 text-right font-mono font-medium tabular-nums">
                              {prod.priceRwf.toLocaleString()} RWF
                            </td>
                            <td className="py-3 px-4">
                              <div className="flex items-center justify-center gap-2 tabular-nums">
                                <button
                                  type="button"
                                  onClick={() => handleQuickStockChange(prod, -1)}
                                  className="w-6 h-6 rounded border border-neutral-300 hover:border-[#080808]"
                                >
                                  -
                                </button>
                                <span className="w-8 text-center font-mono font-semibold">
                                  {prod.stock}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleQuickStockChange(prod, 1)}
                                  className="w-6 h-6 rounded border border-neutral-300 hover:border-[#080808]"
                                >
                                  +
                                </button>
                              </div>
                            </td>
                            <td className="py-3 px-4 text-right">
                              <div className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => openEditProductModal(prod)}
                                  aria-label={`Edit ${prod.name}`}
                                  className="p-1.5 text-neutral-600 hover:text-[#080808]"
                                >
                                  <Edit3 className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteProduct(prod.id)}
                                  aria-label={`Delete ${prod.name}`}
                                  className="p-1.5 text-neutral-400 hover:text-red-600"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {activeTab === 'categories' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <div className="lg:col-span-7 bg-white border border-neutral-200 rounded-xl divide-y divide-neutral-200">
                    {categories.map((c) => (
                      <div
                        key={c.id}
                        className="p-4 flex items-center justify-between gap-4"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <p className="text-sm font-semibold text-[#080808]">
                              {c.name}
                            </p>
                            <span className="text-[11px] font-mono text-neutral-400">
                              #{c.sortOrder}
                            </span>
                          </div>
                          <p className="text-xs font-mono text-neutral-500">
                            /{c.slug}
                          </p>
                          <p className="text-xs text-neutral-600 mt-1">
                            {c.description}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => startEditCategory(c)}
                            aria-label={`Edit ${c.name}`}
                            className="p-2 text-neutral-600 hover:text-[#080808]"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteCategory(c.id)}
                            aria-label={`Delete ${c.name}`}
                            className="p-2 text-neutral-400 hover:text-red-600"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                  <form
                    onSubmit={handleSaveCategory}
                    className="lg:col-span-5 bg-[#F5F5F5] border border-neutral-200 rounded-xl p-6 space-y-4 h-fit"
                  >
                    <div className="flex items-center justify-between">
                      <h2 className="text-sm font-semibold text-[#080808]">
                        {editingCategory
                          ? `Edit Category: ${editingCategory.name}`
                          : 'Add Category'}
                      </h2>
                      {editingCategory && (
                        <button
                          type="button"
                          onClick={cancelEditCategory}
                          className="text-xs text-neutral-500 underline hover:text-[#080808]"
                        >
                          Cancel Edit
                        </button>
                      )}
                    </div>
                    <input
                      type="text"
                      required
                      value={cName}
                      onChange={(e) => setCName(e.target.value)}
                      placeholder="Category Name"
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-neutral-200 rounded-lg"
                    />
                    {!editingCategory && (
                      <input
                        type="text"
                        value={cSlug}
                        onChange={(e) => setCSlug(e.target.value)}
                        placeholder="Slug (auto-generated if empty)"
                        className="w-full px-3.5 py-2.5 text-sm bg-white border border-neutral-200 rounded-lg font-mono"
                      />
                    )}
                    <div>
                      <label className="block text-[11px] font-medium text-neutral-600 mb-1">
                        Display Order
                      </label>
                      <input
                        type="number"
                        value={cSortOrder}
                        onChange={(e) => setCSortOrder(e.target.value)}
                        className="w-full px-3.5 py-2 text-sm bg-white border border-neutral-200 rounded-lg font-mono"
                      />
                    </div>
                    <textarea
                      rows={2}
                      value={cDesc}
                      onChange={(e) => setCDesc(e.target.value)}
                      placeholder="Description"
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-neutral-200 rounded-lg"
                    />
                    <button
                      type="submit"
                      className="w-full py-2.5 rounded-lg bg-[#080808] hover:bg-[#252525] text-white text-xs font-medium transition-colors"
                    >
                      {editingCategory ? 'Update Category' : 'Create Category'}
                    </button>
                  </form>
                </div>
              )}

              {activeTab === 'orders' && (
                <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-[#F5F5F5] border-b border-neutral-200 text-neutral-600">
                          <th className="py-3 px-4 font-medium">Order</th>
                          <th className="py-3 px-4 font-medium">
                            Customer & Destination
                          </th>
                          <th className="py-3 px-4 font-medium">Payment</th>
                          <th className="py-3 px-4 font-medium text-right">
                            Total
                          </th>
                          <th className="py-3 px-4 font-medium">
                            Delivery Workflow
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-neutral-200">
                        {orders.length === 0 ? (
                          <tr>
                            <td
                              colSpan={5}
                              className="py-10 text-center text-neutral-500"
                            >
                              No orders placed yet.
                            </td>
                          </tr>
                        ) : (
                          orders.map((ord) => (
                            <tr key={ord.id}>
                              <td className="py-3.5 px-4 font-mono font-semibold text-[#080808]">
                                {ord.orderNumber}
                              </td>
                              <td className="py-3.5 px-4">
                                <p className="font-medium text-[#080808]">
                                  {ord.customerName}
                                </p>
                                <p className="text-neutral-500">
                                  {ord.shippingDistrict}
                                  {ord.shippingSector
                                    ? ` · ${ord.shippingSector}`
                                    : ''}
                                  , {ord.shippingProvince}
                                </p>
                              </td>
                              <td className="py-3.5 px-4 font-mono uppercase">
                                {ord.paymentMethod.replace('_', ' ')} ·{' '}
                                <span
                                  className={
                                    ord.paymentStatus === 'successful'
                                      ? 'text-emerald-700 font-semibold'
                                      : 'text-neutral-600'
                                  }
                                >
                                  {ord.paymentStatus}
                                </span>
                              </td>
                              <td className="py-3.5 px-4 text-right font-mono font-semibold tabular-nums">
                                {ord.totalRwf.toLocaleString()} RWF
                              </td>
                              <td className="py-3.5 px-4">
                                <select
                                  value={ord.deliveryStatus}
                                  onChange={(e) =>
                                    handleOrderStatusUpdate(
                                      ord.id,
                                      e.target.value
                                    )
                                  }
                                  className="px-2.5 py-1.5 rounded border border-neutral-300 bg-white text-xs font-medium text-[#080808]"
                                >
                                  {ORDER_STATUS_OPTIONS.map((opt) => (
                                    <option key={opt.value} value={opt.value}>
                                      {opt.label}
                                    </option>
                                  ))}
                                </select>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {activeTab === 'customers' && (
                <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-[#F5F5F5] border-b border-neutral-200 text-neutral-600">
                          <th className="py-3 px-4 font-medium">Customer</th>
                          <th className="py-3 px-4 font-medium">Phone</th>
                          <th className="py-3 px-4 font-medium">Role</th>
                          <th className="py-3 px-4 font-medium text-right">
                            Orders
                          </th>
                          <th className="py-3 px-4 font-medium text-right">
                            Total Spent
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-neutral-200">
                        {customers.map((c) => (
                          <tr key={c.id}>
                            <td className="py-3 px-4">
                              <p className="font-semibold text-[#080808]">
                                {c.fullName || 'Client'}
                              </p>
                              <p className="text-neutral-500">{c.email}</p>
                            </td>
                            <td className="py-3 px-4 font-mono">
                              {c.phone || '—'}
                            </td>
                            <td className="py-3 px-4 uppercase font-mono">
                              {c.role}
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums">
                              {c.orderCount}
                            </td>
                            <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums">
                              {c.totalSpentRwf.toLocaleString()} RWF
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {activeTab === 'transactions' && (
                <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-[#F5F5F5] border-b border-neutral-200 text-neutral-600">
                          <th className="py-3 px-4 font-medium">Reference</th>
                          <th className="py-3 px-4 font-medium">Order</th>
                          <th className="py-3 px-4 font-medium">Channel</th>
                          <th className="py-3 px-4 font-medium">Mode</th>
                          <th className="py-3 px-4 font-medium">Status</th>
                          <th className="py-3 px-4 font-medium text-right">
                            Amount
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-neutral-200">
                        {transactions.length === 0 ? (
                          <tr>
                            <td
                              colSpan={6}
                              className="py-10 text-center text-neutral-500"
                            >
                              No payment transactions recorded yet.
                            </td>
                          </tr>
                        ) : (
                          transactions.map((row) => (
                            <tr key={row.transaction.id}>
                              <td className="py-3 px-4 font-mono text-[#080808]">
                                {row.transaction.txRef}
                              </td>
                              <td className="py-3 px-4 font-mono">
                                {row.orderNumber}
                              </td>
                              <td className="py-3 px-4 uppercase">
                                {row.transaction.paymentMethod.replace(
                                  '_',
                                  ' '
                                )}
                              </td>
                              <td className="py-3 px-4 font-mono uppercase">
                                {row.transaction.mode}
                              </td>
                              <td className="py-3 px-4 font-mono uppercase font-semibold">
                                {row.transaction.status}
                              </td>
                              <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums">
                                {row.transaction.amountRwf.toLocaleString()} RWF
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {activeTab === 'coupons' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <div className="lg:col-span-7 bg-white border border-neutral-200 rounded-xl divide-y divide-neutral-200">
                    {coupons.map((cp) => (
                      <div
                        key={cp.id}
                        className="p-4 flex items-center justify-between gap-4 text-xs"
                      >
                        <div>
                          <p className="font-mono text-sm font-semibold text-[#080808]">
                            {cp.code}
                          </p>
                          <p className="text-neutral-600 mt-0.5 tabular-nums">
                            {cp.discountType === 'percentage'
                              ? `${cp.discountValue}% off`
                              : `${cp.discountValue.toLocaleString()} RWF off`}{' '}
                            · Min {cp.minOrderRwf.toLocaleString()} RWF · Used{' '}
                            {cp.usedCount}×
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleToggleCoupon(cp)}
                            className="px-3 py-1.5 rounded border border-neutral-300 font-medium"
                          >
                            {cp.isActive ? 'Disable' : 'Activate'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteCoupon(cp.id)}
                            aria-label="Delete coupon"
                            className="p-1.5 text-neutral-400 hover:text-red-600"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  <form
                    onSubmit={handleCreateCoupon}
                    className="lg:col-span-5 bg-[#F5F5F5] border border-neutral-200 rounded-xl p-6 space-y-4 h-fit"
                  >
                    <h2 className="text-sm font-semibold text-[#080808]">
                      Create Discount Coupon
                    </h2>
                    <input
                      type="text"
                      required
                      value={cpCode}
                      onChange={(e) => setCpCode(e.target.value.toUpperCase())}
                      placeholder="Code (e.g. RWANDA15)"
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-neutral-200 rounded-lg font-mono"
                    />
                    <div className="grid grid-cols-2 gap-3">
                      <select
                        value={cpType}
                        onChange={(e) =>
                          setCpType(e.target.value as 'percentage' | 'fixed')
                        }
                        className="px-3 py-2.5 text-sm bg-white border border-neutral-200 rounded-lg"
                      >
                        <option value="percentage">Percentage (%)</option>
                        <option value="fixed">Fixed (RWF)</option>
                      </select>
                      <input
                        type="number"
                        required
                        min={1}
                        value={cpValue}
                        onChange={(e) => setCpValue(e.target.value)}
                        placeholder="Value"
                        className="px-3.5 py-2.5 text-sm bg-white border border-neutral-200 rounded-lg font-mono"
                      />
                    </div>
                    <input
                      type="number"
                      required
                      min={0}
                      value={cpMinOrder}
                      onChange={(e) => setCpMinOrder(e.target.value)}
                      placeholder="Minimum Order (RWF)"
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-neutral-200 rounded-lg font-mono"
                    />
                    <button
                      type="submit"
                      className="w-full py-2.5 rounded-lg bg-[#080808] hover:bg-[#252525] text-white text-xs font-medium transition-colors"
                    >
                      Save Coupon
                    </button>
                  </form>
                </div>
              )}

              {activeTab === 'reviews' && (
                <div className="bg-white border border-neutral-200 rounded-xl divide-y divide-neutral-200">
                  {reviews.map((row) => (
                    <div
                      key={row.review.id}
                      className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs"
                    >
                      <div className="space-y-1">
                        <p className="font-semibold text-[#080808]">
                          {row.productName || 'Product'} · {row.review.rating}★
                          by {row.review.authorName}
                        </p>
                        <p className="text-neutral-600">{row.review.comment}</p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            handleToggleReview(
                              row.review.id,
                              row.review.isApproved
                            )
                          }
                          className="px-3 py-1.5 rounded border border-neutral-300 font-medium"
                        >
                          {row.review.isApproved ? 'Hide' : 'Approve'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteReview(row.review.id)}
                          aria-label="Delete review"
                          className="p-1.5 text-neutral-400 hover:text-red-600"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {activeTab === 'settings' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  {/* Rwanda Delivery & Store Settings */}
                  <form
                    onSubmit={handleSaveSettings}
                    className="lg:col-span-5 bg-white border border-neutral-200 rounded-xl p-6 space-y-4 h-fit"
                  >
                    <h2 className="text-sm font-semibold text-[#080808]">
                      Store & Rwanda Delivery Rates
                    </h2>
                    <p className="text-xs text-neutral-500">
                      Changes immediately update cart free-shipping progress,
                      checkout fees, and footer contact details.
                    </p>

                    <div className="space-y-3">
                      <div>
                        <label className="block text-xs font-medium text-neutral-600 mb-1">
                          Kigali Delivery Fee (RWF)
                        </label>
                        <input
                          type="number"
                          min={0}
                          required
                          value={settingsForm.kigali_delivery_fee_rwf}
                          onChange={(e) =>
                            setSettingsForm((s) => ({
                              ...s,
                              kigali_delivery_fee_rwf: e.target.value,
                            }))
                          }
                          className="w-full px-3.5 py-2.5 text-sm bg-[#F5F5F5] border border-neutral-200 rounded-lg font-mono"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-neutral-600 mb-1">
                          Upcountry / Provincial Delivery Fee (RWF)
                        </label>
                        <input
                          type="number"
                          min={0}
                          required
                          value={settingsForm.provincial_delivery_fee_rwf}
                          onChange={(e) =>
                            setSettingsForm((s) => ({
                              ...s,
                              provincial_delivery_fee_rwf: e.target.value,
                            }))
                          }
                          className="w-full px-3.5 py-2.5 text-sm bg-[#F5F5F5] border border-neutral-200 rounded-lg font-mono"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-neutral-600 mb-1">
                          Complimentary Delivery Threshold (RWF)
                        </label>
                        <input
                          type="number"
                          min={0}
                          required
                          value={settingsForm.free_delivery_threshold_rwf}
                          onChange={(e) =>
                            setSettingsForm((s) => ({
                              ...s,
                              free_delivery_threshold_rwf: e.target.value,
                            }))
                          }
                          className="w-full px-3.5 py-2.5 text-sm bg-[#F5F5F5] border border-neutral-200 rounded-lg font-mono"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-neutral-600 mb-1">
                          Brand Slogan
                        </label>
                        <input
                          type="text"
                          required
                          value={settingsForm.store_slogan}
                          onChange={(e) =>
                            setSettingsForm((s) => ({
                              ...s,
                              store_slogan: e.target.value,
                            }))
                          }
                          className="w-full px-3.5 py-2.5 text-sm bg-[#F5F5F5] border border-neutral-200 rounded-lg"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-neutral-600 mb-1">
                          Support Email
                        </label>
                        <input
                          type="email"
                          required
                          value={settingsForm.support_email}
                          onChange={(e) =>
                            setSettingsForm((s) => ({
                              ...s,
                              support_email: e.target.value,
                            }))
                          }
                          className="w-full px-3.5 py-2.5 text-sm bg-[#F5F5F5] border border-neutral-200 rounded-lg"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-neutral-600 mb-1">
                          Support Phone
                        </label>
                        <input
                          type="text"
                          required
                          value={settingsForm.support_phone}
                          onChange={(e) =>
                            setSettingsForm((s) => ({
                              ...s,
                              support_phone: e.target.value,
                            }))
                          }
                          className="w-full px-3.5 py-2.5 text-sm bg-[#F5F5F5] border border-neutral-200 rounded-lg font-mono"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={savingSettings}
                      className="w-full py-3 rounded-lg bg-[#080808] hover:bg-[#252525] text-white text-xs font-medium transition-colors"
                    >
                      {savingSettings ? 'Saving Settings...' : 'Save Settings'}
                    </button>
                  </form>

                  {/* Notification & Email Dispatch Log */}
                  <div className="lg:col-span-7 bg-white border border-neutral-200 rounded-xl overflow-hidden">
                    <div className="px-5 py-4 bg-[#F5F5F5] border-b border-neutral-200 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Bell className="w-4 h-4 text-[#080808]" />
                        <h2 className="text-sm font-semibold text-[#080808]">
                          Transactional Notifications Log
                        </h2>
                      </div>
                      <span className="text-xs font-mono text-neutral-500">
                        {notifications.length} recent
                      </span>
                    </div>

                    <div className="divide-y divide-neutral-200 max-h-[540px] overflow-y-auto">
                      {notifications.length === 0 ? (
                        <div className="p-8 text-center text-xs text-neutral-500">
                          No customer email notifications dispatched yet.
                        </div>
                      ) : (
                        notifications.map((n) => (
                          <div key={n.id} className="p-4 space-y-1 text-xs">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-semibold text-[#080808]">
                                {n.subject}
                              </span>
                              <span className="px-2 py-0.5 rounded bg-[#F5F5F5] border border-neutral-200 font-mono text-[10px] uppercase text-neutral-700">
                                {n.type.replace(/_/g, ' ')} · {n.status}
                              </span>
                            </div>
                            <p className="text-neutral-500 font-mono">
                              To: {n.recipientEmail} ·{' '}
                              {new Date(n.createdAt).toLocaleString()}
                            </p>
                            <p className="text-neutral-600 leading-relaxed">
                              {n.message}
                            </p>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Add / Edit Product Modal */}
      {showProductForm && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl border border-neutral-200 w-full max-w-2xl p-6 sm:p-8 space-y-5 my-8 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-neutral-200 pb-4">
              <h2 className="font-display text-2xl font-semibold text-[#080808]">
                {editingProduct ? 'Edit Product' : 'Add New Product'}
              </h2>
              <button
                type="button"
                onClick={() => setShowProductForm(false)}
                className="text-xs underline text-neutral-500 hover:text-[#080808]"
              >
                Cancel
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-neutral-600 mb-1">
                    Product Name
                  </label>
                  <input
                    type="text"
                    required
                    value={pName}
                    onChange={(e) => setPName(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-[#F5F5F5] border border-neutral-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-600 mb-1">
                    SKU
                  </label>
                  <input
                    type="text"
                    required
                    value={pSku}
                    onChange={(e) => setPSku(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-[#F5F5F5] border border-neutral-200 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-600 mb-1">
                    Slug
                  </label>
                  <input
                    type="text"
                    value={pSlug}
                    onChange={(e) => setPSlug(e.target.value)}
                    placeholder="auto-generated"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#F5F5F5] border border-neutral-200 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-600 mb-1">
                    Category
                  </label>
                  <select
                    value={pCategoryId}
                    onChange={(e) =>
                      setPCategoryId(
                        e.target.value ? Number(e.target.value) : ''
                      )
                    }
                    className="w-full px-3.5 py-2.5 text-sm bg-[#F5F5F5] border border-neutral-200 rounded-lg"
                  >
                    <option value="">Uncategorized</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-600 mb-1">
                    Price (RWF)
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={pPrice}
                    onChange={(e) => setPPrice(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-[#F5F5F5] border border-neutral-200 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-600 mb-1">
                    Compare-At Price (Optional RWF)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={pComparePrice}
                    onChange={(e) => setPComparePrice(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-[#F5F5F5] border border-neutral-200 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-600 mb-1">
                    Available Stock
                  </label>
                  <input
                    type="number"
                    required
                    min={0}
                    value={pStock}
                    onChange={(e) => setPStock(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-[#F5F5F5] border border-neutral-200 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-600 mb-1">
                    Upload Primary Image
                  </label>
                  <label className="w-full px-3.5 py-2.5 text-xs bg-[#F5F5F5] border border-neutral-300 rounded-lg flex items-center justify-center gap-2 cursor-pointer hover:border-[#080808]">
                    <Upload className="w-3.5 h-3.5" />
                    <span>
                      {uploadingImg ? 'Uploading...' : 'Choose JPEG/PNG/WebP'}
                    </span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => handleImageUpload(e, 'primary')}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-600 mb-1">
                  Primary Image Path / URL
                </label>
                <input
                  type="text"
                  required
                  value={pImageUrl}
                  onChange={(e) => setPImageUrl(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-xs bg-[#F5F5F5] border border-neutral-200 rounded-lg font-mono"
                />
              </div>

              {/* Multi-Image Gallery Section */}
              <div className="p-4 rounded-xl bg-[#F5F5F5] border border-neutral-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#080808]">
                    Product Gallery ({pGalleryUrls.length} images)
                  </span>
                  <label className="px-3 py-1.5 rounded-lg bg-white border border-neutral-300 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer hover:border-[#080808]">
                    <Upload className="w-3 h-3" />
                    <span>
                      {uploadingGalleryImg
                        ? 'Uploading...'
                        : 'Upload Gallery Image'}
                    </span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => handleImageUpload(e, 'gallery')}
                      className="hidden"
                    />
                  </label>
                </div>

                {pGalleryUrls.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {pGalleryUrls.map((url) => (
                      <div
                        key={url}
                        className="relative w-16 h-16 rounded-lg overflow-hidden border border-neutral-300 bg-white group"
                      >
                        <ProductImage
                          src={url}
                          alt="Gallery item"
                          className="w-full h-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setPGalleryUrls((prev) =>
                              prev.filter((u) => u !== url)
                            )
                          }
                          aria-label="Remove gallery image"
                          className="absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-[#080808] text-white flex items-center justify-center opacity-85 hover:opacity-100"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={pGalleryInput}
                    onChange={(e) => setPGalleryInput(e.target.value)}
                    placeholder="Add additional image URL..."
                    className="flex-1 px-3 py-2 text-xs bg-white border border-neutral-200 rounded-lg font-mono"
                  />
                  <button
                    type="button"
                    onClick={handleAddGalleryUrl}
                    className="px-3.5 py-2 rounded-lg border border-neutral-300 bg-white text-xs font-medium hover:border-[#080808]"
                  >
                    Add URL
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-600 mb-1">
                  Short Summary
                </label>
                <input
                  type="text"
                  value={pShortDesc}
                  onChange={(e) => setPShortDesc(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-[#F5F5F5] border border-neutral-200 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-600 mb-1">
                  Full Description
                </label>
                <textarea
                  required
                  rows={3}
                  value={pDesc}
                  onChange={(e) => setPDesc(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-[#F5F5F5] border border-neutral-200 rounded-lg"
                />
              </div>

              {/* Specifications Editor */}
              <div className="p-4 rounded-xl bg-[#F5F5F5] border border-neutral-200 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#080808]">
                    Specifications
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setPSpecs((prev) => [...prev, { label: '', value: '' }])
                    }
                    className="text-xs font-medium text-[#080808] underline"
                  >
                    + Add Spec
                  </button>
                </div>
                {pSpecs.map((spec, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                    <input
                      type="text"
                      value={spec.label}
                      onChange={(e) =>
                        setPSpecs((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, label: e.target.value } : row
                          )
                        )
                      }
                      placeholder="Label (e.g. Warranty)"
                      className="col-span-5 px-2.5 py-1.5 text-xs bg-white border border-neutral-200 rounded"
                    />
                    <input
                      type="text"
                      value={spec.value}
                      onChange={(e) =>
                        setPSpecs((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, value: e.target.value } : row
                          )
                        )
                      }
                      placeholder="Value (e.g. 12 Months)"
                      className="col-span-6 px-2.5 py-1.5 text-xs bg-white border border-neutral-200 rounded"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setPSpecs((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="col-span-1 text-neutral-400 hover:text-red-600 flex justify-center"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap gap-4 text-xs text-neutral-700 pt-1">
                <label className="inline-flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={pFeatured}
                    onChange={(e) => setPFeatured(e.target.checked)}
                    className="accent-[#080808]"
                  />
                  <span>Featured</span>
                </label>
                <label className="inline-flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={pTrending}
                    onChange={(e) => setPTrending(e.target.checked)}
                    className="accent-[#080808]"
                  />
                  <span>Trending</span>
                </label>
                <label className="inline-flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={pBestSeller}
                    onChange={(e) => setPBestSeller(e.target.checked)}
                    className="accent-[#080808]"
                  />
                  <span>Best Seller</span>
                </label>
                <label className="inline-flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={pNewArrival}
                    onChange={(e) => setPNewArrival(e.target.checked)}
                    className="accent-[#080808]"
                  />
                  <span>New Arrival</span>
                </label>
                <label className="inline-flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={pSpecialOffer}
                    onChange={(e) => setPSpecialOffer(e.target.checked)}
                    className="accent-[#080808]"
                  />
                  <span>Special Offer</span>
                </label>
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-neutral-200">
                <button
                  type="button"
                  onClick={() => setShowProductForm(false)}
                  className="px-5 py-2.5 rounded-lg border border-neutral-300 text-xs font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 rounded-lg bg-[#080808] hover:bg-[#252525] text-white text-xs font-medium transition-colors"
                >
                  {editingProduct ? 'Save Changes' : 'Create Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
};
