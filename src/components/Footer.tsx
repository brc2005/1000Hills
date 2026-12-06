import React, { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { t } from '../lib/i18n';
import { useStore } from '../context/StoreContext';

export const Footer: React.FC = () => {
  const {
    navigate,
    currency,
    setCurrency,
    locale,
    setLocale,
    categories,
    siteSettings,
    notify,
  } = useStore();
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setSubmitting(true);
    try {
      await apiRequest('/api/newsletter', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      setEmail('');
      notify('success', 'Subscribed to 1000HILLS dispatches.');
    } catch (err: any) {
      notify('error', err.message || 'Unable to subscribe.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <footer className="border-t border-[#BFC3C7]/60 bg-white mt-24">
      <div className="max-w-[1320px] mx-auto px-5 sm:px-8 py-16">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-12">
          <div className="md:col-span-4 space-y-4">
            <img
              src="/assets/aistudio/Silver_1000HILLS_Online_Store_Logo_ed0fe5aa.png"
              alt="1000HILLS Online Store"
              className="h-24 w-auto rounded-xl bg-[#080808] p-2.5 object-contain"
            />
            <p className="text-xs font-mono tracking-[0.2em] uppercase text-[#252525]">
              {siteSettings.store_slogan || t(locale, 'slogan')}
            </p>
            <p className="text-sm text-[#252525]/80 max-w-sm leading-relaxed">
              Rwanda’s multi-category online marketplace for curated electronics,
              fashion, footwear, beauty, home goods, and technology—delivered
              across Kigali and all provinces.
            </p>

            <div className="pt-2 flex flex-wrap gap-5">
              <div>
                <p className="text-xs font-medium text-neutral-500 mb-2">
                  Currency
                </p>
                <div className="inline-flex items-center p-1 bg-[#F5F5F5] rounded-lg border border-neutral-200">
                  <button
                    type="button"
                    onClick={() => setCurrency('RWF')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                      currency === 'RWF'
                        ? 'bg-[#080808] text-white'
                        : 'text-neutral-600 hover:text-[#080808]'
                    }`}
                  >
                    RWF
                  </button>
                  <button
                    type="button"
                    onClick={() => setCurrency('USD')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                      currency === 'USD'
                        ? 'bg-[#080808] text-white'
                        : 'text-neutral-600 hover:text-[#080808]'
                    }`}
                  >
                    USD
                  </button>
                </div>
              </div>

              <div>
                <p className="text-xs font-medium text-neutral-500 mb-2">
                  {t(locale, 'languageLabel')}
                </p>
                <div className="inline-flex items-center p-1 bg-[#F5F5F5] rounded-lg border border-neutral-200">
                  <button
                    type="button"
                    onClick={() => setLocale('en')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                      locale === 'en'
                        ? 'bg-[#080808] text-white'
                        : 'text-neutral-600 hover:text-[#080808]'
                    }`}
                  >
                    EN
                  </button>
                  <button
                    type="button"
                    onClick={() => setLocale('rw')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                      locale === 'rw'
                        ? 'bg-[#080808] text-white'
                        : 'text-neutral-600 hover:text-[#080808]'
                    }`}
                  >
                    RW
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="md:col-span-2 space-y-3">
            <h3 className="text-xs font-semibold tracking-[0.15em] uppercase text-neutral-500">
              Storefront
            </h3>
            <ul className="space-y-2 text-sm text-[#252525]">
              <li>
                <button
                  type="button"
                  onClick={() => navigate({ name: 'shop' })}
                  className="hover:text-[#080808] hover:underline"
                >
                  All Products
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => navigate({ name: 'shop', flag: 'trending' })}
                  className="hover:text-[#080808] hover:underline"
                >
                  Trending
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => navigate({ name: 'shop', flag: 'new' })}
                  className="hover:text-[#080808] hover:underline"
                >
                  New Arrivals
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => navigate({ name: 'shop', flag: 'offer' })}
                  className="hover:text-[#080808] hover:underline"
                >
                  Discounted Deals
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => navigate({ name: 'track' })}
                  className="hover:text-[#080808] hover:underline"
                >
                  Track Your Order
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => navigate({ name: 'account' })}
                  className="hover:text-[#080808] hover:underline"
                >
                  Client Account
                </button>
              </li>
            </ul>
          </div>

          <div className="md:col-span-2 space-y-3">
            <h3 className="text-xs font-semibold tracking-[0.15em] uppercase text-neutral-500">
              Categories
            </h3>
            <ul className="space-y-2 text-sm text-[#252525]">
              {categories.slice(0, 7).map((cat) => (
                <li key={cat.id}>
                  <button
                    type="button"
                    onClick={() => navigate({ name: 'shop', category: cat.slug })}
                    className="hover:text-[#080808] hover:underline text-left"
                  >
                    {cat.name}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="md:col-span-4 space-y-4">
            <h3 className="text-xs font-semibold tracking-[0.15em] uppercase text-neutral-500">
              Newsletter
            </h3>
            <p className="text-sm text-[#252525]/80 leading-relaxed">
              Receive new arrival alerts, member promo codes, and seasonal collections in Kigali.
            </p>
            <form onSubmit={handleSubscribe} className="flex gap-2">
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email address"
                className="flex-1 px-4 py-2.5 text-sm bg-[#F5F5F5] border border-neutral-200 rounded-lg focus:outline-none focus:border-[#080808] focus:bg-white"
              />
              <button
                type="submit"
                disabled={submitting}
                aria-label="Subscribe to newsletter"
                className="px-4 py-2.5 rounded-lg bg-[#080808] text-white text-sm font-medium hover:bg-[#252525] transition-colors flex items-center gap-1.5 whitespace-nowrap"
              >
                <span>{submitting ? 'Joining...' : 'Join'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </form>
            <p className="text-xs text-neutral-500">
              MTN Mobile Money · Airtel Money · Visa · Mastercard
            </p>
            <p className="text-xs text-neutral-500 font-mono">
              {siteSettings.support_email} · {siteSettings.support_phone}
            </p>
          </div>
        </div>

        <div className="mt-14 pt-8 border-t border-neutral-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-neutral-500">
          <p>© {new Date().getFullYear()} 1000HILLS Rwanda. SHOP SMART • LIVE BETTER.</p>
          <p>KG 9 Avenue, Nyarugenge · Kigali, Rwanda</p>
        </div>
      </div>
    </footer>
  );
};
