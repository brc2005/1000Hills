import React, { useEffect, useState } from 'react';
import { ArrowRight, Star } from 'lucide-react';
import { motion } from 'motion/react';
import { apiRequest, formatMoney } from '../lib/api';
import { t } from '../lib/i18n';
import { useStore } from '../context/StoreContext';
import { Product, PublicHighlightReview } from '../types';
import { ProductCard } from '../components/ProductCard';

type ShowcaseTab = 'featured' | 'trending' | 'bestseller' | 'new' | 'offer';

export const HomePage: React.FC = () => {
  const { navigate, categories, locale, siteSettings, currency } = useStore();
  const [activeTab, setActiveTab] = useState<ShowcaseTab>('featured');
  const [products, setProducts] = useState<Product[]>([]);
  const [reviews, setReviews] = useState<PublicHighlightReview[]>([]);
  const [loading, setLoading] = useState(true);

  const tabLabels: Record<ShowcaseTab, string> = {
    featured: t(locale, 'featured'),
    trending: t(locale, 'trending'),
    bestseller: t(locale, 'bestsellers'),
    new: t(locale, 'newArrivals'),
    offer: t(locale, 'discounted'),
  };

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiRequest<{ items: Product[] }>(`/api/products?flag=${activeTab}&limit=6`)
      .then((res) => {
        if (active) setProducts(res.items);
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
  }, [activeTab]);

  useEffect(() => {
    let active = true;
    apiRequest<{ highlights: PublicHighlightReview[] }>('/api/reviews/highlights')
      .then((res) => {
        if (active) setReviews(res.highlights || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const freeThreshold = Number(siteSettings.free_delivery_threshold_rwf || 250000);

  return (
    <main>
      {/* Hero Banner with Slogan */}
      <section className="max-w-[1320px] mx-auto px-5 sm:px-8 pt-6 pb-16 md:pt-10 md:pb-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-5 flex flex-col justify-between bg-[#F5F5F5] rounded-2xl p-8 sm:p-10 lg:p-12 border border-[#BFC3C7]/60"
          >
            <div className="space-y-6">
              <p className="text-xs font-mono font-medium tracking-[0.22em] uppercase text-[#252525]">
                {siteSettings.store_slogan || t(locale, 'slogan')}
              </p>
              <h1
                className="font-display text-4xl sm:text-5xl lg:text-[3.35rem] font-semibold text-[#080808] leading-[1.06] tracking-tight"
                style={{ textWrap: 'balance' }}
              >
                Rwanda’s monochrome multi-category online store.
              </h1>
              <p className="text-[15px] text-[#252525]/85 leading-relaxed max-w-md">
                From flagship electronics, fashion, footwear, and beauty to
                home furnishings and kitchen appliances—curated with verified RWF
                pricing and instant Mobile Money or card checkout.
              </p>
            </div>

            <div className="pt-10 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => navigate({ name: 'shop' })}
                className="px-7 py-3.5 rounded-lg bg-[#080808] text-white text-sm font-medium hover:bg-[#252525] transition-colors inline-flex items-center gap-2 whitespace-nowrap"
              >
                <span>{t(locale, 'shopNow')}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => navigate({ name: 'shop', flag: 'offer' })}
                className="px-6 py-3.5 rounded-lg border border-[#BFC3C7] bg-white text-[#080808] text-sm font-medium hover:border-[#080808] transition-colors whitespace-nowrap"
              >
                {t(locale, 'exploreOffers')}
              </button>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.99 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-7 rounded-2xl overflow-hidden bg-[#F5F5F5] border border-[#BFC3C7]/60 min-h-[320px] lg:min-h-[520px]"
          >
            <img
              src="/src/assets/images/hero_kigali_atelier_1796491956388.jpg"
              alt="1000HILLS Rwanda Marketplace Showcase"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover lg:h-full"
            />
          </motion.div>
        </div>
      </section>

      {/* Product Showcase Tabs (Featured / Trending / Best Sellers / New Arrivals / Discounted) */}
      <section className="max-w-[1320px] mx-auto px-5 sm:px-8 py-16 border-t border-neutral-200">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
          <div>
            <p className="text-xs font-mono tracking-[0.2em] uppercase text-neutral-500 mb-2">
              1000HILLS Edit
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#080808]">
              {tabLabels[activeTab]}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F5F5F5] rounded-lg border border-neutral-200">
            {(Object.keys(tabLabels) as ShowcaseTab[]).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab)}
                className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  activeTab === tab
                    ? 'bg-[#080808] text-white'
                    : 'text-[#252525] hover:text-[#080808]'
                }`}
              >
                {tabLabels[tab]}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8">
            {[1, 2, 3].map((i) => (
              <div key={i} className="space-y-3 animate-pulse">
                <div className="aspect-[4/3] bg-[#F5F5F5] rounded-xl" />
                <div className="h-3 w-24 bg-[#F5F5F5] rounded" />
                <div className="h-5 w-48 bg-[#F5F5F5] rounded" />
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8">
            {products.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}

        <div className="mt-12 flex justify-center">
          <button
            type="button"
            onClick={() => navigate({ name: 'shop', flag: activeTab })}
            className="px-8 py-3.5 rounded-lg border border-[#080808] text-[#080808] text-sm font-medium hover:bg-[#080808] hover:text-white transition-colors"
          >
            View All in {tabLabels[activeTab]}
          </button>
        </div>
      </section>

      {/* Promotional Banners */}
      <section className="max-w-[1320px] mx-auto px-5 sm:px-8 pb-16 grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="rounded-2xl bg-[#080808] text-white p-8 sm:p-10 flex flex-col justify-between gap-6 border border-[#252525]">
          <div className="space-y-2.5">
            <p className="text-xs font-mono tracking-[0.2em] uppercase text-[#BFC3C7]">
              Kigali & All 30 Districts
            </p>
            <h3 className="font-display text-3xl font-semibold text-white">
              Complimentary delivery above {formatMoney(freeThreshold, currency)}
            </h3>
            <p className="text-sm text-[#BFC3C7] leading-relaxed">
              Verified orders dispatch directly across Gasabo, Kicukiro,
              Nyarugenge, and provincial hubs with step-by-step tracking.
            </p>
          </div>
          <div>
            <button
              type="button"
              onClick={() => navigate({ name: 'track' })}
              className="px-5 py-2.5 rounded-lg bg-white text-[#080808] text-xs font-semibold hover:bg-[#F5F5F5] transition-colors inline-flex items-center gap-2"
            >
              <span>Track an Order</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="rounded-2xl bg-[#F5F5F5] text-[#080808] p-8 sm:p-10 flex flex-col justify-between gap-6 border border-[#BFC3C7]/60">
          <div className="space-y-2.5">
            <p className="text-xs font-mono tracking-[0.2em] uppercase text-[#252525]">
              Member Code · KIGALI10
            </p>
            <h3 className="font-display text-3xl font-semibold text-[#080808]">
              Pay cleanly with MoMo, Airtel, or Card
            </h3>
            <p className="text-sm text-[#252525]/85 leading-relaxed">
              Apply code <span className="font-mono font-semibold">KIGALI10</span>{' '}
              in your bag for 10% off qualifying orders, settled securely via
              Flutterwave Rwanda.
            </p>
          </div>
          <div>
            <button
              type="button"
              onClick={() => navigate({ name: 'shop', flag: 'trending' })}
              className="px-5 py-2.5 rounded-lg bg-[#080808] text-white text-xs font-semibold hover:bg-[#252525] transition-colors inline-flex items-center gap-2"
            >
              <span>Shop Trending</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* 10 Popular Categories Grid */}
      <section className="bg-[#F5F5F5] border-y border-neutral-200 py-20">
        <div className="max-w-[1320px] mx-auto px-5 sm:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
            <div>
              <p className="text-xs font-mono tracking-[0.2em] uppercase text-neutral-500 mb-2">
                Departments
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#080808]">
                {t(locale, 'popularCategories')}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => navigate({ name: 'shop' })}
              className="text-sm font-medium text-[#080808] underline underline-offset-4 hover:text-[#252525]"
            >
              Browse All Categories
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {categories.map((cat, idx) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => navigate({ name: 'shop', category: cat.slug })}
                className="group text-left bg-white rounded-xl p-6 border border-[#BFC3C7]/60 hover:border-[#080808] transition-colors flex flex-col justify-between min-h-[175px]"
              >
                <div className="space-y-2.5">
                  <span className="font-mono text-xs text-neutral-400">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <h3 className="font-display text-xl font-semibold text-[#080808] leading-snug">
                    {cat.name}
                  </h3>
                  <p className="text-xs text-[#252525]/80 leading-relaxed line-clamp-2">
                    {cat.description}
                  </p>
                </div>
                <span className="pt-4 text-xs font-medium text-[#080808] inline-flex items-center gap-1.5 group-hover:translate-x-1 transition-transform">
                  <span>Shop</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Live Verified Customer Reviews */}
      <section className="max-w-[1320px] mx-auto px-5 sm:px-8 pt-20 pb-8">
        <div className="mb-10">
          <p className="text-xs font-mono tracking-[0.2em] uppercase text-neutral-500 mb-2">
            Client Feedback
          </p>
          <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#080808]">
            {t(locale, 'customerReviews')}
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {reviews.slice(0, 3).map((item) => (
            <blockquote
              key={item.review.id}
              className="p-7 rounded-xl bg-white border border-neutral-200 flex flex-col justify-between gap-5"
            >
              <div className="space-y-3">
                <div className="flex items-center gap-1 text-[#080808]">
                  {Array.from({ length: item.review.rating }).map((_, idx) => (
                    <Star key={idx} className="w-3.5 h-3.5 fill-current" />
                  ))}
                </div>
                {item.review.title && (
                  <p className="text-sm font-semibold text-[#080808]">
                    {item.review.title}
                  </p>
                )}
                <p className="text-sm text-[#252525]/85 leading-relaxed">
                  “{item.review.comment}”
                </p>
              </div>
              <footer className="pt-4 border-t border-neutral-100 flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[#080808]">
                  {item.review.authorName}
                </span>
                {item.productName && item.productSlug && (
                  <button
                    type="button"
                    onClick={() =>
                      navigate({ name: 'product', slug: item.productSlug! })
                    }
                    className="text-neutral-500 hover:text-[#080808] underline truncate max-w-[150px]"
                  >
                    {item.productName}
                  </button>
                )}
              </footer>
            </blockquote>
          ))}
        </div>
      </section>
    </main>
  );
};
