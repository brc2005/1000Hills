import React from 'react';
import { GitCompare, ShoppingBag, Trash2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { formatMoney } from '../lib/api';
import { useStore } from '../context/StoreContext';
import { ProductImage } from './ProductCard';

export const CompareModal: React.FC = () => {
  const {
    compareProducts,
    compareOpen,
    setCompareOpen,
    removeFromCompare,
    clearCompare,
    addToBag,
    navigate,
    currency,
  } = useStore();

  if (compareProducts.length === 0) return null;

  const allSpecLabels = Array.from(
    new Set(
      compareProducts.flatMap((p) => (p.specifications || []).map((s) => s.label))
    )
  );

  return (
    <>
      {/* Bottom Floating Compare Bar */}
      {!compareOpen && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-40 px-4 w-full max-w-xl pointer-events-none">
          <div className="pointer-events-auto bg-[#080808] text-white border border-[#252525] rounded-xl px-4 py-3 shadow-xl flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5 text-xs">
              <GitCompare className="w-4 h-4 text-[#BFC3C7] shrink-0" />
              <span className="font-medium tabular-nums">
                Comparing {compareProducts.length}{' '}
                {compareProducts.length === 1 ? 'product' : 'products'}
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={clearCompare}
                className="px-2.5 py-1.5 text-xs text-[#BFC3C7] hover:text-white"
              >
                Clear
              </button>
              <button
                type="button"
                onClick={() => setCompareOpen(true)}
                className="px-3.5 py-1.5 rounded-lg bg-white text-[#080808] text-xs font-semibold hover:bg-[#F5F5F5] whitespace-nowrap"
              >
                Compare Side by Side
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Full Side-by-Side Comparison Modal */}
      <AnimatePresence>
        {compareOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setCompareOpen(false)}
              className="fixed inset-0 bg-black/50 backdrop-blur-[2px]"
            />
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              transition={{ duration: 0.2 }}
              className="relative z-10 bg-white border border-[#BFC3C7] rounded-2xl w-full max-w-5xl max-h-[88vh] flex flex-col overflow-hidden"
              aria-label="Product Comparison"
            >
              <div className="px-6 py-4 border-b border-neutral-200 flex items-center justify-between">
                <div>
                  <p className="text-xs font-mono uppercase text-[#252525]">
                    1000HILLS Side-by-Side Comparison
                  </p>
                  <h2 className="font-display text-2xl font-semibold text-[#080808]">
                    Compare Products ({compareProducts.length}/4)
                  </h2>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={clearCompare}
                    className="px-3 py-1.5 text-xs text-neutral-500 hover:text-[#080808] underline"
                  >
                    Clear All
                  </button>
                  <button
                    type="button"
                    onClick={() => setCompareOpen(false)}
                    aria-label="Close comparison"
                    className="w-9 h-9 rounded-lg border border-neutral-200 flex items-center justify-center hover:bg-[#F5F5F5]"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-auto p-6">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-neutral-200 align-top">
                      <th className="py-3 pr-4 w-36 font-medium text-neutral-500">
                        Product
                      </th>
                      {compareProducts.map((p) => (
                        <th key={p.id} className="py-3 px-3 min-w-[190px] font-normal">
                          <div className="space-y-2.5">
                            <div className="relative aspect-[4/3] rounded-lg overflow-hidden bg-[#F5F5F5] border border-neutral-200">
                              <ProductImage
                                src={p.imageUrl}
                                alt={p.name}
                                className="w-full h-full object-cover"
                              />
                              <button
                                type="button"
                                onClick={() => removeFromCompare(p.id)}
                                aria-label={`Remove ${p.name}`}
                                className="absolute top-2 right-2 w-7 h-7 rounded-full bg-white/90 border border-neutral-200 flex items-center justify-center text-[#080808] hover:bg-[#080808] hover:text-white"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setCompareOpen(false);
                                navigate({ name: 'product', slug: p.slug });
                              }}
                              className="text-sm font-semibold text-[#080808] hover:underline text-left block"
                            >
                              {p.name}
                            </button>
                          </div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-200">
                    <tr>
                      <td className="py-3 pr-4 text-neutral-500 font-medium">Price</td>
                      {compareProducts.map((p) => (
                        <td key={p.id} className="py-3 px-3 font-semibold text-[#080808] tabular-nums">
                          {formatMoney(p.priceRwf, currency)}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="py-3 pr-4 text-neutral-500 font-medium">Category</td>
                      {compareProducts.map((p) => (
                        <td key={p.id} className="py-3 px-3 text-[#252525]">
                          {p.categoryName || 'Marketplace'}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="py-3 pr-4 text-neutral-500 font-medium">SKU</td>
                      {compareProducts.map((p) => (
                        <td key={p.id} className="py-3 px-3 font-mono text-neutral-600">
                          {p.sku}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="py-3 pr-4 text-neutral-500 font-medium">Availability</td>
                      {compareProducts.map((p) => (
                        <td key={p.id} className="py-3 px-3 tabular-nums">
                          {p.stock > 0 ? `${p.stock} in stock` : 'Out of stock'}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="py-3 pr-4 text-neutral-500 font-medium">Rating</td>
                      {compareProducts.map((p) => (
                        <td key={p.id} className="py-3 px-3 font-mono tabular-nums">
                          {p.ratingAverage ? `${p.ratingAverage} / 5 (${p.ratingCount || 0})` : 'New'}
                        </td>
                      ))}
                    </tr>
                    {allSpecLabels.map((label) => (
                      <tr key={label}>
                        <td className="py-3 pr-4 text-neutral-500 font-medium">{label}</td>
                        {compareProducts.map((p) => {
                          const spec = (p.specifications || []).find(
                            (s) => s.label === label
                          );
                          return (
                            <td key={p.id} className="py-3 px-3 text-[#252525]">
                              {spec ? spec.value : '—'}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                    <tr>
                      <td className="py-4 pr-4 text-neutral-500 font-medium">Action</td>
                      {compareProducts.map((p) => (
                        <td key={p.id} className="py-4 px-3">
                          <button
                            type="button"
                            disabled={p.stock <= 0}
                            onClick={() => addToBag(p.id, 1, true)}
                            className="w-full py-2 px-3 rounded-lg bg-[#080808] text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 hover:bg-[#252525] disabled:bg-neutral-300"
                          >
                            <ShoppingBag className="w-3.5 h-3.5" />
                            <span>{p.stock > 0 ? 'Add to Bag' : 'Sold Out'}</span>
                          </button>
                        </td>
                      ))}
                    </tr>
                  </tbody>
                </table>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
};
