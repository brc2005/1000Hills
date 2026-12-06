import React, { useState } from 'react';
import { GitCompare, Heart, Plus, Star } from 'lucide-react';
import { formatMoney } from '../lib/api';
import { t } from '../lib/i18n';
import { useStore } from '../context/StoreContext';
import { Product } from '../types';

export const ProductImage: React.FC<{
  src: string;
  alt: string;
  className?: string;
}> = ({ src, alt, className = '' }) => {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-[#F5F5F5] text-[#080808] p-6 text-center ${className}`}
      >
        <div className="w-10 h-10 border border-[#080808]/20 flex items-center justify-center mb-3">
          <span className="font-display text-lg font-semibold">1K</span>
        </div>
        <span className="text-xs tracking-[0.18em] uppercase text-[#252525]">
          {alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};

export const ProductCard: React.FC<{ product: Product }> = ({ product }) => {
  const {
    navigate,
    addToBag,
    toggleWishlist,
    wishlistIds,
    toggleCompare,
    compareProducts,
    currency,
    locale,
  } = useStore();

  const isSaved = wishlistIds.includes(product.id);
  const isCompared = compareProducts.some((p) => p.id === product.id);
  const outOfStock = product.stock <= 0;
  const lowStock = product.stock > 0 && product.stock <= 5;

  const discountPct =
    product.compareAtPriceRwf && product.compareAtPriceRwf > product.priceRwf
      ? Math.round(
          ((product.compareAtPriceRwf - product.priceRwf) /
            product.compareAtPriceRwf) *
            100
        )
      : null;

  const availabilityLabel = outOfStock
    ? t(locale, 'outOfStock')
    : lowStock
      ? `${t(locale, 'lowStock')} (${product.stock})`
      : t(locale, 'inStock');

  return (
    <article className="group flex flex-col">
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl bg-[#F5F5F5] border border-[#BFC3C7]/60 transition-transform duration-200 ease-out group-hover:-translate-y-0.5">
        <button
          type="button"
          onClick={() => navigate({ name: 'product', slug: product.slug })}
          className="block w-full h-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#080808]"
          aria-label={`View ${product.name}`}
        >
          <ProductImage
            src={product.imageUrl}
            alt={product.name}
            className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
          />
        </button>

        <div className="absolute top-3 right-3 flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => toggleCompare(product)}
            aria-label={isCompared ? 'Remove from compare' : 'Add to compare'}
            title={isCompared ? t(locale, 'comparing') : t(locale, 'compare')}
            className={`w-9 h-9 rounded-full border flex items-center justify-center transition-colors ${
              isCompared
                ? 'bg-[#080808] text-white border-[#080808]'
                : 'bg-white/90 backdrop-blur-sm border-[#BFC3C7]/70 text-[#080808] hover:bg-[#080808] hover:text-white'
            }`}
          >
            <GitCompare className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => toggleWishlist(product.id)}
            aria-label={isSaved ? 'Remove from wishlist' : 'Save to wishlist'}
            className={`w-9 h-9 rounded-full border flex items-center justify-center transition-colors ${
              isSaved
                ? 'bg-[#080808] text-white border-[#080808]'
                : 'bg-white/90 backdrop-blur-sm border-[#BFC3C7]/70 text-[#080808] hover:bg-[#080808] hover:text-white'
            }`}
          >
            <Heart className={`w-3.5 h-3.5 ${isSaved ? 'fill-current' : ''}`} />
          </button>
        </div>

        {!outOfStock && (
          <button
            type="button"
            onClick={() => addToBag(product.id, 1, true)}
            className="absolute bottom-3 right-3 px-3.5 py-2 rounded-lg bg-[#080808] text-white text-xs font-medium flex items-center gap-1.5 opacity-100 md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100 transition-opacity duration-200 hover:bg-[#252525] whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{t(locale, 'quickAdd')}</span>
          </button>
        )}
      </div>

      <div className="pt-4 flex flex-col gap-1">
        <div className="flex items-center justify-between gap-2 text-xs text-[#252525]/75">
          <div className="flex items-center gap-1.5 truncate">
            <span className="truncate">{product.categoryName || 'Collection'}</span>
            <span aria-hidden="true">·</span>
            <span className={outOfStock ? 'text-red-700 font-medium' : ''}>
              {availabilityLabel}
            </span>
          </div>
          {product.ratingAverage ? (
            <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#080808] shrink-0 tabular-nums">
              <Star className="w-3 h-3 fill-current" />
              {product.ratingAverage}
            </span>
          ) : null}
        </div>

        <button
          type="button"
          onClick={() => navigate({ name: 'product', slug: product.slug })}
          className="text-left text-base font-semibold text-[#080808] hover:underline underline-offset-4 leading-snug"
        >
          {product.name}
        </button>

        <div className="flex items-baseline gap-2.5 pt-0.5 tabular-nums">
          <span className="text-[15px] font-semibold text-[#080808]">
            {formatMoney(product.priceRwf, currency)}
          </span>
          {product.compareAtPriceRwf && product.compareAtPriceRwf > product.priceRwf && (
            <>
              <span className="text-xs text-neutral-400 line-through">
                {formatMoney(product.compareAtPriceRwf, currency)}
              </span>
              {discountPct && (
                <span className="text-[11px] font-mono font-medium text-[#252525]">
                  -{discountPct}%
                </span>
              )}
            </>
          )}
        </div>
      </div>
    </article>
  );
};
