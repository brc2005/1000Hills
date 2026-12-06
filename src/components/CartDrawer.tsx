import React, { useState } from 'react';
import { Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { apiRequest, formatMoney } from '../lib/api';
import { useStore } from '../context/StoreContext';
import { ProductImage } from './ProductCard';

export const CartDrawer: React.FC = () => {
  const {
    cart,
    cartOpen,
    setCartOpen,
    updateBagQty,
    removeFromBag,
    navigate,
    currency,
    siteSettings,
    appliedCoupon,
    setAppliedCoupon,
    notify,
  } = useStore();

  const [couponInput, setCouponInput] = useState('');
  const [couponLoading, setCouponLoading] = useState(false);

  const subtotalRwf = cart.reduce(
    (sum, item) => sum + item.priceRwf * item.quantity,
    0
  );

  const discountRwf = appliedCoupon
    ? appliedCoupon.discountType === 'percentage'
      ? Math.round((subtotalRwf * appliedCoupon.discountValue) / 100)
      : Math.min(subtotalRwf, appliedCoupon.discountValue)
    : 0;

  const estimatedTotalRwf = Math.max(0, subtotalRwf - discountRwf);
  const freeThreshold = Number(siteSettings.free_delivery_threshold_rwf || 250000);

  const handleApplyCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!couponInput.trim()) return;
    setCouponLoading(true);
    try {
      const res = await apiRequest<{
        valid: boolean;
        code: string;
        discountType: string;
        discountValue: number;
        discountRwf: number;
      }>('/api/coupons/validate', {
        method: 'POST',
        body: JSON.stringify({
          code: couponInput.trim(),
          subtotalRwf,
        }),
      });
      setAppliedCoupon({
        code: res.code,
        discountRwf: res.discountRwf,
        discountType: res.discountType,
        discountValue: res.discountValue,
      });
      setCouponInput('');
      notify('success', `Coupon ${res.code} applied.`);
    } catch (err: any) {
      notify('error', err.message || 'Invalid coupon code.');
    } finally {
      setCouponLoading(false);
    }
  };

  return (
    <AnimatePresence>
      {cartOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={() => setCartOpen(false)}
            className="fixed inset-0 bg-black/40 backdrop-blur-[2px]"
          />

          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-md bg-white h-full flex flex-col border-l border-neutral-200"
            aria-label="Shopping Bag"
          >
            <div className="px-6 py-5 border-b border-neutral-200 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <h2 className="font-display text-2xl font-semibold text-[#080808]">
                  Shopping Bag
                </h2>
                <span className="text-xs text-neutral-500 tabular-nums">
                  · {cart.reduce((s, i) => s + i.quantity, 0)} items
                </span>
              </div>
              <button
                type="button"
                onClick={() => setCartOpen(false)}
                aria-label="Close bag"
                className="w-10 h-10 rounded-lg border border-neutral-200 flex items-center justify-center hover:bg-[#F5F5F5] transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-5">
              {cart.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center py-16">
                  <div className="w-14 h-14 rounded-full bg-[#F5F5F5] flex items-center justify-center mb-4">
                    <ShoppingBag className="w-6 h-6 text-neutral-500" />
                  </div>
                  <h3 className="font-display text-2xl font-semibold text-[#080808] mb-2">
                    Your bag is empty
                  </h3>
                  <p className="text-sm text-neutral-500 max-w-xs mb-6">
                    Browse electronics, fashion, footwear, home goods, and everyday essentials across Rwanda.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setCartOpen(false);
                      navigate({ name: 'shop' });
                    }}
                    className="px-6 py-3 rounded-lg bg-[#080808] text-white text-xs font-medium hover:bg-[#252525] transition-colors"
                  >
                    Explore Marketplace
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-neutral-200">
                  {cart.map((item) => (
                    <div key={item.id} className="py-5 first:pt-0 flex gap-4">
                      <button
                        type="button"
                        onClick={() => {
                          setCartOpen(false);
                          navigate({ name: 'product', slug: item.slug });
                        }}
                        className="w-24 h-20 rounded-lg overflow-hidden bg-[#F5F5F5] shrink-0 border border-neutral-200"
                      >
                        <ProductImage
                          src={item.imageUrl}
                          alt={item.name}
                          className="w-full h-full object-cover"
                        />
                      </button>

                      <div className="flex-1 min-w-0 flex flex-col justify-between">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <button
                              type="button"
                              onClick={() => {
                                setCartOpen(false);
                                navigate({ name: 'product', slug: item.slug });
                              }}
                              className="text-sm font-semibold text-[#080808] text-left hover:underline leading-snug"
                            >
                              {item.name}
                            </button>
                            <p className="text-xs text-neutral-500 font-mono mt-0.5">
                              {item.sku}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeFromBag(item.id)}
                            aria-label={`Remove ${item.name}`}
                            className="p-1.5 text-neutral-400 hover:text-[#080808] transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="flex items-center justify-between mt-3">
                          <div className="inline-flex items-center border border-neutral-200 rounded-lg">
                            <button
                              type="button"
                              onClick={() => updateBagQty(item.id, item.quantity - 1)}
                              aria-label="Decrease quantity"
                              className="w-8 h-8 flex items-center justify-center hover:bg-[#F5F5F5] transition-colors"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <span className="w-8 text-center text-xs font-medium tabular-nums">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => updateBagQty(item.id, item.quantity + 1)}
                              disabled={item.quantity >= item.stock}
                              aria-label="Increase quantity"
                              className="w-8 h-8 flex items-center justify-center hover:bg-[#F5F5F5] transition-colors disabled:opacity-40"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>
                          <span className="text-sm font-semibold text-[#080808] tabular-nums">
                            {formatMoney(item.priceRwf * item.quantity, currency)}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {cart.length > 0 && (
              <div className="border-t border-neutral-200 bg-[#F5F5F5] px-6 py-5 space-y-4">
                <form onSubmit={handleApplyCoupon} className="flex gap-2">
                  <input
                    type="text"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value)}
                    placeholder="Promo code (e.g. KIGALI10)"
                    className="flex-1 px-3.5 py-2.5 text-xs bg-white border border-neutral-300 rounded-lg focus:outline-none focus:border-[#080808]"
                  />
                  <button
                    type="submit"
                    disabled={couponLoading}
                    className="px-4 py-2.5 rounded-lg border border-[#080808] bg-white text-[#080808] text-xs font-medium hover:bg-[#080808] hover:text-white transition-colors whitespace-nowrap"
                  >
                    {couponLoading ? 'Checking...' : 'Apply'}
                  </button>
                </form>

                {appliedCoupon && (
                  <div className="flex items-center justify-between text-xs text-neutral-700 bg-white px-3 py-2 rounded-lg border border-neutral-200">
                    <span>
                      Code <strong className="font-mono">{appliedCoupon.code}</strong> active
                    </span>
                    <button
                      type="button"
                      onClick={() => setAppliedCoupon(null)}
                      className="text-neutral-500 hover:text-[#080808] underline"
                    >
                      Remove
                    </button>
                  </div>
                )}

                <div className="space-y-1.5 text-sm tabular-nums">
                  <div className="flex justify-between text-neutral-600">
                    <span>Subtotal</span>
                    <span>{formatMoney(subtotalRwf, currency)}</span>
                  </div>
                  {discountRwf > 0 && (
                    <div className="flex justify-between text-neutral-800">
                      <span>Discount</span>
                      <span>-{formatMoney(discountRwf, currency)}</span>
                    </div>
                  )}
                  <div className="flex justify-between font-semibold text-[#080808] pt-2 border-t border-neutral-200">
                    <span>Estimated Total</span>
                    <span>{formatMoney(estimatedTotalRwf, currency)}</span>
                  </div>
                  <p className="text-[11px] text-neutral-500">
                    Complimentary courier across Rwanda on orders above{' '}
                    {formatMoney(freeThreshold, currency)}.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setCartOpen(false);
                    navigate({ name: 'checkout' });
                  }}
                  className="w-full py-3.5 rounded-lg bg-[#080808] text-white text-sm font-medium hover:bg-[#252525] transition-colors"
                >
                  Proceed to Checkout
                </button>
              </div>
            )}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
};
