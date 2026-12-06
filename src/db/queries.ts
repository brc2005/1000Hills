import crypto from 'node:crypto';
import { and, asc, desc, eq, gte, ilike, lte, or, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  addresses,
  adminCredentials,
  authTokens,
  cartItems,
  carts,
  categories,
  coupons,
  newsletterSubscribers,
  notifications,
  orderItems,
  orders,
  payments,
  productImages,
  products,
  profiles,
  reviews,
  siteSettings,
  userRoles,
  users,
  wishlistItems,
} from './schema.ts';
import { isAdminEmail } from '../lib/security.ts';

function wrapDbError(context: string, error: unknown): never {
  console.error(`Database error (${context}):`, error);
  throw new Error(`Unable to complete ${context}. Please try again.`, {
    cause: error,
  });
}

function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function deriveAvailabilityStatus(stock: number): string {
  if (stock <= 0) return 'out_of_stock';
  if (stock <= 5) return 'low_stock';
  return 'in_stock';
}

async function syncProfileAndRole(user: typeof users.$inferSelect) {
  await db
    .insert(profiles)
    .values({
      userId: user.id,
      fullName: user.fullName,
      email: user.email,
      phone: user.phone,
      emailVerified: user.emailVerified,
    })
    .onConflictDoUpdate({
      target: profiles.userId,
      set: {
        fullName: user.fullName,
        email: user.email,
        phone: user.phone,
        emailVerified: user.emailVerified,
        updatedAt: new Date(),
      },
    });

  await db
    .insert(userRoles)
    .values({
      userId: user.id,
      role: user.role === 'admin' ? 'admin' : 'customer',
    })
    .onConflictDoNothing();
}

export async function getOrCreateFirebaseUser(
  uid: string,
  email: string,
  fullName?: string
) {
  try {
    const normalizedEmail = email.trim().toLowerCase();
    const shouldBeAdmin = isAdminEmail(normalizedEmail);

    const existingByEmail = await db
      .select()
      .from(users)
      .where(eq(users.email, normalizedEmail))
      .limit(1);

    let userRecord: typeof users.$inferSelect;

    if (existingByEmail.length > 0) {
      const existing = existingByEmail[0];
      const nextRole = shouldBeAdmin ? 'admin' : existing.role;
      const updated = await db
        .update(users)
        .set({
          uid,
          fullName:
            existing.fullName || fullName || normalizedEmail.split('@')[0],
          role: nextRole,
          emailVerified: true,
          emailVerifiedAt: existing.emailVerifiedAt || new Date(),
          updatedAt: new Date(),
        })
        .where(eq(users.id, existing.id))
        .returning();
      userRecord = updated[0];
    } else {
      const inserted = await db
        .insert(users)
        .values({
          uid,
          email: normalizedEmail,
          fullName: fullName || normalizedEmail.split('@')[0],
          role: shouldBeAdmin ? 'admin' : 'customer',
          emailVerified: true,
          emailVerifiedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: users.uid,
          set: {
            email: normalizedEmail,
            role: shouldBeAdmin ? 'admin' : 'customer',
            updatedAt: new Date(),
          },
        })
        .returning();
      userRecord = inserted[0];
    }

    await syncProfileAndRole(userRecord);
    return userRecord;
  } catch (error) {
    wrapDbError('user synchronization', error);
  }
}

export async function registerPasswordUser(data: {
  uid: string;
  email: string;
  fullName: string;
  phone: string;
  passwordHash: string;
}) {
  try {
    const normalizedEmail = data.email.trim().toLowerCase();
    const role = isAdminEmail(normalizedEmail) ? 'admin' : 'customer';
    const inserted = await db
      .insert(users)
      .values({
        uid: data.uid,
        email: normalizedEmail,
        fullName: data.fullName.trim(),
        phone: data.phone.trim(),
        passwordHash: data.passwordHash,
        role,
        emailVerified: false,
      })
      .returning();
    const userRecord = inserted[0];
    await syncProfileAndRole(userRecord);
    return userRecord;
  } catch (error) {
    wrapDbError('user registration', error);
  }
}

export async function findUserByEmail(email: string) {
  try {
    const rows = await db
      .select()
      .from(users)
      .where(eq(users.email, email.trim().toLowerCase()))
      .limit(1);
    return rows[0] || null;
  } catch (error) {
    wrapDbError('user lookup', error);
  }
}

export async function findUserById(id: number) {
  try {
    const rows = await db.select().from(users).where(eq(users.id, id)).limit(1);
    return rows[0] || null;
  } catch (error) {
    wrapDbError('user retrieval', error);
  }
}

export async function updateUserProfile(
  userId: number,
  data: { fullName?: string; phone?: string }
) {
  try {
    const rows = await db
      .update(users)
      .set({
        ...(data.fullName !== undefined
          ? { fullName: data.fullName.trim() }
          : {}),
        ...(data.phone !== undefined ? { phone: data.phone.trim() } : {}),
        updatedAt: new Date(),
      })
      .where(eq(users.id, userId))
      .returning();
    if (rows[0]) await syncProfileAndRole(rows[0]);
    return rows[0];
  } catch (error) {
    wrapDbError('profile update', error);
  }
}

export async function createUserAuthToken(
  userId: number,
  tokenType: 'email_verification' | 'password_reset',
  ttlMinutes = 60
): Promise<string> {
  try {
    const rawToken = crypto.randomBytes(24).toString('hex');
    const tokenHash = hashToken(rawToken);
    const expiresAt = new Date(Date.now() + ttlMinutes * 60 * 1000);
    await db.insert(authTokens).values({
      userId,
      tokenHash,
      tokenType,
      expiresAt,
    });
    return rawToken;
  } catch (error) {
    wrapDbError('token creation', error);
  }
}

export async function verifyEmailWithToken(rawToken: string) {
  try {
    const tokenHash = hashToken(rawToken.trim());
    const rows = await db
      .select()
      .from(authTokens)
      .where(
        and(
          eq(authTokens.tokenHash, tokenHash),
          eq(authTokens.tokenType, 'email_verification')
        )
      )
      .limit(1);

    const record = rows[0];
    if (!record || record.usedAt || new Date(record.expiresAt) < new Date()) {
      return null;
    }

    await db
      .update(authTokens)
      .set({ usedAt: new Date() })
      .where(eq(authTokens.id, record.id));

    const updated = await db
      .update(users)
      .set({
        emailVerified: true,
        emailVerifiedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(users.id, record.userId))
      .returning();

    if (updated[0]) await syncProfileAndRole(updated[0]);
    return updated[0] || null;
  } catch (error) {
    wrapDbError('email verification', error);
  }
}

export async function resetPasswordWithToken(
  rawToken: string,
  newPasswordHash: string
) {
  try {
    const tokenHash = hashToken(rawToken.trim());
    const rows = await db
      .select()
      .from(authTokens)
      .where(
        and(
          eq(authTokens.tokenHash, tokenHash),
          eq(authTokens.tokenType, 'password_reset')
        )
      )
      .limit(1);

    const record = rows[0];
    if (!record || record.usedAt || new Date(record.expiresAt) < new Date()) {
      return null;
    }

    await db
      .update(authTokens)
      .set({ usedAt: new Date() })
      .where(eq(authTokens.id, record.id));

    const updated = await db
      .update(users)
      .set({ passwordHash: newPasswordHash, updatedAt: new Date() })
      .where(eq(users.id, record.userId))
      .returning();

    return updated[0] || null;
  } catch (error) {
    wrapDbError('password reset', error);
  }
}

export async function getAdminCredentialRecord() {
  try {
    const rows = await db.select().from(adminCredentials).limit(1);
    return rows[0] || null;
  } catch (error) {
    wrapDbError('admin credential check', error);
  }
}

export async function claimAdminCredential(
  passcodeHash: string,
  claimedByEmail: string
) {
  try {
    const existing = await db.select().from(adminCredentials).limit(1);
    if (existing.length > 0) return null;
    const inserted = await db
      .insert(adminCredentials)
      .values({
        passcodeHash,
        claimedByEmail: claimedByEmail.trim().toLowerCase(),
      })
      .returning();
    return inserted[0];
  } catch (error) {
    wrapDbError('admin setup', error);
  }
}

export async function promoteUserToAdmin(userId: number) {
  try {
    const rows = await db
      .update(users)
      .set({ role: 'admin', updatedAt: new Date() })
      .where(eq(users.id, userId))
      .returning();
    if (rows[0]) await syncProfileAndRole(rows[0]);
    return rows[0];
  } catch (error) {
    wrapDbError('admin role update', error);
  }
}

// ========================
// SITE SETTINGS
// ========================

export async function getSiteSettingsMap(): Promise<Record<string, string>> {
  try {
    const rows = await db.select().from(siteSettings);
    const map: Record<string, string> = {
      kigali_delivery_fee_rwf: '3500',
      provincial_delivery_fee_rwf: '7500',
      free_delivery_threshold_rwf: '250000',
      store_slogan: 'SHOP SMART • LIVE BETTER',
      support_email: 'support@1000hills.rw',
      support_phone: '+250 788 000 100',
    };
    for (const row of rows) {
      map[row.key] = row.value;
    }
    return map;
  } catch (error) {
    wrapDbError('site settings fetch', error);
  }
}

export async function updateSiteSettingsMap(updates: Record<string, string>) {
  try {
    for (const [key, value] of Object.entries(updates)) {
      await db
        .insert(siteSettings)
        .values({ key, value: String(value) })
        .onConflictDoUpdate({
          target: siteSettings.key,
          set: { value: String(value), updatedAt: new Date() },
        });
    }
    return await getSiteSettingsMap();
  } catch (error) {
    wrapDbError('site settings update', error);
  }
}

// ========================
// CATEGORIES & PRODUCTS
// ========================

export async function listCategories() {
  try {
    return await db
      .select()
      .from(categories)
      .orderBy(asc(categories.sortOrder), asc(categories.name));
  } catch (error) {
    wrapDbError('category listing', error);
  }
}

export async function createCategory(data: {
  name: string;
  slug: string;
  description: string;
  sortOrder: number;
}) {
  try {
    const rows = await db.insert(categories).values(data).returning();
    return rows[0];
  } catch (error) {
    wrapDbError('category creation', error);
  }
}

export async function updateCategory(
  id: number,
  data: Partial<{
    name: string;
    slug: string;
    description: string;
    sortOrder: number;
  }>
) {
  try {
    const rows = await db
      .update(categories)
      .set(data)
      .where(eq(categories.id, id))
      .returning();
    return rows[0] || null;
  } catch (error) {
    wrapDbError('category update', error);
  }
}

export async function deleteCategory(id: number) {
  try {
    const rows = await db
      .delete(categories)
      .where(eq(categories.id, id))
      .returning();
    return rows[0] || null;
  } catch (error) {
    wrapDbError('category deletion', error);
  }
}

export interface ProductFilterOptions {
  search?: string;
  categorySlug?: string;
  minPrice?: number;
  maxPrice?: number;
  inStockOnly?: boolean;
  sort?: 'newest' | 'popular' | 'price_asc' | 'price_desc';
  flag?: 'featured' | 'trending' | 'bestseller' | 'new' | 'offer';
  page?: number;
  limit?: number;
  includeInactive?: boolean;
}

export async function listProducts(opts: ProductFilterOptions = {}) {
  try {
    const page = Math.max(1, opts.page || 1);
    const limit = Math.min(48, Math.max(1, opts.limit || 12));
    const offset = (page - 1) * limit;

    const conditions = [];
    if (!opts.includeInactive) {
      conditions.push(eq(products.isActive, true));
    }
    if (opts.search && opts.search.trim()) {
      const q = `%${opts.search.trim()}%`;
      conditions.push(
        or(
          ilike(products.name, q),
          ilike(products.shortDescription, q),
          ilike(products.description, q),
          ilike(products.sku, q)
        )
      );
    }
    if (opts.categorySlug && opts.categorySlug !== 'all') {
      const cat = await db
        .select({ id: categories.id })
        .from(categories)
        .where(eq(categories.slug, opts.categorySlug))
        .limit(1);
      if (cat.length > 0) {
        conditions.push(eq(products.categoryId, cat[0].id));
      } else {
        return { items: [], total: 0, page, limit, totalPages: 1 };
      }
    }
    if (typeof opts.minPrice === 'number' && opts.minPrice > 0) {
      conditions.push(gte(products.priceRwf, opts.minPrice));
    }
    if (typeof opts.maxPrice === 'number' && opts.maxPrice > 0) {
      conditions.push(lte(products.priceRwf, opts.maxPrice));
    }
    if (opts.inStockOnly) {
      conditions.push(gte(products.stock, 1));
    }
    if (opts.flag === 'featured') conditions.push(eq(products.isFeatured, true));
    if (opts.flag === 'trending') conditions.push(eq(products.isTrending, true));
    if (opts.flag === 'bestseller') conditions.push(eq(products.isBestSeller, true));
    if (opts.flag === 'new') conditions.push(eq(products.isNewArrival, true));
    if (opts.flag === 'offer') conditions.push(eq(products.isSpecialOffer, true));

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    let orderByClause = desc(products.createdAt);
    if (opts.sort === 'popular') orderByClause = desc(products.salesCount);
    if (opts.sort === 'price_asc') orderByClause = asc(products.priceRwf);
    if (opts.sort === 'price_desc') orderByClause = desc(products.priceRwf);

    const [rows, countResult, ratingAggs] = await Promise.all([
      db
        .select({
          product: products,
          categoryName: categories.name,
          categorySlug: categories.slug,
        })
        .from(products)
        .leftJoin(categories, eq(products.categoryId, categories.id))
        .where(whereClause)
        .orderBy(orderByClause, desc(products.id))
        .limit(limit)
        .offset(offset),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(products)
        .where(whereClause),
      db
        .select({
          productId: reviews.productId,
          avgRating: sql<number>`round(avg(${reviews.rating})::numeric, 1)::float`,
          reviewCount: sql<number>`count(*)::int`,
        })
        .from(reviews)
        .where(eq(reviews.isApproved, true))
        .groupBy(reviews.productId),
    ]);

    const ratingMap = new Map(
      ratingAggs.map((r) => [
        r.productId,
        { avgRating: r.avgRating, reviewCount: r.reviewCount },
      ])
    );

    const total = countResult[0]?.count ?? 0;

    return {
      items: rows.map((r) => ({
        ...r.product,
        categoryName: r.categoryName || 'Collection',
        categorySlug: r.categorySlug || 'collection',
        ratingAverage: ratingMap.get(r.product.id)?.avgRating ?? null,
        ratingCount: ratingMap.get(r.product.id)?.reviewCount ?? 0,
      })),
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  } catch (error) {
    wrapDbError('product listing', error);
  }
}

export async function getProductBySlugOrId(slugOrId: string) {
  try {
    const isNumeric = /^\d+$/.test(slugOrId);
    const rows = await db
      .select({
        product: products,
        categoryName: categories.name,
        categorySlug: categories.slug,
      })
      .from(products)
      .leftJoin(categories, eq(products.categoryId, categories.id))
      .where(
        isNumeric
          ? eq(products.id, Number(slugOrId))
          : eq(products.slug, slugOrId)
      )
      .limit(1);

    if (rows.length === 0) return null;
    const item = rows[0];

    const [productReviews, extraImages, relatedRows] = await Promise.all([
      db
        .select()
        .from(reviews)
        .where(
          and(
            eq(reviews.productId, item.product.id),
            eq(reviews.isApproved, true)
          )
        )
        .orderBy(desc(reviews.createdAt)),
      db
        .select()
        .from(productImages)
        .where(eq(productImages.productId, item.product.id))
        .orderBy(asc(productImages.sortOrder)),
      item.product.categoryId
        ? db
            .select({
              product: products,
              categoryName: categories.name,
              categorySlug: categories.slug,
            })
            .from(products)
            .leftJoin(categories, eq(products.categoryId, categories.id))
            .where(
              and(
                eq(products.categoryId, item.product.categoryId),
                eq(products.isActive, true),
                sql`${products.id} != ${item.product.id}`
              )
            )
            .limit(3)
        : Promise.resolve([]),
    ]);

    const gallerySet = Array.from(
      new Set([
        item.product.imageUrl,
        ...(item.product.galleryUrls || []),
        ...extraImages.map((img) => img.imageUrl),
      ])
    ).filter(Boolean);

    return {
      ...item.product,
      galleryUrls: gallerySet,
      categoryName: item.categoryName || 'Collection',
      categorySlug: item.categorySlug || 'collection',
      reviews: productReviews,
      relatedProducts: relatedRows.map((r) => ({
        ...r.product,
        categoryName: r.categoryName || 'Collection',
        categorySlug: r.categorySlug || 'collection',
      })),
    };
  } catch (error) {
    wrapDbError('product detail retrieval', error);
  }
}

export async function createProduct(data: typeof products.$inferInsert) {
  try {
    const availabilityStatus = deriveAvailabilityStatus(data.stock ?? 0);
    const rows = await db
      .insert(products)
      .values({ ...data, availabilityStatus })
      .returning();
    const created = rows[0];
    const gallery =
      data.galleryUrls && data.galleryUrls.length > 0
        ? data.galleryUrls
        : [created.imageUrl];
    await db.insert(productImages).values(
      gallery.map((url, idx) => ({
        productId: created.id,
        imageUrl: url,
        altText: created.name,
        sortOrder: idx,
        isPrimary: idx === 0,
      }))
    );
    return created;
  } catch (error) {
    wrapDbError('product creation', error);
  }
}

export async function updateProduct(
  id: number,
  data: Partial<typeof products.$inferInsert>
) {
  try {
    const updatePayload: Partial<typeof products.$inferInsert> = {
      ...data,
      updatedAt: new Date(),
    };
    if (typeof data.stock === 'number') {
      updatePayload.availabilityStatus = deriveAvailabilityStatus(data.stock);
    }
    const rows = await db
      .update(products)
      .set(updatePayload)
      .where(eq(products.id, id))
      .returning();
    return rows[0] || null;
  } catch (error) {
    wrapDbError('product update', error);
  }
}

export async function deleteProduct(id: number) {
  try {
    const rows = await db
      .delete(products)
      .where(eq(products.id, id))
      .returning();
    return rows[0] || null;
  } catch (error) {
    wrapDbError('product deletion', error);
  }
}

export async function listPublicHighlightsReviews(limit = 6) {
  try {
    return await db
      .select({
        review: reviews,
        productName: products.name,
        productSlug: products.slug,
      })
      .from(reviews)
      .leftJoin(products, eq(reviews.productId, products.id))
      .where(eq(reviews.isApproved, true))
      .orderBy(desc(reviews.createdAt))
      .limit(limit);
  } catch (error) {
    wrapDbError('public reviews fetch', error);
  }
}

export async function createReview(data: {
  productId: number;
  userId?: number | null;
  authorName: string;
  rating: number;
  title: string;
  comment: string;
}) {
  try {
    const rows = await db
      .insert(reviews)
      .values({
        productId: data.productId,
        userId: data.userId ?? null,
        authorName: data.authorName.trim(),
        rating: data.rating,
        title: data.title.trim(),
        comment: data.comment.trim(),
        isApproved: true,
      })
      .returning();
    return rows[0];
  } catch (error) {
    wrapDbError('review submission', error);
  }
}

export async function listAllReviewsAdmin() {
  try {
    return await db
      .select({
        review: reviews,
        productName: products.name,
      })
      .from(reviews)
      .leftJoin(products, eq(reviews.productId, products.id))
      .orderBy(desc(reviews.createdAt));
  } catch (error) {
    wrapDbError('admin reviews listing', error);
  }
}

export async function updateReviewApproval(id: number, isApproved: boolean) {
  try {
    const rows = await db
      .update(reviews)
      .set({ isApproved })
      .where(eq(reviews.id, id))
      .returning();
    return rows[0] || null;
  } catch (error) {
    wrapDbError('review moderation', error);
  }
}

export async function deleteReview(id: number) {
  try {
    const rows = await db
      .delete(reviews)
      .where(eq(reviews.id, id))
      .returning();
    return rows[0] || null;
  } catch (error) {
    wrapDbError('review deletion', error);
  }
}

export async function validateCoupon(code: string, subtotalRwf: number) {
  try {
    const normalized = code.trim().toUpperCase();
    const rows = await db
      .select()
      .from(coupons)
      .where(eq(coupons.code, normalized))
      .limit(1);

    const coupon = rows[0];
    if (!coupon || !coupon.isActive) {
      return {
        valid: false as const,
        message: 'Coupon code is invalid or inactive.',
      };
    }
    if (coupon.expiresAt && new Date(coupon.expiresAt) < new Date()) {
      return { valid: false as const, message: 'This coupon has expired.' };
    }
    if (coupon.maxUses !== null && coupon.usedCount >= coupon.maxUses) {
      return {
        valid: false as const,
        message: 'This coupon has reached its redemption limit.',
      };
    }
    if (subtotalRwf < coupon.minOrderRwf) {
      return {
        valid: false as const,
        message: `Minimum order of ${coupon.minOrderRwf.toLocaleString()} RWF required.`,
      };
    }

    const discountRwf =
      coupon.discountType === 'percentage'
        ? Math.round((subtotalRwf * coupon.discountValue) / 100)
        : Math.min(subtotalRwf, coupon.discountValue);

    return {
      valid: true as const,
      coupon,
      discountRwf,
    };
  } catch (error) {
    wrapDbError('coupon validation', error);
  }
}

export async function listCouponsAdmin() {
  try {
    return await db.select().from(coupons).orderBy(desc(coupons.createdAt));
  } catch (error) {
    wrapDbError('coupon listing', error);
  }
}

export async function createCoupon(data: typeof coupons.$inferInsert) {
  try {
    const rows = await db
      .insert(coupons)
      .values({ ...data, code: data.code.trim().toUpperCase() })
      .returning();
    return rows[0];
  } catch (error) {
    wrapDbError('coupon creation', error);
  }
}

export async function updateCoupon(
  id: number,
  data: Partial<typeof coupons.$inferInsert>
) {
  try {
    const rows = await db
      .update(coupons)
      .set(data)
      .where(eq(coupons.id, id))
      .returning();
    return rows[0] || null;
  } catch (error) {
    wrapDbError('coupon update', error);
  }
}

export async function deleteCoupon(id: number) {
  try {
    const rows = await db
      .delete(coupons)
      .where(eq(coupons.id, id))
      .returning();
    return rows[0] || null;
  } catch (error) {
    wrapDbError('coupon deletion', error);
  }
}

// ========================
// CART & WISHLIST
// ========================

export interface CartIdentity {
  userId?: number;
  guestSessionId?: string;
}

function buildCartOwnerClause(identity: CartIdentity) {
  if (identity.userId) return eq(cartItems.userId, identity.userId);
  if (identity.guestSessionId) {
    return eq(cartItems.guestSessionId, identity.guestSessionId);
  }
  return null;
}

async function ensureCartHeader(identity: CartIdentity): Promise<number> {
  if (identity.userId) {
    const existing = await db
      .select()
      .from(carts)
      .where(eq(carts.userId, identity.userId))
      .limit(1);
    if (existing[0]) return existing[0].id;
    const inserted = await db
      .insert(carts)
      .values({ userId: identity.userId })
      .returning();
    return inserted[0].id;
  }
  const existing = await db
    .select()
    .from(carts)
    .where(eq(carts.guestSessionId, identity.guestSessionId!))
    .limit(1);
  if (existing[0]) return existing[0].id;
  const inserted = await db
    .insert(carts)
    .values({ guestSessionId: identity.guestSessionId })
    .returning();
  return inserted[0].id;
}

export async function getCartItems(identity: CartIdentity) {
  try {
    const ownerClause = buildCartOwnerClause(identity);
    if (!ownerClause) return [];

    const rows = await db
      .select({
        cartItem: cartItems,
        product: products,
      })
      .from(cartItems)
      .innerJoin(products, eq(cartItems.productId, products.id))
      .where(ownerClause)
      .orderBy(asc(cartItems.id));

    return rows.map((r) => ({
      id: r.cartItem.id,
      productId: r.product.id,
      slug: r.product.slug,
      name: r.product.name,
      sku: r.product.sku,
      priceRwf: r.product.priceRwf,
      imageUrl: r.product.imageUrl,
      stock: r.product.stock,
      quantity: r.cartItem.quantity,
    }));
  } catch (error) {
    wrapDbError('cart retrieval', error);
  }
}

export async function addToCart(
  identity: CartIdentity,
  productId: number,
  quantity: number
) {
  try {
    const ownerClause = buildCartOwnerClause(identity);
    if (!ownerClause) {
      throw new Error('Missing cart session identity.');
    }

    const productRows = await db
      .select()
      .from(products)
      .where(and(eq(products.id, productId), eq(products.isActive, true)))
      .limit(1);

    const product = productRows[0];
    if (!product) throw new Error('Product not found.');
    if (product.stock < 1) throw new Error('This product is currently out of stock.');

    const cartId = await ensureCartHeader(identity);

    const existing = await db
      .select()
      .from(cartItems)
      .where(and(ownerClause, eq(cartItems.productId, productId)))
      .limit(1);

    if (existing.length > 0) {
      const nextQty = Math.min(product.stock, existing[0].quantity + quantity);
      await db
        .update(cartItems)
        .set({ cartId, quantity: nextQty, updatedAt: new Date() })
        .where(eq(cartItems.id, existing[0].id));
    } else {
      await db.insert(cartItems).values({
        cartId,
        userId: identity.userId ?? null,
        guestSessionId: identity.userId ? null : identity.guestSessionId ?? null,
        productId,
        quantity: Math.min(product.stock, Math.max(1, quantity)),
      });
    }

    return await getCartItems(identity);
  } catch (error) {
    wrapDbError('cart addition', error);
  }
}

export async function updateCartItemQuantity(
  identity: CartIdentity,
  cartItemId: number,
  quantity: number
) {
  try {
    const ownerClause = buildCartOwnerClause(identity);
    if (!ownerClause) return [];

    const existing = await db
      .select({ cartItem: cartItems, product: products })
      .from(cartItems)
      .innerJoin(products, eq(cartItems.productId, products.id))
      .where(and(ownerClause, eq(cartItems.id, cartItemId)))
      .limit(1);

    if (existing.length === 0) return await getCartItems(identity);

    if (quantity <= 0) {
      await db.delete(cartItems).where(eq(cartItems.id, cartItemId));
    } else {
      const capped = Math.min(existing[0].product.stock, quantity);
      await db
        .update(cartItems)
        .set({ quantity: capped, updatedAt: new Date() })
        .where(eq(cartItems.id, cartItemId));
    }
    return await getCartItems(identity);
  } catch (error) {
    wrapDbError('cart update', error);
  }
}

export async function removeCartItem(identity: CartIdentity, cartItemId: number) {
  try {
    const ownerClause = buildCartOwnerClause(identity);
    if (!ownerClause) return [];
    await db
      .delete(cartItems)
      .where(and(ownerClause, eq(cartItems.id, cartItemId)));
    return await getCartItems(identity);
  } catch (error) {
    wrapDbError('cart removal', error);
  }
}

export async function mergeGuestCartToUser(
  guestSessionId: string,
  userId: number
) {
  try {
    const guestRows = await db
      .select()
      .from(cartItems)
      .where(eq(cartItems.guestSessionId, guestSessionId));

    const userCartId = await ensureCartHeader({ userId });

    for (const row of guestRows) {
      const existing = await db
        .select()
        .from(cartItems)
        .where(
          and(
            eq(cartItems.userId, userId),
            eq(cartItems.productId, row.productId)
          )
        )
        .limit(1);
      if (existing.length > 0) {
        await db
          .update(cartItems)
          .set({
            cartId: userCartId,
            quantity: existing[0].quantity + row.quantity,
            updatedAt: new Date(),
          })
          .where(eq(cartItems.id, existing[0].id));
        await db.delete(cartItems).where(eq(cartItems.id, row.id));
      } else {
        await db
          .update(cartItems)
          .set({
            cartId: userCartId,
            userId,
            guestSessionId: null,
            updatedAt: new Date(),
          })
          .where(eq(cartItems.id, row.id));
      }
    }
    return await getCartItems({ userId });
  } catch (error) {
    wrapDbError('cart merge', error);
  }
}

export async function listUserAddresses(userId: number) {
  try {
    return await db
      .select()
      .from(addresses)
      .where(eq(addresses.userId, userId))
      .orderBy(desc(addresses.isDefault), desc(addresses.createdAt));
  } catch (error) {
    wrapDbError('address listing', error);
  }
}

export async function createAddress(
  userId: number,
  data: {
    label: string;
    recipientName: string;
    phone: string;
    province?: string;
    district: string;
    sector?: string;
    cell?: string;
    village?: string;
    streetAddress: string;
    isDefault?: boolean;
  }
) {
  try {
    if (data.isDefault) {
      await db
        .update(addresses)
        .set({ isDefault: false })
        .where(eq(addresses.userId, userId));
    }
    const rows = await db
      .insert(addresses)
      .values({
        userId,
        label: data.label.trim(),
        recipientName: data.recipientName.trim(),
        phone: data.phone.trim(),
        province: (data.province || 'Kigali City').trim(),
        district: data.district.trim(),
        sector: (data.sector || '').trim(),
        cell: (data.cell || '').trim(),
        village: (data.village || '').trim(),
        streetAddress: data.streetAddress.trim(),
        isDefault: Boolean(data.isDefault),
      })
      .returning();
    return rows[0];
  } catch (error) {
    wrapDbError('address creation', error);
  }
}

export async function setDefaultAddress(userId: number, addressId: number) {
  try {
    await db
      .update(addresses)
      .set({ isDefault: false })
      .where(eq(addresses.userId, userId));
    const rows = await db
      .update(addresses)
      .set({ isDefault: true })
      .where(and(eq(addresses.id, addressId), eq(addresses.userId, userId)))
      .returning();
    return rows[0] || null;
  } catch (error) {
    wrapDbError('default address update', error);
  }
}

export async function deleteAddress(userId: number, addressId: number) {
  try {
    const rows = await db
      .delete(addresses)
      .where(and(eq(addresses.id, addressId), eq(addresses.userId, userId)))
      .returning();
    return rows[0] || null;
  } catch (error) {
    wrapDbError('address deletion', error);
  }
}

export async function listUserWishlist(userId: number) {
  try {
    const rows = await db
      .select({
        wishlist: wishlistItems,
        product: products,
        categoryName: categories.name,
      })
      .from(wishlistItems)
      .innerJoin(products, eq(wishlistItems.productId, products.id))
      .leftJoin(categories, eq(products.categoryId, categories.id))
      .where(eq(wishlistItems.userId, userId))
      .orderBy(desc(wishlistItems.createdAt));

    return rows.map((r) => ({
      ...r.product,
      categoryName: r.categoryName || 'Collection',
    }));
  } catch (error) {
    wrapDbError('wishlist retrieval', error);
  }
}

export async function toggleWishlistItem(userId: number, productId: number) {
  try {
    const existing = await db
      .select()
      .from(wishlistItems)
      .where(
        and(
          eq(wishlistItems.userId, userId),
          eq(wishlistItems.productId, productId)
        )
      )
      .limit(1);

    if (existing.length > 0) {
      await db.delete(wishlistItems).where(eq(wishlistItems.id, existing[0].id));
      return { saved: false };
    }
    await db.insert(wishlistItems).values({ userId, productId });
    return { saved: true };
  } catch (error) {
    wrapDbError('wishlist update', error);
  }
}

// ========================
// ORDERS & PAYMENTS
// ========================

const KIGALI_DISTRICTS = ['gasabo', 'kicukiro', 'nyarugenge'];

export function computeDeliveryFeeRwf(
  district: string,
  netSubtotalRwf: number,
  settings: Record<string, string>
): number {
  const threshold = Number(settings.free_delivery_threshold_rwf || 250000);
  if (netSubtotalRwf >= threshold) return 0;
  const kigaliFee = Number(settings.kigali_delivery_fee_rwf || 3500);
  const provincialFee = Number(settings.provincial_delivery_fee_rwf || 7500);
  const isKigali =
    KIGALI_DISTRICTS.includes(district.trim().toLowerCase()) ||
    district.toLowerCase().includes('kigali');
  return isKigali ? kigaliFee : provincialFee;
}

export async function createOrderFromItems(params: {
  userId: number | null;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  shippingProvince?: string;
  shippingDistrict: string;
  shippingSector: string;
  shippingCell: string;
  shippingVillage: string;
  shippingAddress: string;
  deliveryNotes: string;
  paymentMethod: 'mtn_momo' | 'airtel_money' | 'card';
  couponCode?: string;
  items: Array<{ productId: number; quantity: number }>;
  cartIdentity?: CartIdentity;
}) {
  try {
    const settings = await getSiteSettingsMap();

    return await db.transaction(async (tx) => {
      let subtotalRwf = 0;
      const lineItems: Array<{
        productId: number;
        productName: string;
        productSku: string;
        productImage: string;
        unitPriceRwf: number;
        quantity: number;
        lineTotalRwf: number;
      }> = [];

      for (const reqItem of params.items) {
        const prodRows = await tx
          .select()
          .from(products)
          .where(
            and(eq(products.id, reqItem.productId), eq(products.isActive, true))
          )
          .limit(1);
        const prod = prodRows[0];
        if (!prod) {
          throw new Error('One or more selected products are no longer available.');
        }
        if (prod.stock < reqItem.quantity) {
          throw new Error(
            `Insufficient stock for ${prod.name} (${prod.stock} left).`
          );
        }
        const lineTotal = prod.priceRwf * reqItem.quantity;
        subtotalRwf += lineTotal;
        lineItems.push({
          productId: prod.id,
          productName: prod.name,
          productSku: prod.sku,
          productImage: prod.imageUrl,
          unitPriceRwf: prod.priceRwf,
          quantity: reqItem.quantity,
          lineTotalRwf: lineTotal,
        });
      }

      if (lineItems.length === 0) {
        throw new Error('Your order must include at least one item.');
      }

      let discountRwf = 0;
      let appliedCouponCode: string | null = null;

      if (params.couponCode && params.couponCode.trim()) {
        const normalized = params.couponCode.trim().toUpperCase();
        const couponRows = await tx
          .select()
          .from(coupons)
          .where(eq(coupons.code, normalized))
          .limit(1);
        const coupon = couponRows[0];
        if (
          coupon &&
          coupon.isActive &&
          (!coupon.expiresAt || new Date(coupon.expiresAt) >= new Date()) &&
          (coupon.maxUses === null || coupon.usedCount < coupon.maxUses) &&
          subtotalRwf >= coupon.minOrderRwf
        ) {
          discountRwf =
            coupon.discountType === 'percentage'
              ? Math.round((subtotalRwf * coupon.discountValue) / 100)
              : Math.min(subtotalRwf, coupon.discountValue);
          appliedCouponCode = coupon.code;
          await tx
            .update(coupons)
            .set({ usedCount: coupon.usedCount + 1 })
            .where(eq(coupons.id, coupon.id));
        }
      }

      const deliveryFeeRwf = computeDeliveryFeeRwf(
        params.shippingDistrict,
        subtotalRwf - discountRwf,
        settings
      );
      const totalRwf = Math.max(0, subtotalRwf - discountRwf + deliveryFeeRwf);
      const suffix = Math.floor(1000 + Math.random() * 9000);
      const orderNumber = `1KH-${new Date().getFullYear()}-${Date.now().toString().slice(-4)}${suffix.toString().slice(-2)}`;

      const isKigali = KIGALI_DISTRICTS.includes(
        params.shippingDistrict.trim().toLowerCase()
      );
      const province =
        params.shippingProvince?.trim() || (isKigali ? 'Kigali City' : 'Rwanda');

      const nowIso = new Date().toISOString();
      const insertedOrders = await tx
        .insert(orders)
        .values({
          orderNumber,
          userId: params.userId,
          customerName: params.customerName.trim(),
          customerEmail: params.customerEmail.trim().toLowerCase(),
          customerPhone: params.customerPhone.trim(),
          shippingProvince: province,
          shippingDistrict: params.shippingDistrict.trim(),
          shippingSector: params.shippingSector.trim(),
          shippingCell: params.shippingCell.trim(),
          shippingVillage: params.shippingVillage.trim(),
          shippingAddress: params.shippingAddress.trim(),
          deliveryNotes: params.deliveryNotes.trim(),
          subtotalRwf,
          deliveryFeeRwf,
          discountRwf,
          totalRwf,
          couponCode: appliedCouponCode,
          paymentMethod: params.paymentMethod,
          paymentStatus: 'pending',
          deliveryStatus: 'pending_payment',
          trackingTimeline: [
            {
              status: 'pending_payment',
              label: 'Order Created — Pending Payment Verification',
              timestamp: nowIso,
            },
          ],
        })
        .returning();

      const order = insertedOrders[0];

      await tx.insert(orderItems).values(
        lineItems.map((li) => ({
          orderId: order.id,
          ...li,
        }))
      );

      if (params.cartIdentity) {
        const ownerClause = buildCartOwnerClause(params.cartIdentity);
        if (ownerClause) {
          await tx.delete(cartItems).where(ownerClause);
        }
      }

      return { order, items: lineItems };
    });
  } catch (error) {
    wrapDbError('order creation', error);
  }
}

export async function getOrderByNumber(orderNumber: string) {
  try {
    const orderRows = await db
      .select()
      .from(orders)
      .where(eq(orders.orderNumber, orderNumber.trim().toUpperCase()))
      .limit(1);
    if (orderRows.length === 0) return null;
    const order = orderRows[0];
    const [items, txRows] = await Promise.all([
      db.select().from(orderItems).where(eq(orderItems.orderId, order.id)),
      db
        .select()
        .from(payments)
        .where(eq(payments.orderId, order.id))
        .orderBy(desc(payments.createdAt)),
    ]);
    return { ...order, items, payments: txRows };
  } catch (error) {
    wrapDbError('order tracking lookup', error);
  }
}

export async function getOrderById(orderId: number) {
  try {
    const rows = await db
      .select()
      .from(orders)
      .where(eq(orders.id, orderId))
      .limit(1);
    if (rows.length === 0) return null;
    const items = await db
      .select()
      .from(orderItems)
      .where(eq(orderItems.orderId, orderId));
    return { ...rows[0], items };
  } catch (error) {
    wrapDbError('order lookup', error);
  }
}

export async function listUserOrders(userId: number) {
  try {
    const userOrders = await db
      .select()
      .from(orders)
      .where(eq(orders.userId, userId))
      .orderBy(desc(orders.createdAt));

    return await Promise.all(
      userOrders.map(async (order) => {
        const items = await db
          .select()
          .from(orderItems)
          .where(eq(orderItems.orderId, order.id));
        return { ...order, items };
      })
    );
  } catch (error) {
    wrapDbError('order history retrieval', error);
  }
}

export async function createPaymentRecord(data: {
  orderId: number;
  txRef: string;
  idempotencyKey: string;
  provider: string;
  paymentMethod: string;
  amountRwf: number;
  status: string;
  mode: 'sandbox' | 'live' | 'unconfigured';
  payerPhone?: string;
  rawSummary?: Record<string, unknown>;
}) {
  try {
    const existingByIdem = await db
      .select()
      .from(payments)
      .where(eq(payments.idempotencyKey, data.idempotencyKey))
      .limit(1);
    if (existingByIdem[0]) return existingByIdem[0];

    const rows = await db
      .insert(payments)
      .values({
        orderId: data.orderId,
        txRef: data.txRef,
        idempotencyKey: data.idempotencyKey,
        provider: data.provider,
        paymentMethod: data.paymentMethod,
        amountRwf: data.amountRwf,
        currency: 'RWF',
        status: data.status,
        mode: data.mode,
        payerPhone: data.payerPhone || null,
        rawSummary: data.rawSummary || {},
      })
      .returning();
    return rows[0];
  } catch (error) {
    wrapDbError('payment initialization', error);
  }
}

export async function getPaymentByTxRef(txRef: string) {
  try {
    const rows = await db
      .select()
      .from(payments)
      .where(eq(payments.txRef, txRef))
      .limit(1);
    return rows[0] || null;
  } catch (error) {
    wrapDbError('transaction lookup', error);
  }
}

export async function finalizePaymentVerification(params: {
  txRef: string;
  status: 'successful' | 'failed';
  providerTransactionId?: string;
  rawSummary?: Record<string, unknown>;
}) {
  try {
    return await db.transaction(async (tx) => {
      const txRows = await tx
        .select()
        .from(payments)
        .where(eq(payments.txRef, params.txRef))
        .limit(1);
      const paymentRecord = txRows[0];
      if (!paymentRecord) {
        throw new Error('Payment transaction reference not found.');
      }

      const orderRows = await tx
        .select()
        .from(orders)
        .where(eq(orders.id, paymentRecord.orderId))
        .limit(1);
      const order = orderRows[0];
      if (!order) {
        throw new Error('Associated order not found.');
      }

      // Idempotency: prevent duplicate verification or stock decrement
      if (
        paymentRecord.status === 'successful' &&
        order.paymentStatus === 'successful'
      ) {
        return { order, transaction: paymentRecord, alreadyVerified: true };
      }

      const updatedTxRows = await tx
        .update(payments)
        .set({
          status: params.status,
          providerTransactionId:
            params.providerTransactionId || paymentRecord.providerTransactionId,
          rawSummary: params.rawSummary || paymentRecord.rawSummary,
          verifiedAt: new Date(),
        })
        .where(eq(payments.id, paymentRecord.id))
        .returning();

      const timeline = Array.isArray(order.trackingTimeline)
        ? [...order.trackingTimeline]
        : [];
      const nowIso = new Date().toISOString();

      if (params.status === 'successful') {
        timeline.push({
          status: 'paid',
          label: 'Payment Verified — Paid',
          timestamp: nowIso,
          note: `Reference ${params.txRef}`,
        });

        const items = await tx
          .select()
          .from(orderItems)
          .where(eq(orderItems.orderId, order.id));

        for (const item of items) {
          if (item.productId) {
            const pRows = await tx
              .select()
              .from(products)
              .where(eq(products.id, item.productId))
              .limit(1);
            const currentStock = pRows[0]?.stock ?? 0;
            const nextStock = Math.max(0, currentStock - item.quantity);
            await tx
              .update(products)
              .set({
                stock: nextStock,
                availabilityStatus: deriveAvailabilityStatus(nextStock),
                salesCount: sql`${products.salesCount} + ${item.quantity}`,
                updatedAt: new Date(),
              })
              .where(eq(products.id, item.productId));
          }
        }

        const updatedOrders = await tx
          .update(orders)
          .set({
            paymentStatus: 'successful',
            deliveryStatus: 'paid',
            trackingTimeline: timeline,
            updatedAt: new Date(),
          })
          .where(eq(orders.id, order.id))
          .returning();

        return {
          order: updatedOrders[0],
          transaction: updatedTxRows[0],
          alreadyVerified: false,
        };
      } else {
        timeline.push({
          status: 'failed',
          label: 'Payment Verification Failed',
          timestamp: nowIso,
          note: `Reference ${params.txRef}`,
        });

        const updatedOrders = await tx
          .update(orders)
          .set({
            paymentStatus: 'failed',
            trackingTimeline: timeline,
            updatedAt: new Date(),
          })
          .where(eq(orders.id, order.id))
          .returning();

        return {
          order: updatedOrders[0],
          transaction: updatedTxRows[0],
          alreadyVerified: false,
        };
      }
    });
  } catch (error) {
    wrapDbError('payment verification', error);
  }
}

export async function listAllOrdersAdmin() {
  try {
    const allOrders = await db
      .select()
      .from(orders)
      .orderBy(desc(orders.createdAt));

    return await Promise.all(
      allOrders.map(async (order) => {
        const items = await db
          .select()
          .from(orderItems)
          .where(eq(orderItems.orderId, order.id));
        return { ...order, items };
      })
    );
  } catch (error) {
    wrapDbError('admin order listing', error);
  }
}

export const ORDER_STATUS_LABELS: Record<string, string> = {
  pending_payment: 'Pending Payment',
  paid: 'Paid — Payment Confirmed',
  processing: 'Processing Order',
  ready_for_delivery: 'Ready for Delivery',
  shipped: 'Shipped with Courier',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
  refunded: 'Refunded',
};

export async function updateOrderDeliveryStatus(
  orderId: number,
  deliveryStatus: string,
  note?: string
) {
  try {
    const existingRows = await db
      .select()
      .from(orders)
      .where(eq(orders.id, orderId))
      .limit(1);
    const existing = existingRows[0];
    if (!existing) return null;

    const timeline = Array.isArray(existing.trackingTimeline)
      ? [...existing.trackingTimeline]
      : [];
    timeline.push({
      status: deliveryStatus,
      label: ORDER_STATUS_LABELS[deliveryStatus] || deliveryStatus,
      timestamp: new Date().toISOString(),
      note: note?.trim() || undefined,
    });

    const rows = await db
      .update(orders)
      .set({
        deliveryStatus,
        ...(deliveryStatus === 'refunded' ? { paymentStatus: 'refunded' } : {}),
        trackingTimeline: timeline,
        updatedAt: new Date(),
      })
      .where(eq(orders.id, orderId))
      .returning();
    return rows[0];
  } catch (error) {
    wrapDbError('delivery status update', error);
  }
}

export async function listAllCustomersAdmin() {
  try {
    const rows = await db
      .select({
        id: users.id,
        email: users.email,
        fullName: users.fullName,
        phone: users.phone,
        role: users.role,
        emailVerified: users.emailVerified,
        createdAt: users.createdAt,
      })
      .from(users)
      .orderBy(desc(users.createdAt));

    return await Promise.all(
      rows.map(async (u) => {
        const orderStats = await db
          .select({
            orderCount: sql<number>`count(*)::int`,
            totalSpent: sql<number>`coalesce(sum(case when ${orders.paymentStatus} = 'successful' then ${orders.totalRwf} else 0 end), 0)::int`,
          })
          .from(orders)
          .where(eq(orders.userId, u.id));
        return {
          ...u,
          orderCount: orderStats[0]?.orderCount ?? 0,
          totalSpentRwf: orderStats[0]?.totalSpent ?? 0,
        };
      })
    );
  } catch (error) {
    wrapDbError('customer listing', error);
  }
}

export async function listPaymentsAdmin() {
  try {
    return await db
      .select({
        transaction: payments,
        orderNumber: orders.orderNumber,
        customerName: orders.customerName,
        customerEmail: orders.customerEmail,
      })
      .from(payments)
      .leftJoin(orders, eq(payments.orderId, orders.id))
      .orderBy(desc(payments.createdAt));
  } catch (error) {
    wrapDbError('payment transactions listing', error);
  }
}

export async function listNotificationsAdmin() {
  try {
    return await db
      .select()
      .from(notifications)
      .orderBy(desc(notifications.createdAt))
      .limit(50);
  } catch (error) {
    wrapDbError('notifications listing', error);
  }
}

export async function getAdminDashboardStats() {
  try {
    const [
      orderAgg,
      customerAgg,
      productAgg,
      recentOrders,
      dailyRevenue,
      weeklyRevenue,
      monthlyRevenue,
      methodBreakdown,
    ] = await Promise.all([
      db
        .select({
          totalOrders: sql<number>`count(*)::int`,
          paidOrders: sql<number>`count(*) filter (where ${orders.paymentStatus} = 'successful')::int`,
          completedOrders: sql<number>`count(*) filter (where ${orders.deliveryStatus} = 'delivered')::int`,
          totalRevenueRwf: sql<number>`coalesce(sum(case when ${orders.paymentStatus} = 'successful' then ${orders.totalRwf} else 0 end), 0)::int`,
          pendingOrders: sql<number>`count(*) filter (where ${orders.deliveryStatus} in ('pending_payment', 'pending', 'paid', 'processing', 'ready_for_delivery', 'shipped'))::int`,
        })
        .from(orders),
      db
        .select({
          totalCustomers: sql<number>`count(*)::int`,
        })
        .from(users),
      db
        .select({
          totalProducts: sql<number>`count(*)::int`,
          lowStockCount: sql<number>`count(*) filter (where ${products.stock} <= 5)::int`,
        })
        .from(products),
      db.select().from(orders).orderBy(desc(orders.createdAt)).limit(6),
      db
        .select({
          label: sql<string>`to_char(date_trunc('day', ${orders.createdAt}), 'Mon DD')`,
          revenue: sql<number>`coalesce(sum(case when ${orders.paymentStatus} = 'successful' then ${orders.totalRwf} else 0 end), 0)::int`,
          ordersCount: sql<number>`count(*)::int`,
        })
        .from(orders)
        .groupBy(sql`date_trunc('day', ${orders.createdAt})`)
        .orderBy(asc(sql`date_trunc('day', ${orders.createdAt})`))
        .limit(14),
      db
        .select({
          label: sql<string>`'Wk ' || to_char(date_trunc('week', ${orders.createdAt}), 'IW')`,
          revenue: sql<number>`coalesce(sum(case when ${orders.paymentStatus} = 'successful' then ${orders.totalRwf} else 0 end), 0)::int`,
          ordersCount: sql<number>`count(*)::int`,
        })
        .from(orders)
        .groupBy(sql`date_trunc('week', ${orders.createdAt})`)
        .orderBy(asc(sql`date_trunc('week', ${orders.createdAt})`))
        .limit(12),
      db
        .select({
          label: sql<string>`to_char(date_trunc('month', ${orders.createdAt}), 'Mon YYYY')`,
          revenue: sql<number>`coalesce(sum(case when ${orders.paymentStatus} = 'successful' then ${orders.totalRwf} else 0 end), 0)::int`,
          ordersCount: sql<number>`count(*)::int`,
        })
        .from(orders)
        .groupBy(sql`date_trunc('month', ${orders.createdAt})`)
        .orderBy(asc(sql`date_trunc('month', ${orders.createdAt})`))
        .limit(12),
      db
        .select({
          method: orders.paymentMethod,
          count: sql<number>`count(*)::int`,
          revenue: sql<number>`coalesce(sum(case when ${orders.paymentStatus} = 'successful' then ${orders.totalRwf} else 0 end), 0)::int`,
        })
        .from(orders)
        .groupBy(orders.paymentMethod),
    ]);

    return {
      totalRevenueRwf: orderAgg[0]?.totalRevenueRwf ?? 0,
      totalOrders: orderAgg[0]?.totalOrders ?? 0,
      paidOrders: orderAgg[0]?.paidOrders ?? 0,
      completedOrders: orderAgg[0]?.completedOrders ?? 0,
      pendingOrders: orderAgg[0]?.pendingOrders ?? 0,
      totalCustomers: customerAgg[0]?.totalCustomers ?? 0,
      totalProducts: productAgg[0]?.totalProducts ?? 0,
      lowStockCount: productAgg[0]?.lowStockCount ?? 0,
      recentOrders,
      dailyRevenue,
      weeklyRevenue,
      monthlyRevenue,
      methodBreakdown,
    };
  } catch (error) {
    wrapDbError('admin analytics', error);
  }
}

export async function subscribeNewsletter(email: string) {
  try {
    const normalized = email.trim().toLowerCase();
    const rows = await db
      .insert(newsletterSubscribers)
      .values({ email: normalized })
      .onConflictDoNothing()
      .returning();
    return rows[0] || { email: normalized };
  } catch (error) {
    wrapDbError('newsletter subscription', error);
  }
}
