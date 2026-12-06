import { relations } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull().unique(),
  fullName: text('full_name').notNull().default(''),
  phone: text('phone').notNull().default(''),
  passwordHash: text('password_hash'),
  role: text('role').notNull().default('customer'), // 'customer' | 'admin'
  emailVerified: boolean('email_verified').notNull().default(false),
  emailVerifiedAt: timestamp('email_verified_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const profiles = pgTable('profiles', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  fullName: text('full_name').notNull().default(''),
  email: text('email').notNull(),
  phone: text('phone').notNull().default(''),
  preferredLocale: text('preferred_locale').notNull().default('en'),
  emailVerified: boolean('email_verified').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const userRoles = pgTable(
  'user_roles',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    role: text('role').notNull().default('customer'), // 'customer' | 'admin'
    grantedAt: timestamp('granted_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('user_roles_user_role_idx').on(table.userId, table.role)]
);

export const authTokens = pgTable(
  'auth_tokens',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    tokenHash: text('token_hash').notNull().unique(),
    tokenType: text('token_type').notNull(), // 'email_verification' | 'password_reset'
    expiresAt: timestamp('expires_at').notNull(),
    usedAt: timestamp('used_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('auth_tokens_user_idx').on(table.userId)]
);

export const adminCredentials = pgTable('admin_credentials', {
  id: serial('id').primaryKey(),
  passcodeHash: text('passcode_hash').notNull(),
  claimedByEmail: text('claimed_by_email').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const categories = pgTable('categories', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  description: text('description').notNull().default(''),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const products = pgTable(
  'products',
  {
    id: serial('id').primaryKey(),
    name: text('name').notNull(),
    slug: text('slug').notNull().unique(),
    sku: text('sku').notNull().unique(),
    categoryId: integer('category_id').references(() => categories.id, {
      onDelete: 'set null',
    }),
    shortDescription: text('short_description').notNull().default(''),
    description: text('description').notNull(),
    specifications: jsonb('specifications')
      .$type<Array<{ label: string; value: string }>>()
      .notNull()
      .default([]),
    priceRwf: integer('price_rwf').notNull(),
    compareAtPriceRwf: integer('compare_at_price_rwf'),
    stock: integer('stock').notNull().default(0),
    availabilityStatus: text('availability_status').notNull().default('in_stock'), // 'in_stock' | 'low_stock' | 'out_of_stock'
    imageUrl: text('image_url').notNull(),
    galleryUrls: jsonb('gallery_urls').$type<string[]>().notNull().default([]),
    isFeatured: boolean('is_featured').notNull().default(false),
    isTrending: boolean('is_trending').notNull().default(false),
    isBestSeller: boolean('is_best_seller').notNull().default(false),
    isNewArrival: boolean('is_new_arrival').notNull().default(false),
    isSpecialOffer: boolean('is_special_offer').notNull().default(false),
    isActive: boolean('is_active').notNull().default(true),
    salesCount: integer('sales_count').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('products_category_idx').on(table.categoryId),
    index('products_active_idx').on(table.isActive),
  ]
);

export const productImages = pgTable(
  'product_images',
  {
    id: serial('id').primaryKey(),
    productId: integer('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    imageUrl: text('image_url').notNull(),
    altText: text('alt_text').notNull().default(''),
    sortOrder: integer('sort_order').notNull().default(0),
    isPrimary: boolean('is_primary').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('product_images_product_idx').on(table.productId)]
);

export const reviews = pgTable(
  'reviews',
  {
    id: serial('id').primaryKey(),
    productId: integer('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    authorName: text('author_name').notNull(),
    rating: integer('rating').notNull(),
    title: text('title').notNull().default(''),
    comment: text('comment').notNull(),
    isApproved: boolean('is_approved').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('reviews_product_idx').on(table.productId)]
);

export const coupons = pgTable('coupons', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  discountType: text('discount_type').notNull(), // 'percentage' | 'fixed'
  discountValue: integer('discount_value').notNull(),
  minOrderRwf: integer('min_order_rwf').notNull().default(0),
  maxUses: integer('max_uses'),
  usedCount: integer('used_count').notNull().default(0),
  isActive: boolean('is_active').notNull().default(true),
  expiresAt: timestamp('expires_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const addresses = pgTable(
  'addresses',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    label: text('label').notNull(),
    recipientName: text('recipient_name').notNull(),
    phone: text('phone').notNull(),
    province: text('province').notNull().default('Kigali City'),
    district: text('district').notNull(),
    sector: text('sector').notNull().default(''),
    cell: text('cell').notNull().default(''),
    village: text('village').notNull().default(''),
    streetAddress: text('street_address').notNull(),
    isDefault: boolean('is_default').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('addresses_user_idx').on(table.userId)]
);

export const wishlists = pgTable(
  'wishlists',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    productId: integer('product_id').references(() => products.id, {
      onDelete: 'cascade',
    }),
    name: text('name').notNull().default('Saved Items'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('wishlists_user_product_idx').on(table.userId, table.productId),
  ]
);

export const wishlistItems = pgTable(
  'wishlist_items',
  {
    id: serial('id').primaryKey(),
    wishlistId: integer('wishlist_id').references(() => wishlists.id, {
      onDelete: 'cascade',
    }),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    productId: integer('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('wishlist_items_user_product_idx').on(table.userId, table.productId),
  ]
);

export const carts = pgTable('carts', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id, {
    onDelete: 'cascade',
  }),
  guestSessionId: text('guest_session_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const cartItems = pgTable(
  'cart_items',
  {
    id: serial('id').primaryKey(),
    cartId: integer('cart_id').references(() => carts.id, {
      onDelete: 'cascade',
    }),
    userId: integer('user_id').references(() => users.id, {
      onDelete: 'cascade',
    }),
    guestSessionId: text('guest_session_id'),
    productId: integer('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    quantity: integer('quantity').notNull().default(1),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('cart_items_user_idx').on(table.userId),
    index('cart_items_guest_idx').on(table.guestSessionId),
  ]
);

export const orders = pgTable(
  'orders',
  {
    id: serial('id').primaryKey(),
    orderNumber: text('order_number').notNull().unique(),
    userId: integer('user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    customerName: text('customer_name').notNull(),
    customerEmail: text('customer_email').notNull(),
    customerPhone: text('customer_phone').notNull(),
    shippingProvince: text('shipping_province').notNull().default('Kigali City'),
    shippingDistrict: text('shipping_district').notNull(),
    shippingSector: text('shipping_sector').notNull().default(''),
    shippingCell: text('shipping_cell').notNull().default(''),
    shippingVillage: text('shipping_village').notNull().default(''),
    shippingAddress: text('shipping_address').notNull(),
    deliveryNotes: text('delivery_notes').notNull().default(''),
    subtotalRwf: integer('subtotal_rwf').notNull(),
    deliveryFeeRwf: integer('delivery_fee_rwf').notNull(),
    discountRwf: integer('discount_rwf').notNull().default(0),
    totalRwf: integer('total_rwf').notNull(),
    couponCode: text('coupon_code'),
    paymentMethod: text('payment_method').notNull(), // 'mtn_momo' | 'airtel_money' | 'card'
    paymentStatus: text('payment_status').notNull().default('pending'), // 'pending' | 'successful' | 'failed' | 'refunded'
    deliveryStatus: text('delivery_status').notNull().default('pending_payment'), // 'pending_payment' | 'paid' | 'processing' | 'ready_for_delivery' | 'shipped' | 'delivered' | 'cancelled' | 'refunded'
    trackingTimeline: jsonb('tracking_timeline')
      .$type<
        Array<{
          status: string;
          label: string;
          timestamp: string;
          note?: string;
        }>
      >()
      .notNull()
      .default([]),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('orders_user_idx').on(table.userId),
    index('orders_created_idx').on(table.createdAt),
  ]
);

export const orderItems = pgTable(
  'order_items',
  {
    id: serial('id').primaryKey(),
    orderId: integer('order_id')
      .references(() => orders.id, { onDelete: 'cascade' })
      .notNull(),
    productId: integer('product_id').references(() => products.id, {
      onDelete: 'set null',
    }),
    productName: text('product_name').notNull(),
    productSku: text('product_sku').notNull(),
    productImage: text('product_image').notNull(),
    unitPriceRwf: integer('unit_price_rwf').notNull(),
    quantity: integer('quantity').notNull(),
    lineTotalRwf: integer('line_total_rwf').notNull(),
  },
  (table) => [index('order_items_order_idx').on(table.orderId)]
);

export const payments = pgTable(
  'payments',
  {
    id: serial('id').primaryKey(),
    orderId: integer('order_id')
      .references(() => orders.id, { onDelete: 'cascade' })
      .notNull(),
    txRef: text('tx_ref').notNull().unique(),
    idempotencyKey: text('idempotency_key').notNull().unique(),
    provider: text('provider').notNull().default('flutterwave'),
    providerTransactionId: text('provider_transaction_id'),
    paymentMethod: text('payment_method').notNull(),
    amountRwf: integer('amount_rwf').notNull(),
    currency: text('currency').notNull().default('RWF'),
    status: text('status').notNull().default('pending'), // 'pending' | 'successful' | 'failed' | 'unconfigured' | 'refunded'
    mode: text('mode').notNull().default('unconfigured'), // 'sandbox' | 'live' | 'unconfigured'
    payerPhone: text('payer_phone'),
    rawSummary: jsonb('raw_summary')
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    verifiedAt: timestamp('verified_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('payments_order_idx').on(table.orderId)]
);

// Retained for backward schema compatibility
export const paymentTransactions = pgTable('payment_transactions', {
  id: serial('id').primaryKey(),
  orderId: integer('order_id')
    .references(() => orders.id, { onDelete: 'cascade' })
    .notNull(),
  txRef: text('tx_ref').notNull().unique(),
  provider: text('provider').notNull().default('flutterwave'),
  providerTransactionId: text('provider_transaction_id'),
  paymentMethod: text('payment_method').notNull(),
  amountRwf: integer('amount_rwf').notNull(),
  currency: text('currency').notNull().default('RWF'),
  status: text('status').notNull().default('pending'),
  mode: text('mode').notNull().default('sandbox'),
  payerPhone: text('payer_phone'),
  rawSummary: jsonb('raw_summary')
    .$type<Record<string, unknown>>()
    .notNull()
    .default({}),
  verifiedAt: timestamp('verified_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const notifications = pgTable(
  'notifications',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    orderId: integer('order_id').references(() => orders.id, {
      onDelete: 'set null',
    }),
    type: text('type').notNull(), // 'order_confirmation' | 'order_status' | 'email_verification' | 'password_reset'
    channel: text('channel').notNull().default('email'),
    recipientEmail: text('recipient_email').notNull(),
    subject: text('subject').notNull(),
    message: text('message').notNull(),
    status: text('status').notNull().default('logged'), // 'sent' | 'logged' | 'failed'
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('notifications_user_idx').on(table.userId)]
);

export const siteSettings = pgTable('site_settings', {
  id: serial('id').primaryKey(),
  key: text('key').notNull().unique(),
  value: text('value').notNull(),
  description: text('description').notNull().default(''),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const newsletterSubscribers = pgTable('newsletter_subscribers', {
  id: serial('id').primaryKey(),
  email: text('email').notNull().unique(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Relations
export const usersRelations = relations(users, ({ one, many }) => ({
  profile: one(profiles, { fields: [users.id], references: [profiles.userId] }),
  roles: many(userRoles),
  addresses: many(addresses),
  wishlistItems: many(wishlistItems),
  orders: many(orders),
  reviews: many(reviews),
  notifications: many(notifications),
}));

export const categoriesRelations = relations(categories, ({ many }) => ({
  products: many(products),
}));

export const productsRelations = relations(products, ({ one, many }) => ({
  category: one(categories, {
    fields: [products.categoryId],
    references: [categories.id],
  }),
  images: many(productImages),
  reviews: many(reviews),
}));

export const productImagesRelations = relations(productImages, ({ one }) => ({
  product: one(products, {
    fields: [productImages.productId],
    references: [products.id],
  }),
}));

export const reviewsRelations = relations(reviews, ({ one }) => ({
  product: one(products, {
    fields: [reviews.productId],
    references: [products.id],
  }),
  user: one(users, {
    fields: [reviews.userId],
    references: [users.id],
  }),
}));

export const ordersRelations = relations(orders, ({ one, many }) => ({
  user: one(users, {
    fields: [orders.userId],
    references: [users.id],
  }),
  items: many(orderItems),
  payments: many(payments),
}));

export const orderItemsRelations = relations(orderItems, ({ one }) => ({
  order: one(orders, {
    fields: [orderItems.orderId],
    references: [orders.id],
  }),
  product: one(products, {
    fields: [orderItems.productId],
    references: [products.id],
  }),
}));

export const paymentsRelations = relations(payments, ({ one }) => ({
  order: one(orders, {
    fields: [payments.orderId],
    references: [orders.id],
  }),
}));
