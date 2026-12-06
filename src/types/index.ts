export type CurrencyCode = 'RWF' | 'USD';

export interface UserProfile {
  id: number;
  email: string;
  fullName: string;
  phone: string;
  role: 'customer' | 'admin';
  emailVerified: boolean;
}

export interface Category {
  id: number;
  name: string;
  slug: string;
  description: string;
  sortOrder: number;
}

export interface ProductSpecification {
  label: string;
  value: string;
}

export interface Review {
  id: number;
  productId: number;
  authorName: string;
  rating: number;
  title: string;
  comment: string;
  isApproved: boolean;
  createdAt: string;
}

export interface Product {
  id: number;
  name: string;
  slug: string;
  sku: string;
  categoryId: number | null;
  categoryName?: string;
  categorySlug?: string;
  shortDescription: string;
  description: string;
  specifications: ProductSpecification[];
  priceRwf: number;
  compareAtPriceRwf: number | null;
  stock: number;
  availabilityStatus?: 'in_stock' | 'low_stock' | 'out_of_stock' | string;
  imageUrl: string;
  galleryUrls: string[];
  isFeatured: boolean;
  isTrending?: boolean;
  isBestSeller: boolean;
  isNewArrival: boolean;
  isSpecialOffer: boolean;
  isActive: boolean;
  salesCount: number;
  ratingAverage?: number | null;
  ratingCount?: number;
  reviews?: Review[];
  relatedProducts?: Product[];
}

export interface CartItem {
  id: number;
  productId: number;
  slug: string;
  name: string;
  sku: string;
  priceRwf: number;
  imageUrl: string;
  stock: number;
  quantity: number;
}

export interface Address {
  id: number;
  label: string;
  recipientName: string;
  phone: string;
  province: string;
  district: string;
  sector: string;
  cell: string;
  village: string;
  streetAddress: string;
  isDefault: boolean;
}

export interface OrderItem {
  id: number;
  productId: number | null;
  productName: string;
  productSku: string;
  productImage: string;
  unitPriceRwf: number;
  quantity: number;
  lineTotalRwf: number;
}

export interface TrackingEvent {
  status: string;
  label: string;
  timestamp: string;
  note?: string;
}

export type OrderDeliveryStatus =
  | 'pending_payment'
  | 'paid'
  | 'processing'
  | 'ready_for_delivery'
  | 'shipped'
  | 'delivered'
  | 'cancelled'
  | 'refunded';

export interface Order {
  id: number;
  orderNumber: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  shippingProvince: string;
  shippingDistrict: string;
  shippingSector: string;
  shippingCell: string;
  shippingVillage: string;
  shippingAddress: string;
  deliveryNotes: string;
  subtotalRwf: number;
  deliveryFeeRwf: number;
  discountRwf: number;
  totalRwf: number;
  couponCode: string | null;
  paymentMethod: 'mtn_momo' | 'airtel_money' | 'card';
  paymentStatus: 'pending' | 'successful' | 'failed' | 'refunded';
  deliveryStatus: OrderDeliveryStatus;
  trackingTimeline: TrackingEvent[];
  items: OrderItem[];
  createdAt: string;
}

export interface Coupon {
  id: number;
  code: string;
  discountType: 'percentage' | 'fixed';
  discountValue: number;
  minOrderRwf: number;
  maxUses: number | null;
  usedCount: number;
  isActive: boolean;
  createdAt: string;
}

export interface SiteSettings {
  kigali_delivery_fee_rwf: string;
  provincial_delivery_fee_rwf: string;
  free_delivery_threshold_rwf: string;
  store_slogan: string;
  support_email: string;
  support_phone: string;
  [key: string]: string;
}

export interface RevenuePoint {
  label: string;
  revenue: number;
  ordersCount: number;
}

export interface AdminStats {
  totalRevenueRwf: number;
  totalOrders: number;
  paidOrders: number;
  completedOrders: number;
  pendingOrders: number;
  totalCustomers: number;
  totalProducts: number;
  lowStockCount: number;
  recentOrders: Order[];
  dailyRevenue: RevenuePoint[];
  weeklyRevenue: RevenuePoint[];
  monthlyRevenue: RevenuePoint[];
  methodBreakdown: Array<{ method: string; count: number; revenue: number }>;
}

export interface PublicHighlightReview {
  review: Review;
  productName: string | null;
  productSlug: string | null;
}
