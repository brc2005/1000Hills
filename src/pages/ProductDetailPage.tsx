import React, { useEffect, useState } from 'react';
import { ArrowLeft, GitCompare, Heart, Minus, Plus, Star } from 'lucide-react';
import { apiRequest, formatMoney } from '../lib/api';
import { useStore } from '../context/StoreContext';
import { Product } from '../types';
import { ProductCard, ProductImage } from '../components/ProductCard';

export const ProductDetailPage: React.FC<{ slug: string }> = ({ slug }) => {
  const {
    navigate,
    addToBag,
    toggleWishlist,
    wishlistIds,
    toggleCompare,
    compareProducts,
    currency,
    user,
    notify,
  } = useStore();

  const [product, setProduct] = useState<Product | null>(null);
  const [selectedImage, setSelectedImage] = useState<string>('');
  const [quantity, setQuantity] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Review form state
  const [authorName, setAuthorName] = useState(user?.fullName || '');
  const [rating, setRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  const loadProduct = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest<{ product: Product }>(
        `/api/products/${encodeURIComponent(slug)}`
      );
      setProduct(res.product);
      setSelectedImage(res.product.imageUrl);
      setQuantity(1);
    } catch (err: any) {
      setError(err.message || 'Product not found.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProduct();
  }, [slug]);

  useEffect(() => {
    if (user?.fullName && !authorName) {
      setAuthorName(user.fullName);
    }
  }, [user]);

  const handleBuyNow = async () => {
    if (!product) return;
    await addToBag(product.id, quantity, false);
    navigate({ name: 'checkout' });
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!product) return;
    setSubmittingReview(true);
    try {
      await apiRequest(`/api/products/${product.id}/reviews`, {
        method: 'POST',
        body: JSON.stringify({
          authorName,
          rating,
          title: reviewTitle,
          comment: reviewComment,
        }),
      });
      setReviewTitle('');
      setReviewComment('');
      notify('success', 'Thank you. Your review has been published.');
      await loadProduct();
    } catch (err: any) {
      notify('error', err.message || 'Unable to submit review.');
    } finally {
      setSubmittingReview(false);
    }
  };

  if (loading) {
    return (
      <main className="max-w-[1320px] mx-auto px-5 sm:px-8 py-14">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 animate-pulse">
          <div className="lg:col-span-7 aspect-[4/3] bg-[#F5F5F5] rounded-2xl" />
          <div className="lg:col-span-5 space-y-4">
            <div className="h-4 w-32 bg-[#F5F5F5] rounded" />
            <div className="h-10 w-3/4 bg-[#F5F5F5] rounded" />
            <div className="h-6 w-36 bg-[#F5F5F5] rounded" />
            <div className="h-28 w-full bg-[#F5F5F5] rounded" />
          </div>
        </div>
      </main>
    );
  }

  if (error || !product) {
    return (
      <main className="max-w-[1320px] mx-auto px-5 sm:px-8 py-24 text-center">
        <h1 className="font-display text-4xl font-semibold text-[#080808] mb-3">
          Product Not Found
        </h1>
        <p className="text-sm text-neutral-600 mb-8">{error}</p>
        <button
          type="button"
          onClick={() => navigate({ name: 'shop' })}
          className="px-6 py-3 rounded-lg bg-[#080808] text-white text-sm font-medium"
        >
          Return to Shop
        </button>
      </main>
    );
  }

  const gallery =
    product.galleryUrls && product.galleryUrls.length > 0
      ? Array.from(new Set([product.imageUrl, ...product.galleryUrls]))
      : [product.imageUrl];
  const isSaved = wishlistIds.includes(product.id);
  const isCompared = compareProducts.some((p) => p.id === product.id);
  const outOfStock = product.stock <= 0;
  const reviews = product.reviews || [];
  const avgRating =
    reviews.length > 0
      ? (reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(1)
      : null;

  return (
    <main className="max-w-[1320px] mx-auto px-5 sm:px-8 py-10">
      <button
        type="button"
        onClick={() => navigate({ name: 'shop' })}
        className="inline-flex items-center gap-2 text-xs font-medium text-neutral-600 hover:text-[#080808] mb-8"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        <span>Back to Catalog</span>
      </button>

      {/* Main Contiguous Product Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
        {/* Left: Gallery */}
        <div className="lg:col-span-7 space-y-4">
          <div className="aspect-[4/3] w-full rounded-2xl overflow-hidden bg-[#F5F5F5] border border-neutral-200">
            <ProductImage
              src={selectedImage || product.imageUrl}
              alt={product.name}
              className="w-full h-full object-cover"
            />
          </div>

          {gallery.length > 1 && (
            <div className="grid grid-cols-4 gap-3">
              {gallery.map((imgUrl) => (
                <button
                  key={imgUrl}
                  type="button"
                  onClick={() => setSelectedImage(imgUrl)}
                  className={`aspect-[4/3] rounded-xl overflow-hidden bg-[#F5F5F5] border transition-colors ${
                    selectedImage === imgUrl
                      ? 'border-[#080808]'
                      : 'border-neutral-200 opacity-70 hover:opacity-100'
                  }`}
                >
                  <ProductImage
                    src={imgUrl}
                    alt={`${product.name} view`}
                    className="w-full h-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right: Contiguous Purchase Module */}
        <div className="lg:col-span-5 lg:sticky lg:top-24 space-y-6">
          <div className="space-y-2 border-b border-neutral-200 pb-6">
            <div className="flex items-center gap-2 text-xs text-neutral-500">
              <span>{product.categoryName || 'Collection'}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{product.sku}</span>
              {avgRating && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    {avgRating} ★ ({reviews.length})
                  </span>
                </>
              )}
            </div>

            <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#080808] leading-tight">
              {product.name}
            </h1>

            <div className="flex items-baseline gap-3 pt-2 tabular-nums">
              <span className="text-2xl font-semibold text-[#080808]">
                {formatMoney(product.priceRwf, currency)}
              </span>
              {product.compareAtPriceRwf &&
                product.compareAtPriceRwf > product.priceRwf && (
                  <span className="text-sm text-neutral-400 line-through">
                    {formatMoney(product.compareAtPriceRwf, currency)}
                  </span>
                )}
            </div>

            <p className="text-xs font-medium text-[#252525] pt-1 tabular-nums">
              {outOfStock
                ? 'Availability: Out of Stock'
                : product.stock <= 5
                  ? `Availability: Low Stock (${product.stock} left)`
                  : `Availability: In Stock (${product.stock} units ready)`}
            </p>
          </div>

          <p className="text-sm text-neutral-700 leading-relaxed">
            {product.description}
          </p>

          {/* Quantity & Actions */}
          <div className="space-y-3 pt-2">
            <div className="flex items-center gap-3">
              <div className="inline-flex items-center border border-neutral-300 rounded-lg h-12">
                <button
                  type="button"
                  disabled={quantity <= 1 || outOfStock}
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  aria-label="Decrease quantity"
                  className="w-11 h-full flex items-center justify-center hover:bg-[#F5F5F5] disabled:opacity-40"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="w-10 text-center text-sm font-medium tabular-nums">
                  {quantity}
                </span>
                <button
                  type="button"
                  disabled={quantity >= product.stock || outOfStock}
                  onClick={() => setQuantity((q) => Math.min(product.stock, q + 1))}
                  aria-label="Increase quantity"
                  className="w-11 h-full flex items-center justify-center hover:bg-[#F5F5F5] disabled:opacity-40"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>

              <button
                type="button"
                disabled={outOfStock}
                onClick={() => addToBag(product.id, quantity, true)}
                className="flex-1 h-12 rounded-lg bg-[#080808] text-white text-sm font-medium hover:bg-[#252525] transition-colors disabled:bg-neutral-300 disabled:cursor-not-allowed"
              >
                {outOfStock ? 'Sold Out' : 'Add to Bag'}
              </button>

              <button
                type="button"
                onClick={() => toggleWishlist(product.id)}
                aria-label={isSaved ? 'Remove from wishlist' : 'Save to wishlist'}
                className={`w-12 h-12 rounded-lg border flex items-center justify-center transition-colors ${
                  isSaved
                    ? 'bg-[#080808] text-white border-[#080808]'
                    : 'border-neutral-300 hover:border-[#080808]'
                }`}
              >
                <Heart className={`w-4 h-4 ${isSaved ? 'fill-current' : ''}`} />
              </button>

              <button
                type="button"
                onClick={() => toggleCompare(product)}
                aria-label={isCompared ? 'Remove from compare' : 'Compare product'}
                className={`w-12 h-12 rounded-lg border flex items-center justify-center transition-colors ${
                  isCompared
                    ? 'bg-[#080808] text-white border-[#080808]'
                    : 'border-neutral-300 hover:border-[#080808]'
                }`}
              >
                <GitCompare className="w-4 h-4" />
              </button>
            </div>

            {!outOfStock && (
              <button
                type="button"
                onClick={handleBuyNow}
                className="w-full h-12 rounded-lg border border-[#080808] bg-white text-[#080808] text-sm font-medium hover:bg-[#F5F5F5] transition-colors"
              >
                Buy Now — Proceed to Checkout
              </button>
            )}
          </div>

          {/* Specifications */}
          {product.specifications && product.specifications.length > 0 && (
            <div className="pt-6 border-t border-neutral-200">
              <h2 className="text-xs font-semibold tracking-[0.15em] uppercase text-neutral-500 mb-4">
                Specifications
              </h2>
              <dl className="divide-y divide-neutral-200 border-y border-neutral-200 text-sm">
                {product.specifications.map((spec) => (
                  <div
                    key={spec.label}
                    className="py-3 flex items-center justify-between gap-4"
                  >
                    <dt className="text-neutral-500">{spec.label}</dt>
                    <dd className="font-medium text-[#111111] text-right">
                      {spec.value}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
        </div>
      </div>

      {/* Customer Reviews & Ratings */}
      <section className="mt-20 pt-14 border-t border-neutral-200 grid grid-cols-1 lg:grid-cols-12 gap-12">
        <div className="lg:col-span-5 space-y-6">
          <div>
            <p className="text-xs font-medium tracking-[0.2em] uppercase text-neutral-500 mb-2">
              Client Reviews
            </p>
            <h2 className="font-display text-3xl font-semibold text-[#111111]">
              Ratings & Feedback
            </h2>
            <p className="text-sm text-neutral-600 mt-1 tabular-nums">
              {reviews.length === 0
                ? 'Be the first to review this creation.'
                : `${avgRating} out of 5 based on ${reviews.length} verified reviews.`}
            </p>
          </div>

          <form
            onSubmit={handleReviewSubmit}
            className="bg-[#F5F5F5] rounded-2xl p-6 border border-neutral-200 space-y-4"
          >
            <h3 className="text-sm font-semibold text-[#111111]">
              Write a Review
            </h3>

            <div>
              <label className="block text-xs font-medium text-neutral-600 mb-1.5">
                Rating
              </label>
              <div className="flex items-center gap-1.5">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRating(star)}
                    className="p-1 text-[#111111]"
                    aria-label={`Rate ${star} stars`}
                  >
                    <Star
                      className={`w-5 h-5 ${
                        star <= rating ? 'fill-current' : 'text-neutral-300'
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-600 mb-1">
                Your Name
              </label>
              <input
                type="text"
                required
                value={authorName}
                onChange={(e) => setAuthorName(e.target.value)}
                placeholder="Full name"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-neutral-200 rounded-lg focus:outline-none focus:border-[#111111]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-600 mb-1">
                Headline
              </label>
              <input
                type="text"
                value={reviewTitle}
                onChange={(e) => setReviewTitle(e.target.value)}
                placeholder="Summary of your experience"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-neutral-200 rounded-lg focus:outline-none focus:border-[#111111]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-600 mb-1">
                Review
              </label>
              <textarea
                required
                rows={3}
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                placeholder="Share details on material quality, fit, or craftsmanship..."
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-neutral-200 rounded-lg focus:outline-none focus:border-[#111111]"
              />
            </div>

            <button
              type="submit"
              disabled={submittingReview}
              className="w-full py-3 rounded-lg bg-[#111111] text-white text-xs font-medium hover:bg-neutral-800 transition-colors"
            >
              {submittingReview ? 'Publishing...' : 'Publish Review'}
            </button>
          </form>
        </div>

        <div className="lg:col-span-7 space-y-4">
          {reviews.length === 0 ? (
            <div className="p-10 rounded-2xl border border-neutral-200 text-center text-sm text-neutral-500">
              No reviews have been submitted for this piece yet.
            </div>
          ) : (
            reviews.map((rev) => (
              <article
                key={rev.id}
                className="p-6 rounded-xl border border-neutral-200 bg-white space-y-2.5"
              >
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-1 text-[#111111]">
                    {Array.from({ length: rev.rating }).map((_, idx) => (
                      <Star key={idx} className="w-3.5 h-3.5 fill-current" />
                    ))}
                  </div>
                  <span className="text-xs text-neutral-400 font-mono tabular-nums">
                    {new Date(rev.createdAt).toLocaleDateString()}
                  </span>
                </div>
                {rev.title && (
                  <h4 className="text-sm font-semibold text-[#111111]">
                    {rev.title}
                  </h4>
                )}
                <p className="text-sm text-neutral-600 leading-relaxed">
                  {rev.comment}
                </p>
                <p className="text-xs font-medium text-neutral-500 pt-1">
                  {rev.authorName}
                </p>
              </article>
            ))
          )}
        </div>
      </section>

      {/* Related Products */}
      {product.relatedProducts && product.relatedProducts.length > 0 && (
        <section className="mt-20 pt-14 border-t border-neutral-200">
          <h2 className="font-display text-3xl font-semibold text-[#111111] mb-8">
            Complementary Creations
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8">
            {product.relatedProducts.map((rel) => (
              <ProductCard key={rel.id} product={rel} />
            ))}
          </div>
        </section>
      )}
    </main>
  );
};
