import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CreditCard,
  ExternalLink,
  Lock,
  RefreshCw,
  Smartphone,
} from 'lucide-react';
import { apiRequest, formatMoney } from '../lib/api';
import { useStore } from '../context/StoreContext';
import { Address, Order } from '../types';
import { ProductImage } from '../components/ProductCard';

type PaymentMethodId = 'mtn_momo' | 'airtel_money' | 'card';

const RWANDA_PROVINCES = [
  'Kigali City',
  'Northern Province',
  'Southern Province',
  'Eastern Province',
  'Western Province',
];

const KIGALI_DISTRICTS = ['gasabo', 'kicukiro', 'nyarugenge'];

function isValidRwandaPhone(value: string): boolean {
  const digits = value.replace(/\D/g, '');
  if (digits.startsWith('2507') && digits.length === 12) return true;
  if (digits.startsWith('07') && digits.length === 10) return true;
  if (digits.startsWith('7') && digits.length === 9) return true;
  return false;
}

export const CheckoutPage: React.FC = () => {
  const {
    cart,
    user,
    currency,
    siteSettings,
    appliedCoupon,
    setAppliedCoupon,
    refreshCart,
    navigate,
    notify,
  } = useStore();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [savedAddresses, setSavedAddresses] = useState<Address[]>([]);
  const [gatewayMode, setGatewayMode] = useState<'sandbox' | 'live' | 'unconfigured'>('unconfigured');

  // Form fields
  const [customerName, setCustomerName] = useState(user?.fullName || '');
  const [customerEmail, setCustomerEmail] = useState(user?.email || '');
  const [customerPhone, setCustomerPhone] = useState(user?.phone || '+250');
  const [shippingProvince, setShippingProvince] = useState('Kigali City');
  const [shippingDistrict, setShippingDistrict] = useState('Gasabo');
  const [shippingSector, setShippingSector] = useState('');
  const [shippingCell, setShippingCell] = useState('');
  const [shippingVillage, setShippingVillage] = useState('');
  const [shippingAddress, setShippingAddress] = useState('');
  const [deliveryNotes, setDeliveryNotes] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodId>('mtn_momo');
  const [momoPhone, setMomoPhone] = useState('+250');

  const [submitting, setSubmitting] = useState(false);

  // Payment state (Step 3)
  const [placedOrder, setPlacedOrder] = useState<Order | null>(null);
  const [txRef, setTxRef] = useState<string>('');
  const [paymentInstructions, setPaymentInstructions] = useState<string>('');
  const [paymentUrl, setPaymentUrl] = useState<string | null>(null);
  const [missingKeys, setMissingKeys] = useState<string[]>([]);
  const [paymentOutcome, setPaymentOutcome] = useState<
    'pending' | 'successful' | 'failed' | 'unconfigured'
  >('pending');
  const [verifying, setVerifying] = useState(false);

  useEffect(() => {
    apiRequest<{ mode: 'sandbox' | 'live' | 'unconfigured' }>('/api/payments/config')
      .then((res) => setGatewayMode(res.mode))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (user) {
      if (!customerName) setCustomerName(user.fullName || '');
      if (!customerEmail) setCustomerEmail(user.email || '');
      if (user.phone && customerPhone === '+250') {
        setCustomerPhone(user.phone);
        setMomoPhone(user.phone);
      }
      apiRequest<{ addresses: Address[] }>('/api/account/addresses')
        .then((res) => {
          setSavedAddresses(res.addresses);
          const def = res.addresses.find((a) => a.isDefault) || res.addresses[0];
          if (def && !shippingAddress) {
            setCustomerName(def.recipientName);
            setCustomerPhone(def.phone);
            setMomoPhone(def.phone);
            setShippingProvince(def.province || 'Kigali City');
            setShippingDistrict(def.district);
            setShippingSector(def.sector || '');
            setShippingCell(def.cell || '');
            setShippingVillage(def.village || '');
            setShippingAddress(def.streetAddress);
          }
        })
        .catch(() => {});
    }
  }, [user]);

  const subtotalRwf = cart.reduce(
    (sum, item) => sum + item.priceRwf * item.quantity,
    0
  );
  const discountRwf = appliedCoupon
    ? appliedCoupon.discountType === 'percentage'
      ? Math.round((subtotalRwf * appliedCoupon.discountValue) / 100)
      : Math.min(subtotalRwf, appliedCoupon.discountValue)
    : 0;
  const netSubtotal = Math.max(0, subtotalRwf - discountRwf);

  const freeThreshold = Number(siteSettings.free_delivery_threshold_rwf || 250000);
  const kigaliFee = Number(siteSettings.kigali_delivery_fee_rwf || 3500);
  const provincialFee = Number(siteSettings.provincial_delivery_fee_rwf || 7500);

  const isKigaliDistrict =
    KIGALI_DISTRICTS.includes(shippingDistrict.trim().toLowerCase()) ||
    shippingDistrict.toLowerCase().includes('kigali');

  const deliveryFeeRwf =
    netSubtotal >= freeThreshold ? 0 : isKigaliDistrict ? kigaliFee : provincialFee;
  const totalRwf = netSubtotal + deliveryFeeRwf;

  const handlePlaceOrderAndInitiatePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) return;

    if (!isValidRwandaPhone(customerPhone)) {
      notify(
        'error',
        'Enter a valid Rwanda mobile number starting with +250 7x (e.g. +250788123456).'
      );
      return;
    }

    if (
      (paymentMethod === 'mtn_momo' || paymentMethod === 'airtel_money') &&
      !isValidRwandaPhone(momoPhone || customerPhone)
    ) {
      notify('error', 'Enter a valid Rwanda Mobile Money wallet number (+250 7x).');
      return;
    }

    setSubmitting(true);
    try {
      const orderRes = await apiRequest<{ order: Order }>('/api/orders', {
        method: 'POST',
        body: JSON.stringify({
          customerName,
          customerEmail,
          customerPhone,
          shippingProvince,
          shippingDistrict,
          shippingSector,
          shippingCell,
          shippingVillage,
          shippingAddress,
          deliveryNotes,
          paymentMethod,
          couponCode: appliedCoupon?.code,
          items: cart.map((i) => ({ productId: i.productId, quantity: i.quantity })),
          clearServerCart: true,
        }),
      });

      const payRes = await apiRequest<{
        transaction: { txRef: string };
        mode: 'sandbox' | 'live' | 'unconfigured';
        paymentUrl: string | null;
        instructions: string;
        missingKeys?: string[];
      }>('/api/payments/initiate', {
        method: 'POST',
        body: JSON.stringify({
          orderId: orderRes.order.id,
          payerPhone:
            paymentMethod === 'mtn_momo' || paymentMethod === 'airtel_money'
              ? momoPhone || customerPhone
              : customerPhone,
        }),
      });

      setPlacedOrder(orderRes.order);
      setTxRef(payRes.transaction.txRef);
      setGatewayMode(payRes.mode);
      setPaymentUrl(payRes.paymentUrl);
      setPaymentInstructions(payRes.instructions);
      setMissingKeys(payRes.missingKeys || []);
      setPaymentOutcome(payRes.mode === 'unconfigured' ? 'unconfigured' : 'pending');
      setStep(3);
      setAppliedCoupon(null);
      await refreshCart();
      notify(
        payRes.mode === 'unconfigured' ? 'info' : 'success',
        `Order ${orderRes.order.orderNumber} created.`
      );
    } catch (err: any) {
      notify('error', err.message || 'Could not place order.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleServerVerify = async () => {
    if (!txRef) return;
    setVerifying(true);
    try {
      const res = await apiRequest<{
        status: 'pending' | 'successful' | 'failed';
        order?: Order;
      }>('/api/payments/verify', {
        method: 'POST',
        body: JSON.stringify({ txRef }),
      });
      if (res.status === 'pending') {
        notify('info', 'Payment is still awaiting confirmation from Flutterwave.');
        return;
      }
      setPaymentOutcome(res.status);
      if (res.order) setPlacedOrder(res.order);
      if (res.status === 'successful') {
        notify('success', 'Payment verified and order confirmed.');
      } else {
        notify('error', 'Payment could not be verified. You may retry payment.');
      }
    } catch (err: any) {
      notify('error', err.message || 'Unable to verify payment status.');
    } finally {
      setVerifying(false);
    }
  };

  const handleRetryPayment = async () => {
    if (!placedOrder) return;
    setVerifying(true);
    try {
      const payRes = await apiRequest<{
        transaction: { txRef: string };
        mode: 'sandbox' | 'live' | 'unconfigured';
        paymentUrl: string | null;
        instructions: string;
        missingKeys?: string[];
      }>('/api/payments/initiate', {
        method: 'POST',
        body: JSON.stringify({
          orderId: placedOrder.id,
          payerPhone: momoPhone || customerPhone,
        }),
      });
      setTxRef(payRes.transaction.txRef);
      setGatewayMode(payRes.mode);
      setPaymentUrl(payRes.paymentUrl);
      setPaymentInstructions(payRes.instructions);
      setMissingKeys(payRes.missingKeys || []);
      setPaymentOutcome(payRes.mode === 'unconfigured' ? 'unconfigured' : 'pending');
    } catch (err: any) {
      notify('error', err.message || 'Unable to re-initialize payment.');
    } finally {
      setVerifying(false);
    }
  };

  if (cart.length === 0 && step !== 3) {
    return (
      <main className="max-w-[1320px] mx-auto px-5 sm:px-8 py-24 text-center">
        <img
          src="/assets/aistudio/Silver_1000HILLS_Online_Store_Logo_ed0fe5aa.png"
          alt="1000HILLS"
          className="h-14 w-auto rounded-lg bg-[#080808] p-1.5 mx-auto mb-6 object-contain"
        />
        <h1 className="font-display text-4xl font-semibold text-[#080808] mb-3">
          Your Bag is Empty
        </h1>
        <p className="text-sm text-neutral-600 mb-8">
          Add products from the 1000HILLS marketplace before proceeding to checkout.
        </p>
        <button
          type="button"
          onClick={() => navigate({ name: 'shop' })}
          className="px-7 py-3.5 rounded-lg bg-[#080808] text-white text-sm font-medium"
        >
          Explore Store
        </button>
      </main>
    );
  }

  return (
    <main className="max-w-[1320px] mx-auto px-5 sm:px-8 py-12">
      {/* Header with 1000HILLS Logo + Progress Indicator */}
      <div className="border-b border-neutral-200 pb-8 mb-10 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <img
            src="/assets/aistudio/Silver_1000HILLS_Online_Store_Logo_ed0fe5aa.png"
            alt="1000HILLS"
            className="h-12 w-auto rounded-lg bg-[#080808] p-1.5 object-contain shrink-0"
          />
          <div>
            <p className="text-xs font-mono tracking-[0.2em] uppercase text-neutral-500 mb-0.5">
              1000HILLS Secure Checkout
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#080808]">
              Delivery & Payment
            </h1>
          </div>
        </div>

        <ol className="flex items-center gap-3 text-xs font-medium">
          {[
            { num: 1, label: 'Delivery' },
            { num: 2, label: 'Payment' },
            { num: 3, label: 'Verification' },
          ].map((s) => (
            <li key={s.num} className="flex items-center gap-2">
              <span
                className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] tabular-nums ${
                  step >= s.num
                    ? 'bg-[#080808] text-white'
                    : 'bg-[#F5F5F5] text-neutral-500 border border-neutral-200'
                }`}
              >
                {step > s.num ? <Check className="w-3 h-3" /> : s.num}
              </span>
              <span
                className={
                  step >= s.num ? 'text-[#080808]' : 'text-neutral-400'
                }
              >
                {s.label}
              </span>
            </li>
          ))}
        </ol>
      </div>

      {step === 3 && placedOrder ? (
        <div className="max-w-2xl mx-auto bg-white border border-neutral-200 rounded-2xl p-8 sm:p-10 space-y-6">
          <div className="flex items-start justify-between gap-4 border-b border-neutral-200 pb-6">
            <div>
              <p className="text-xs font-mono text-neutral-500 uppercase">
                Order Reference · {placedOrder.orderNumber}
              </p>
              <h2 className="font-display text-3xl font-semibold text-[#080808] mt-1">
                {paymentOutcome === 'successful'
                  ? 'Payment Verified & Confirmed'
                  : paymentOutcome === 'failed'
                    ? 'Payment Verification Declined'
                    : paymentOutcome === 'unconfigured'
                      ? 'Order Saved — Payment Gateway Setup Required'
                      : 'Complete Flutterwave Payment'}
              </h2>
            </div>
            <span className="text-xs font-mono px-3 py-1.5 rounded-lg bg-[#F5F5F5] border border-neutral-200 text-[#080808] uppercase">
              {paymentOutcome}
            </span>
          </div>

          <div className="bg-[#F5F5F5] rounded-xl p-5 border border-neutral-200 space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-neutral-500">Transaction Reference</span>
              <span className="font-mono text-[#080808]">{txRef}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-500">Payment Channel</span>
              <span className="font-medium text-[#080808] uppercase">
                {placedOrder.paymentMethod.replace('_', ' ')}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-500">Delivery Location</span>
              <span className="text-right text-[#080808]">
                {placedOrder.shippingDistrict}, {placedOrder.shippingSector}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-500">Total Amount</span>
              <span className="font-semibold text-[#080808] tabular-nums">
                {formatMoney(placedOrder.totalRwf, currency)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-500">Gateway Mode</span>
              <span className="font-mono text-xs text-neutral-700 uppercase">
                Flutterwave Rwanda ({gatewayMode})
              </span>
            </div>
          </div>

          {paymentOutcome === 'unconfigured' && (
            <div className="rounded-xl border border-amber-300 bg-amber-50/70 p-5 space-y-3 text-xs text-[#080808]">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div className="space-y-1.5">
                  <p className="font-semibold">
                    Live Payment Gateway Credentials Required
                  </p>
                  <p className="text-neutral-700 leading-relaxed">
                    {paymentInstructions}
                  </p>
                  {missingKeys.length > 0 && (
                    <p className="font-mono text-[11px] text-neutral-800">
                      Missing secrets: {missingKeys.join(', ')}
                    </p>
                  )}
                  <p className="text-neutral-600">
                    Your order <strong className="font-mono">{placedOrder.orderNumber}</strong> remains safely in <strong className="font-mono">pending_payment</strong> status and stock will reserve once verified.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  navigate({ name: 'track', orderNumber: placedOrder.orderNumber })
                }
                className="px-5 py-2.5 rounded-lg bg-[#080808] text-white text-xs font-medium"
              >
                View Order Status
              </button>
            </div>
          )}

          {paymentOutcome === 'pending' && (
            <div className="space-y-4">
              <p className="text-sm text-neutral-700 leading-relaxed">
                {paymentInstructions}
              </p>

              {paymentUrl && (
                <a
                  href={paymentUrl}
                  target="_top"
                  className="w-full py-3.5 px-4 rounded-lg bg-[#080808] text-white text-sm font-medium hover:bg-[#252525] flex items-center justify-center gap-2"
                >
                  <span>Proceed to Flutterwave Secure Checkout</span>
                  <ExternalLink className="w-4 h-4" />
                </a>
              )}

              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  disabled={verifying}
                  onClick={handleServerVerify}
                  className="px-5 py-3 rounded-lg border border-[#080808] text-[#080808] text-xs font-medium hover:bg-[#F5F5F5] inline-flex items-center gap-2"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${verifying ? 'animate-spin' : ''}`} />
                  <span>{verifying ? 'Checking Flutterwave...' : 'Verify Payment Status'}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    navigate({ name: 'track', orderNumber: placedOrder.orderNumber })
                  }
                  className="px-5 py-3 rounded-lg border border-neutral-300 text-xs font-medium hover:border-[#080808]"
                >
                  Track Order
                </button>
              </div>
            </div>
          )}

          {paymentOutcome === 'failed' && (
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                disabled={verifying}
                onClick={handleRetryPayment}
                className="px-6 py-3 rounded-lg bg-[#080808] text-white text-sm font-medium"
              >
                Retry Payment
              </button>
              <button
                type="button"
                onClick={() =>
                  navigate({ name: 'track', orderNumber: placedOrder.orderNumber })
                }
                className="px-6 py-3 rounded-lg border border-neutral-300 text-sm font-medium"
              >
                View Order Status
              </button>
            </div>
          )}

          {paymentOutcome === 'successful' && (
            <div className="flex flex-wrap gap-3 pt-2">
              <button
                type="button"
                onClick={() =>
                  navigate({ name: 'track', orderNumber: placedOrder.orderNumber })
                }
                className="px-7 py-3.5 rounded-lg bg-[#080808] text-white text-sm font-medium hover:bg-[#252525]"
              >
                Track Order {placedOrder.orderNumber}
              </button>
              <button
                type="button"
                onClick={() => navigate({ name: 'shop' })}
                className="px-6 py-3.5 rounded-lg border border-neutral-300 text-sm font-medium hover:border-[#080808]"
              >
                Continue Shopping
              </button>
            </div>
          )}
        </div>
      ) : (
        <form
          onSubmit={handlePlaceOrderAndInitiatePayment}
          className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start"
        >
          {/* Left: Rwanda Delivery & Payment Details */}
          <div className="lg:col-span-7 space-y-10">
            <section className="space-y-5">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-2xl font-semibold text-[#080808]">
                  1. Customer & Rwanda Delivery Address
                </h2>
                {savedAddresses.length > 0 && (
                  <span className="text-xs text-neutral-500">
                    Quick-fill saved address
                  </span>
                )}
              </div>

              {savedAddresses.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {savedAddresses.map((addr) => (
                    <button
                      key={addr.id}
                      type="button"
                      onClick={() => {
                        setCustomerName(addr.recipientName);
                        setCustomerPhone(addr.phone);
                        setMomoPhone(addr.phone);
                        setShippingProvince(addr.province || 'Kigali City');
                        setShippingDistrict(addr.district);
                        setShippingSector(addr.sector || '');
                        setShippingCell(addr.cell || '');
                        setShippingVillage(addr.village || '');
                        setShippingAddress(addr.streetAddress);
                      }}
                      className="px-3.5 py-2 rounded-lg border border-neutral-200 bg-[#F5F5F5] text-xs font-medium hover:border-[#080808]"
                    >
                      {addr.label} · {addr.district}
                    </button>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-neutral-600 mb-1.5">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Recipient full name"
                    className="w-full px-4 py-3 text-sm bg-[#F5F5F5] border border-neutral-200 rounded-lg focus:outline-none focus:bg-white focus:border-[#080808]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-600 mb-1.5">
                    Email Address
                  </label>
                  <input
                    type="email"
                    required
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    placeholder="client@domain.com"
                    className="w-full px-4 py-3 text-sm bg-[#F5F5F5] border border-neutral-200 rounded-lg focus:outline-none focus:bg-white focus:border-[#080808]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-600 mb-1.5">
                    Phone Number (+250 Rwanda)
                  </label>
                  <input
                    type="tel"
                    required
                    value={customerPhone}
                    onChange={(e) => {
                      setCustomerPhone(e.target.value);
                      setMomoPhone(e.target.value);
                    }}
                    placeholder="+250788123456"
                    className="w-full px-4 py-3 text-sm bg-[#F5F5F5] border border-neutral-200 rounded-lg focus:outline-none focus:bg-white focus:border-[#080808]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-600 mb-1.5">
                    Province
                  </label>
                  <select
                    value={shippingProvince}
                    onChange={(e) => setShippingProvince(e.target.value)}
                    className="w-full px-4 py-3 text-sm bg-[#F5F5F5] border border-neutral-200 rounded-lg focus:outline-none focus:bg-white focus:border-[#080808]"
                  >
                    {RWANDA_PROVINCES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-600 mb-1.5">
                    District
                  </label>
                  <input
                    type="text"
                    required
                    value={shippingDistrict}
                    onChange={(e) => setShippingDistrict(e.target.value)}
                    placeholder="e.g. Gasabo, Kicukiro, Musanze"
                    className="w-full px-4 py-3 text-sm bg-[#F5F5F5] border border-neutral-200 rounded-lg focus:outline-none focus:bg-white focus:border-[#080808]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-600 mb-1.5">
                    Sector
                  </label>
                  <input
                    type="text"
                    required
                    value={shippingSector}
                    onChange={(e) => setShippingSector(e.target.value)}
                    placeholder="e.g. Kimironko, Kacyiru"
                    className="w-full px-4 py-3 text-sm bg-[#F5F5F5] border border-neutral-200 rounded-lg focus:outline-none focus:bg-white focus:border-[#080808]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-600 mb-1.5">
                    Cell
                  </label>
                  <input
                    type="text"
                    required
                    value={shippingCell}
                    onChange={(e) => setShippingCell(e.target.value)}
                    placeholder="e.g. Bibare, Kamatamu"
                    className="w-full px-4 py-3 text-sm bg-[#F5F5F5] border border-neutral-200 rounded-lg focus:outline-none focus:bg-white focus:border-[#080808]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-600 mb-1.5">
                    Village
                  </label>
                  <input
                    type="text"
                    required
                    value={shippingVillage}
                    onChange={(e) => setShippingVillage(e.target.value)}
                    placeholder="e.g. Urugwiro, Amahoro"
                    className="w-full px-4 py-3 text-sm bg-[#F5F5F5] border border-neutral-200 rounded-lg focus:outline-none focus:bg-white focus:border-[#080808]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-600 mb-1.5">
                  Detailed Street Address / House / Landmark
                </label>
                <input
                  type="text"
                  required
                  value={shippingAddress}
                  onChange={(e) => setShippingAddress(e.target.value)}
                  placeholder="KG 9 Ave, House 14, near Kigali Heights"
                  className="w-full px-4 py-3 text-sm bg-[#F5F5F5] border border-neutral-200 rounded-lg focus:outline-none focus:bg-white focus:border-[#080808]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-600 mb-1.5">
                  Delivery Instructions (Optional)
                </label>
                <input
                  type="text"
                  value={deliveryNotes}
                  onChange={(e) => setDeliveryNotes(e.target.value)}
                  placeholder="Preferred delivery window or gate instructions"
                  className="w-full px-4 py-3 text-sm bg-[#F5F5F5] border border-neutral-200 rounded-lg focus:outline-none focus:bg-white focus:border-[#080808]"
                />
              </div>
            </section>

            {/* Step 2: Payment Method */}
            <section className="space-y-5 pt-8 border-t border-neutral-200">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-2xl font-semibold text-[#080808]">
                  2. Rwanda Payment Method
                </h2>
                <span className="text-xs font-mono text-neutral-500 uppercase">
                  Flutterwave · {gatewayMode}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {[
                  {
                    id: 'mtn_momo' as const,
                    title: 'MTN Mobile Money',
                    desc: 'MoMo (+250 78x / 79x)',
                    icon: Smartphone,
                  },
                  {
                    id: 'airtel_money' as const,
                    title: 'Airtel Money',
                    desc: 'Airtel (+250 72x / 73x)',
                    icon: Smartphone,
                  },
                  {
                    id: 'card' as const,
                    title: 'Visa & Mastercard',
                    desc: '3D-Secure card checkout',
                    icon: CreditCard,
                  },
                ].map((opt) => {
                  const Icon = opt.icon;
                  const active = paymentMethod === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setPaymentMethod(opt.id);
                        setStep(2);
                      }}
                      className={`text-left p-4 rounded-xl border transition-colors flex items-start gap-3 ${
                        active
                          ? 'border-[#080808] bg-[#080808] text-white'
                          : 'border-neutral-200 bg-[#F5F5F5] text-[#080808] hover:border-neutral-400'
                      }`}
                    >
                      <Icon className="w-4 h-4 mt-0.5 shrink-0" />
                      <div>
                        <p className="text-sm font-semibold">{opt.title}</p>
                        <p
                          className={`text-xs mt-0.5 ${
                            active ? 'text-[#BFC3C7]' : 'text-neutral-500'
                          }`}
                        >
                          {opt.desc}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>

              {(paymentMethod === 'mtn_momo' ||
                paymentMethod === 'airtel_money') && (
                <div className="bg-[#F5F5F5] rounded-xl p-5 border border-neutral-200 space-y-2">
                  <label className="block text-xs font-medium text-neutral-700">
                    {paymentMethod === 'mtn_momo'
                      ? 'MTN Mobile Money Wallet Number'
                      : 'Airtel Money Wallet Number'}
                  </label>
                  <input
                    type="tel"
                    required
                    value={momoPhone}
                    onChange={(e) => setMomoPhone(e.target.value)}
                    placeholder="+250788123456"
                    className="w-full px-4 py-3 text-sm bg-white border border-neutral-300 rounded-lg focus:outline-none focus:border-[#080808]"
                  />
                  <p className="text-xs text-neutral-500">
                    Never enter your Mobile Money PIN here. Authorization occurs strictly via your handset prompt or verified Flutterwave session.
                  </p>
                </div>
              )}

              {paymentMethod === 'card' && (
                <div className="bg-[#F5F5F5] rounded-xl p-5 border border-neutral-200 flex items-start gap-3 text-xs text-neutral-600">
                  <Lock className="w-4 h-4 text-[#080808] shrink-0 mt-0.5" />
                  <p>
                    1000HILLS never collects or stores card numbers or CVV codes. Orders verify server-side through Flutterwave tokenized checkout.
                  </p>
                </div>
              )}
            </section>
          </div>

          {/* Right: Order Summary */}
          <aside className="lg:col-span-5 bg-[#F5F5F5] rounded-2xl p-7 border border-neutral-200 lg:sticky lg:top-24 space-y-6">
            <h2 className="font-display text-2xl font-semibold text-[#080808]">
              Order Summary
            </h2>

            <div className="divide-y divide-neutral-200 max-h-80 overflow-y-auto pr-1">
              {cart.map((item) => (
                <div key={item.id} className="py-3.5 first:pt-0 flex items-center gap-3.5">
                  <div className="w-16 h-14 rounded-lg overflow-hidden bg-white border border-neutral-200 shrink-0">
                    <ProductImage
                      src={item.imageUrl}
                      alt={item.name}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-[#080808] truncate">
                      {item.name}
                    </p>
                    <p className="text-xs text-neutral-500 tabular-nums">
                      Qty {item.quantity}
                    </p>
                  </div>
                  <span className="text-sm font-semibold text-[#080808] tabular-nums">
                    {formatMoney(item.priceRwf * item.quantity, currency)}
                  </span>
                </div>
              ))}
            </div>

            <div className="space-y-2.5 pt-4 border-t border-neutral-200 text-sm tabular-nums">
              <div className="flex justify-between text-neutral-600">
                <span>Subtotal</span>
                <span>{formatMoney(subtotalRwf, currency)}</span>
              </div>
              {discountRwf > 0 && (
                <div className="flex justify-between text-[#080808]">
                  <span>Discount ({appliedCoupon?.code})</span>
                  <span>-{formatMoney(discountRwf, currency)}</span>
                </div>
              )}
              <div className="flex justify-between text-neutral-600">
                <span>
                  Delivery ({isKigaliDistrict ? 'Kigali Zone' : 'Provincial Rwanda'})
                </span>
                <span>
                  {deliveryFeeRwf === 0
                    ? 'Complimentary'
                    : formatMoney(deliveryFeeRwf, currency)}
                </span>
              </div>
              <div className="flex justify-between text-base font-semibold text-[#080808] pt-3 border-t border-neutral-300">
                <span>Total Due</span>
                <span>{formatMoney(totalRwf, currency)}</span>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-4 rounded-lg bg-[#080808] text-white text-sm font-medium hover:bg-[#252525] transition-colors disabled:opacity-60"
            >
              {submitting
                ? 'Creating Order...'
                : `Place Order · ${formatMoney(totalRwf, currency)}`}
            </button>
          </aside>
        </form>
      )}
    </main>
  );
};
