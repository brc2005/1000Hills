import React, { useEffect, useState } from 'react';
import { PackageCheck, Search } from 'lucide-react';
import { apiRequest, formatMoney } from '../lib/api';
import { useStore } from '../context/StoreContext';
import { Order, OrderDeliveryStatus } from '../types';
import { ProductImage } from '../components/ProductCard';

const STATUS_LABELS: Record<OrderDeliveryStatus, string> = {
  pending_payment: 'Pending Payment',
  paid: 'Paid',
  processing: 'Processing Order',
  ready_for_delivery: 'Ready for Delivery',
  shipped: 'Shipped',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
  refunded: 'Refunded',
};

const MILESTONE_ORDER: OrderDeliveryStatus[] = [
  'pending_payment',
  'paid',
  'processing',
  'ready_for_delivery',
  'shipped',
  'delivered',
];

export const TrackOrderPage: React.FC<{ initialOrderNumber?: string }> = ({
  initialOrderNumber,
}) => {
  const { currency, notify } = useStore();
  const [query, setQuery] = useState(initialOrderNumber || '');
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const fetchOrder = async (orderNum: string) => {
    if (!orderNum.trim()) return;
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest<{ order: Order }>(
        `/api/orders/${encodeURIComponent(orderNum.trim())}/track`
      );
      setOrder(res.order);
    } catch (err: any) {
      setOrder(null);
      setError(err.message || 'Order not found.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const isCallback = params.get('payment_callback') === '1';
    const txRef = params.get('tx_ref');
    const txId = params.get('transaction_id');
    const cbOrder = params.get('order') || initialOrderNumber;

    if (isCallback && txRef) {
      apiRequest<{ status: string }>(
        '/api/payments/verify',
        {
          method: 'POST',
          body: JSON.stringify({
            txRef,
            transactionId: txId || undefined,
          }),
        }
      )
        .then((res) => {
          if (res.status === 'successful') {
            notify('success', 'Payment verified and order updated.');
          } else if (res.status === 'failed') {
            notify('error', 'Payment verification failed.');
          }
        })
        .catch(() => {})
        .finally(() => {
          if (cbOrder) {
            setQuery(cbOrder);
            fetchOrder(cbOrder);
            window.history.replaceState(null, '', `#track/${cbOrder}`);
          }
        });
      return;
    }

    if (initialOrderNumber) {
      setQuery(initialOrderNumber);
      fetchOrder(initialOrderNumber);
    }
  }, [initialOrderNumber]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchOrder(query);
  };

  const currentMilestoneIdx = order
    ? MILESTONE_ORDER.indexOf(order.deliveryStatus)
    : -1;

  return (
    <main className="max-w-[980px] mx-auto px-5 sm:px-8 py-14">
      <div className="text-center max-w-xl mx-auto mb-10 space-y-3">
        <p className="text-xs font-mono tracking-[0.2em] uppercase text-neutral-500">
          1000HILLS Order Tracking
        </p>
        <h1 className="font-display text-4xl sm:text-5xl font-semibold text-[#080808]">
          Track Your Shipment
        </h1>
        <p className="text-sm text-neutral-600">
          Enter your order number (e.g. <span className="font-mono">1KH-2026-...</span>) to view verified payment status and delivery milestones across Rwanda.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="max-w-lg mx-auto flex gap-2 mb-12">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            required
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Order reference (e.g. 1KH-2026-...)"
            className="w-full pl-10 pr-4 py-3 text-sm bg-[#F5F5F5] border border-neutral-200 rounded-lg focus:outline-none focus:bg-white focus:border-[#080808] font-mono"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="px-6 py-3 rounded-lg bg-[#080808] text-white text-sm font-medium hover:bg-[#252525] whitespace-nowrap"
        >
          {loading ? 'Searching...' : 'Track Order'}
        </button>
      </form>

      {error && (
        <div className="max-w-lg mx-auto p-5 rounded-xl bg-[#F5F5F5] border border-neutral-200 text-center text-sm text-neutral-700">
          {error}
        </div>
      )}

      {order && (
        <div className="bg-white border border-neutral-200 rounded-2xl p-6 sm:p-10 space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-neutral-200 pb-6">
            <div>
              <p className="text-xs font-mono text-neutral-500">
                {order.orderNumber} · {new Date(order.createdAt).toLocaleDateString()}
              </p>
              <h2 className="font-display text-3xl font-semibold text-[#080808] mt-1">
                {order.customerName}
              </h2>
              <p className="text-xs text-neutral-600 mt-1">
                Destination: {[
                  order.shippingVillage,
                  order.shippingCell,
                  order.shippingSector,
                  order.shippingDistrict,
                  order.shippingProvince,
                ]
                  .filter(Boolean)
                  .join(', ')}
              </p>
            </div>

            <div className="flex flex-col sm:items-end gap-1 text-xs font-mono">
              <span className="text-[#080808] uppercase font-semibold">
                Payment: {order.paymentStatus}
              </span>
              <span className="text-[#252525] uppercase">
                Status: {STATUS_LABELS[order.deliveryStatus] || order.deliveryStatus}
              </span>
            </div>
          </div>

          {/* 6-Stage Fulfillment Progress */}
          {currentMilestoneIdx >= 0 ? (
            <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 text-[11px]">
              {MILESTONE_ORDER.map((stage, idx) => {
                const reached = idx <= currentMilestoneIdx;
                return (
                  <div
                    key={stage}
                    className={`p-2.5 rounded-lg border text-center font-medium ${
                      reached
                        ? 'bg-[#080808] text-white border-[#080808]'
                        : 'bg-[#F5F5F5] text-neutral-500 border-neutral-200'
                    }`}
                  >
                    {STATUS_LABELS[stage]}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="p-4 rounded-xl bg-[#F5F5F5] border border-neutral-200 text-xs font-mono uppercase text-[#080808]">
              Order Status: {STATUS_LABELS[order.deliveryStatus] || order.deliveryStatus}
            </div>
          )}

          {/* Chronological Timeline */}
          <div>
            <h3 className="text-xs font-semibold tracking-[0.15em] uppercase text-neutral-500 mb-4">
              Activity Log
            </h3>
            <ol className="space-y-4">
              {(order.trackingTimeline || []).map((ev, idx) => (
                <li
                  key={`${ev.timestamp}_${idx}`}
                  className="flex items-start gap-4 pb-4 border-b border-neutral-100 last:border-b-0 last:pb-0"
                >
                  <div className="w-8 h-8 rounded-full bg-[#F5F5F5] border border-neutral-200 flex items-center justify-center shrink-0">
                    <PackageCheck className="w-4 h-4 text-[#080808]" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-[#080808]">
                      {ev.label}
                    </p>
                    {ev.note && (
                      <p className="text-xs text-neutral-600 mt-0.5">{ev.note}</p>
                    )}
                    <p className="text-xs font-mono text-neutral-400 mt-1 tabular-nums">
                      {new Date(ev.timestamp).toLocaleString()}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          {/* Items */}
          <div className="pt-4 border-t border-neutral-200">
            <h3 className="text-xs font-semibold tracking-[0.15em] uppercase text-neutral-500 mb-4">
              Order Items
            </h3>
            <div className="divide-y divide-neutral-200">
              {order.items.map((item) => (
                <div key={item.id} className="py-3.5 flex items-center gap-4">
                  <div className="w-16 h-14 rounded-lg overflow-hidden bg-[#F5F5F5] border border-neutral-200 shrink-0">
                    <ProductImage
                      src={item.productImage}
                      alt={item.productName}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-[#080808]">
                      {item.productName}
                    </p>
                    <p className="text-xs text-neutral-500 font-mono tabular-nums">
                      {item.productSku} · Qty {item.quantity}
                    </p>
                  </div>
                  <span className="text-sm font-semibold text-[#080808] tabular-nums">
                    {formatMoney(item.lineTotalRwf, currency)}
                  </span>
                </div>
              ))}
            </div>
            <div className="mt-4 pt-4 border-t border-neutral-200 space-y-1.5 text-sm tabular-nums">
              <div className="flex justify-between text-neutral-600">
                <span>Delivery</span>
                <span>
                  {order.deliveryFeeRwf === 0
                    ? 'Complimentary'
                    : formatMoney(order.deliveryFeeRwf, currency)}
                </span>
              </div>
              {order.discountRwf > 0 && (
                <div className="flex justify-between text-neutral-600">
                  <span>Discount</span>
                  <span>-{formatMoney(order.discountRwf, currency)}</span>
                </div>
              )}
              <div className="flex justify-between text-base font-semibold text-[#080808] pt-2 border-t border-neutral-200">
                <span>Total</span>
                <span>{formatMoney(order.totalRwf, currency)}</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
};
