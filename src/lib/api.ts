const guestSessionId = `gs_${Math.random().toString(36).slice(2, 12)}_${Date.now().toString(36)}`;

let inMemoryAuthToken: string | null = null;

export function setInMemoryAuthToken(token: string | null) {
  inMemoryAuthToken = token;
}

export function getInMemoryAuthToken(): string | null {
  return inMemoryAuthToken;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers || {});
  headers.set('X-Guest-Session', guestSessionId);

  if (inMemoryAuthToken) {
    headers.set('Authorization', `Bearer ${inMemoryAuthToken}`);
  }

  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(path, {
    ...options,
    headers,
  });

  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json')
    ? await response.json()
    : null;

  if (!response.ok) {
    const message =
      (data && typeof data.error === 'string' && data.error) ||
      `Request failed (${response.status})`;
    throw new Error(message);
  }

  return data as T;
}

const RWF_PER_USD = 1350;

export function formatMoney(amountRwf: number, currency: 'RWF' | 'USD' = 'RWF'): string {
  if (currency === 'USD') {
    const usd = amountRwf / RWF_PER_USD;
    return `$${usd.toLocaleString('en-US', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    })}`;
  }
  return `${amountRwf.toLocaleString('en-US')} RWF`;
}
