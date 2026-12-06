import crypto from 'node:crypto';
import { safeTimingEqual } from './security.ts';

export type RwandaPaymentMethod = 'mtn_momo' | 'airtel_money' | 'card';

export interface PaymentGatewayProvider {
  id: 'flutterwave' | 'mocard';
  name: string;
  isConfigured(): boolean;
  initiatePayment(input: {
    txRef: string;
    amountRwf: number;
    customerEmail: string;
    customerName: string;
    customerPhone: string;
    paymentMethod: RwandaPaymentMethod;
    redirectUrl: string;
    orderNumber: string;
  }): Promise<{
    mode: 'live' | 'sandbox' | 'unconfigured';
    paymentUrl: string | null;
    providerReference: string;
    instructions: string;
    missingKeys?: string[];
  }>;
  verifyTransaction(input: {
    transactionId?: string;
    txRef: string;
    expectedAmountRwf: number;
  }): Promise<{
    verified: boolean;
    status: 'successful' | 'failed' | 'pending';
    providerTransactionId?: string;
    rawSummary: Record<string, unknown>;
  }>;
}

export function getFlutterwaveSecretKey(): string {
  return (
    process.env.FLUTTERWAVE_SECRET_KEY?.trim() ||
    process.env.FLW_SECRET_KEY?.trim() ||
    ''
  );
}

export function getFlutterwavePublicKey(): string {
  return (
    process.env.FLUTTERWAVE_PUBLIC_KEY?.trim() ||
    process.env.FLW_PUBLIC_KEY?.trim() ||
    ''
  );
}

export function getFlutterwaveSecretHash(): string {
  return (
    process.env.FLUTTERWAVE_SECRET_HASH?.trim() ||
    process.env.FLW_WEBHOOK_HASH?.trim() ||
    ''
  );
}

export function isLiveFlutterwaveConfigured(): boolean {
  const key = getFlutterwaveSecretKey();
  return key.length > 10;
}

export function getFlutterwaveKeyMode(): 'live' | 'sandbox' | 'unconfigured' {
  const key = getFlutterwaveSecretKey();
  if (!key) return 'unconfigured';
  if (key.includes('_TEST-') || key.startsWith('FLWSECK_TEST')) return 'sandbox';
  return 'live';
}

export function normalizeRwandaPhone(phone: string): { valid: boolean; formatted: string } {
  const cleaned = phone.replace(/[\s()-]/g, '');
  const match = cleaned.match(/^(?:\+?250|0)?(7[2389]\d{7})$/);
  if (!match) {
    return { valid: false, formatted: phone.trim() };
  }
  return { valid: true, formatted: `+250${match[1]}` };
}

export const flutterwaveProvider: PaymentGatewayProvider = {
  id: 'flutterwave',
  name: 'Flutterwave Rwanda',
  isConfigured: () => isLiveFlutterwaveConfigured(),

  async initiatePayment(params) {
    const secretKey = getFlutterwaveSecretKey();
    const mode = getFlutterwaveKeyMode();

    if (!secretKey) {
      return {
        mode: 'unconfigured',
        paymentUrl: null,
        providerReference: params.txRef,
        missingKeys: [
          'FLUTTERWAVE_SECRET_KEY',
          'FLUTTERWAVE_PUBLIC_KEY',
          'FLUTTERWAVE_SECRET_HASH',
        ],
        instructions:
          'Flutterwave API credentials are not configured on this server. Add FLUTTERWAVE_SECRET_KEY (sandbox FLWSECK_TEST-... or live key), FLUTTERWAVE_PUBLIC_KEY, and FLUTTERWAVE_SECRET_HASH in environment secrets to enable MTN Mobile Money, Airtel Money, and Card processing.',
      };
    }

    const paymentOptionsMap: Record<RwandaPaymentMethod, string> = {
      mtn_momo: 'mobilemoneyrwanda',
      airtel_money: 'mobilemoneyrwanda',
      card: 'card',
    };

    const response = await fetch('https://api.flutterwave.com/v3/payments', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secretKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        tx_ref: params.txRef,
        amount: params.amountRwf,
        currency: 'RWF',
        redirect_url: params.redirectUrl,
        payment_options: paymentOptionsMap[params.paymentMethod],
        customer: {
          email: params.customerEmail,
          phonenumber: params.customerPhone,
          name: params.customerName,
        },
        meta: {
          order_number: params.orderNumber,
          channel: params.paymentMethod,
        },
        customizations: {
          title: '1000HILLS',
          description: `Order ${params.orderNumber} — SHOP SMART • LIVE BETTER`,
        },
      }),
    });

    const payload = (await response.json()) as {
      status?: string;
      message?: string;
      data?: { link?: string };
    };

    if (!response.ok || payload.status !== 'success' || !payload.data?.link) {
      throw new Error(
        payload.message || 'Unable to initialize Flutterwave checkout session.'
      );
    }

    return {
      mode: mode === 'sandbox' ? 'sandbox' : 'live',
      paymentUrl: payload.data.link,
      providerReference: params.txRef,
      instructions:
        mode === 'sandbox'
          ? 'Flutterwave Sandbox checkout ready. Complete authorization on the official Flutterwave test gateway.'
          : 'Redirecting to Flutterwave secure checkout.',
    };
  },

  async verifyTransaction(params) {
    const secretKey = getFlutterwaveSecretKey();
    if (!secretKey) {
      throw new Error(
        'Cannot verify payment: FLUTTERWAVE_SECRET_KEY is not configured.'
      );
    }

    const endpoint = params.transactionId
      ? `https://api.flutterwave.com/v3/transactions/${encodeURIComponent(params.transactionId)}/verify`
      : `https://api.flutterwave.com/v3/transactions/verify_by_reference?tx_ref=${encodeURIComponent(params.txRef)}`;

    const response = await fetch(endpoint, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${secretKey}`,
        'Content-Type': 'application/json',
      },
    });

    const payload = (await response.json()) as {
      status?: string;
      data?: {
        id?: number | string;
        tx_ref?: string;
        amount?: number;
        currency?: string;
        status?: string;
        payment_type?: string;
      };
    };

    if (!response.ok || payload.status !== 'success' || !payload.data) {
      return {
        verified: false,
        status: 'failed',
        rawSummary: { message: 'Gateway verification failed' },
      };
    }

    const d = payload.data;
    const amountValid = Number(d.amount || 0) >= params.expectedAmountRwf;
    const currencyValid = (d.currency || '').toUpperCase() === 'RWF';
    const refValid = d.tx_ref === params.txRef;
    const txSucceeded = (d.status || '').toLowerCase() === 'successful';

    return {
      verified: amountValid && currencyValid && refValid && txSucceeded,
      status:
        amountValid && currencyValid && refValid && txSucceeded
          ? 'successful'
          : d.status === 'pending'
            ? 'pending'
            : 'failed',
      providerTransactionId: d.id ? String(d.id) : undefined,
      rawSummary: {
        id: d.id,
        tx_ref: d.tx_ref,
        amount: d.amount,
        currency: d.currency,
        status: d.status,
        payment_type: d.payment_type,
      },
    };
  },
};

export function getGatewayConfig() {
  const mode = getFlutterwaveKeyMode();
  return {
    provider: 'flutterwave',
    mode,
    configured: mode !== 'unconfigured',
    supportedMethods: [
      {
        id: 'mtn_momo' as RwandaPaymentMethod,
        label: 'MTN Mobile Money',
        subtitle: 'Instant Rwanda MoMo Push (+250 78x / 79x)',
        currency: 'RWF',
      },
      {
        id: 'airtel_money' as RwandaPaymentMethod,
        label: 'Airtel Money',
        subtitle: 'Direct mobile wallet authorization (+250 73x / 72x)',
        currency: 'RWF',
      },
      {
        id: 'card' as RwandaPaymentMethod,
        label: 'Visa & Mastercard',
        subtitle: '3D-Secure tokenized bank card checkout',
        currency: 'RWF',
      },
    ],
  };
}

export function generateTxRef(orderNumber: string): string {
  const rand = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `FLW-${orderNumber}-${rand}`;
}

export function verifyFlutterwaveWebhookSignature(
  headerHash: string | undefined
): boolean {
  const expected = getFlutterwaveSecretHash();
  if (!expected || !headerHash) return false;
  return safeTimingEqual(headerHash.trim(), expected);
}
