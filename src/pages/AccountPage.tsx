import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  LogOut,
  Mail,
  MapPin,
  Package,
  Plus,
  Trash2,
  User,
} from 'lucide-react';
import { apiRequest, formatMoney } from '../lib/api';
import { useStore } from '../context/StoreContext';
import { Address, Order, Product } from '../types';
import { ProductCard } from '../components/ProductCard';

type AccountTab = 'orders' | 'profile' | 'addresses' | 'wishlist';
type AuthView = 'login' | 'register' | 'forgot' | 'reset';

export const AccountPage: React.FC<{ initialTab?: AccountTab }> = ({
  initialTab,
}) => {
  const {
    user,
    authLoading,
    signInWithGoogle,
    signInWithEmail,
    registerWithEmail,
    refreshUser,
    logout,
    currency,
    navigate,
    notify,
  } = useStore();

  const [authView, setAuthView] = useState<AuthView>('login');
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('+250');
  const [regPassword, setRegPassword] = useState('');

  // Forgot & Reset password state
  const [forgotEmail, setForgotEmail] = useState('');
  const [resetPreviewCode, setResetPreviewCode] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');

  // Email verification state
  const [verifyTokenInput, setVerifyTokenInput] = useState('');
  const [verificationPreviewCode, setVerificationPreviewCode] = useState('');
  const [verifyingEmail, setVerifyingEmail] = useState(false);

  const [authBusy, setAuthBusy] = useState(false);

  const [tab, setTab] = useState<AccountTab>(initialTab || 'orders');
  const [orders, setOrders] = useState<Order[]>([]);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [wishlist, setWishlist] = useState<Product[]>([]);
  const [loadingData, setLoadingData] = useState(false);

  // Profile form
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  // New address form
  const [addrLabel, setAddrLabel] = useState('Home');
  const [addrRecipient, setAddrRecipient] = useState('');
  const [addrPhone, setAddrPhone] = useState('+250');
  const [addrProvince, setAddrProvince] = useState('Kigali City');
  const [addrDistrict, setAddrDistrict] = useState('Gasabo');
  const [addrSector, setAddrSector] = useState('');
  const [addrCell, setAddrCell] = useState('');
  const [addrVillage, setAddrVillage] = useState('');
  const [addrStreet, setAddrStreet] = useState('');
  const [addrDefault, setAddrDefault] = useState(true);

  useEffect(() => {
    if (initialTab) setTab(initialTab);
  }, [initialTab]);

  const loadAccountData = async () => {
    if (!user) return;
    setLoadingData(true);
    try {
      const [ordRes, addrRes, wishRes] = await Promise.all([
        apiRequest<{ orders: Order[] }>('/api/account/orders'),
        apiRequest<{ addresses: Address[] }>('/api/account/addresses'),
        apiRequest<{ items: Product[] }>('/api/account/wishlist'),
      ]);
      setOrders(ordRes.orders);
      setAddresses(addrRes.addresses);
      setWishlist(wishRes.items);
    } catch {
      // Handled gracefully
    } finally {
      setLoadingData(false);
    }
  };

  useEffect(() => {
    if (user) {
      setFullName(user.fullName || '');
      setPhone(user.phone || '');
      setAddrRecipient(user.fullName || '');
      setAddrPhone(user.phone || '+250');
      loadAccountData();
    }
  }, [user]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    try {
      await signInWithEmail(loginEmail, loginPassword);
    } catch (err: any) {
      notify('error', err.message || 'Sign in failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    try {
      const res = await registerWithEmail({
        fullName: regName,
        email: regEmail,
        phone: regPhone,
        password: regPassword,
      });
      if (res.verificationPreviewCode) {
        setVerificationPreviewCode(res.verificationPreviewCode);
        setVerifyTokenInput(res.verificationPreviewCode);
      }
    } catch (err: any) {
      notify('error', err.message || 'Registration failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    try {
      const res = await apiRequest<{
        sent: boolean;
        resetPreviewCode?: string;
        message: string;
      }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: forgotEmail }),
      });
      if (res.resetPreviewCode) {
        setResetPreviewCode(res.resetPreviewCode);
        setResetToken(res.resetPreviewCode);
      }
      setAuthView('reset');
      notify('info', res.message);
    } catch (err: any) {
      notify('error', err.message || 'Unable to send reset request.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    try {
      await apiRequest('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token: resetToken, newPassword }),
      });
      setResetToken('');
      setNewPassword('');
      setResetPreviewCode('');
      setAuthView('login');
      notify('success', 'Password updated. Please sign in with your new password.');
    } catch (err: any) {
      notify('error', err.message || 'Password reset failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSendVerification = async () => {
    setVerifyingEmail(true);
    try {
      const res = await apiRequest<{
        sent: boolean;
        verificationPreviewCode?: string;
      }>('/api/auth/send-verification', { method: 'POST' });
      if (res.verificationPreviewCode) {
        setVerificationPreviewCode(res.verificationPreviewCode);
        setVerifyTokenInput(res.verificationPreviewCode);
      }
      notify('info', 'Verification code dispatched.');
    } catch (err: any) {
      notify('error', err.message || 'Unable to send verification code.');
    } finally {
      setVerifyingEmail(false);
    }
  };

  const handleVerifyEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setVerifyingEmail(true);
    try {
      await apiRequest('/api/auth/verify-email', {
        method: 'POST',
        body: JSON.stringify({ token: verifyTokenInput }),
      });
      setVerifyTokenInput('');
      setVerificationPreviewCode('');
      await refreshUser();
      notify('success', 'Email address verified.');
    } catch (err: any) {
      notify('error', err.message || 'Invalid or expired verification code.');
    } finally {
      setVerifyingEmail(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setAuthBusy(true);
    try {
      await signInWithGoogle();
    } catch (err: any) {
      notify('error', err.message || 'Google sign-in was cancelled.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await apiRequest('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({ fullName, phone }),
      });
      await refreshUser();
      notify('success', 'Profile details updated.');
    } catch (err: any) {
      notify('error', err.message || 'Failed to save profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/account/addresses', {
        method: 'POST',
        body: JSON.stringify({
          label: addrLabel,
          recipientName: addrRecipient,
          phone: addrPhone,
          province: addrProvince,
          district: addrDistrict,
          sector: addrSector,
          cell: addrCell,
          village: addrVillage,
          streetAddress: addrStreet,
          isDefault: addrDefault,
        }),
      });
      setAddrSector('');
      setAddrCell('');
      setAddrVillage('');
      setAddrStreet('');
      notify('success', 'Delivery address saved.');
      await loadAccountData();
    } catch (err: any) {
      notify('error', err.message || 'Could not save address.');
    }
  };

  const handleSetDefaultAddress = async (id: number) => {
    try {
      await apiRequest(`/api/account/addresses/${id}/default`, {
        method: 'PATCH',
      });
      await loadAccountData();
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const handleDeleteAddress = async (id: number) => {
    try {
      await apiRequest(`/api/account/addresses/${id}`, { method: 'DELETE' });
      await loadAccountData();
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  if (authLoading) {
    return (
      <main className="max-w-[960px] mx-auto px-5 sm:px-8 py-24 text-center text-sm text-neutral-500">
        Verifying client session...
      </main>
    );
  }

  if (!user) {
    return (
      <main className="max-w-[520px] mx-auto px-5 sm:px-8 py-16">
        <div className="bg-white border border-neutral-200 rounded-2xl p-8 sm:p-10 space-y-6">
          <div className="space-y-3 text-center">
            <img
              src="/assets/aistudio/Silver_1000HILLS_Online_Store_Logo_ed0fe5aa.png"
              alt="1000HILLS"
              className="h-14 w-auto rounded-lg bg-[#080808] p-1.5 mx-auto object-contain"
            />
            <p className="text-xs font-mono tracking-[0.2em] uppercase text-neutral-500">
              1000HILLS Client Portal
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#080808]">
              {authView === 'login'
                ? 'Sign In'
                : authView === 'register'
                  ? 'Create Account'
                  : authView === 'forgot'
                    ? 'Forgot Password'
                    : 'Reset Password'}
            </h1>
          </div>

          {(authView === 'login' || authView === 'register') && (
            <>
              <button
                type="button"
                disabled={authBusy}
                onClick={handleGoogleSignIn}
                className="w-full py-3.5 px-4 rounded-lg border border-neutral-300 bg-white text-[#080808] text-sm font-medium hover:border-[#080808] transition-colors flex items-center justify-center gap-2.5"
              >
                <span>Continue with Google</span>
              </button>

              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-neutral-200" />
                <span className="shrink mx-4 text-xs text-neutral-400">or with email</span>
                <div className="flex-grow border-t border-neutral-200" />
              </div>

              <div className="flex p-1 bg-[#F5F5F5] rounded-lg border border-neutral-200">
                <button
                  type="button"
                  onClick={() => setAuthView('login')}
                  className={`flex-1 py-2 text-xs font-medium rounded-md transition-colors ${
                    authView === 'login'
                      ? 'bg-[#080808] text-white'
                      : 'text-neutral-600 hover:text-[#080808]'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => setAuthView('register')}
                  className={`flex-1 py-2 text-xs font-medium rounded-md transition-colors ${
                    authView === 'register'
                      ? 'bg-[#080808] text-white'
                      : 'text-neutral-600 hover:text-[#080808]'
                  }`}
                >
                  Register
                </button>
              </div>
            </>
          )}

          {authView === 'login' && (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-neutral-600 mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="client@domain.com"
                  className="w-full px-4 py-3 text-sm bg-[#F5F5F5] border border-neutral-200 rounded-lg focus:outline-none focus:bg-white focus:border-[#080808]"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-medium text-neutral-600">
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => setAuthView('forgot')}
                    className="text-xs text-neutral-500 hover:text-[#080808] underline"
                  >
                    Forgot password?
                  </button>
                </div>
                <input
                  type="password"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-4 py-3 text-sm bg-[#F5F5F5] border border-neutral-200 rounded-lg focus:outline-none focus:bg-white focus:border-[#080808]"
                />
              </div>
              <button
                type="submit"
                disabled={authBusy}
                className="w-full py-3.5 rounded-lg bg-[#080808] text-white text-sm font-medium hover:bg-[#252525] transition-colors"
              >
                {authBusy ? 'Signing In...' : 'Sign In'}
              </button>
            </form>
          )}

          {authView === 'register' && (
            <form onSubmit={handleRegister} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-neutral-600 mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                  placeholder="Aline Mukamana"
                  className="w-full px-4 py-3 text-sm bg-[#F5F5F5] border border-neutral-200 rounded-lg focus:outline-none focus:bg-white focus:border-[#080808]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-600 mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                  placeholder="aline@domain.com"
                  className="w-full px-4 py-3 text-sm bg-[#F5F5F5] border border-neutral-200 rounded-lg focus:outline-none focus:bg-white focus:border-[#080808]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-600 mb-1">
                  Rwanda Phone Number (+250)
                </label>
                <input
                  type="tel"
                  required
                  value={regPhone}
                  onChange={(e) => setRegPhone(e.target.value)}
                  placeholder="+250788123456"
                  className="w-full px-4 py-3 text-sm bg-[#F5F5F5] border border-neutral-200 rounded-lg focus:outline-none focus:bg-white focus:border-[#080808]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-600 mb-1">
                  Password (8+ characters)
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  placeholder="Create a strong password"
                  className="w-full px-4 py-3 text-sm bg-[#F5F5F5] border border-neutral-200 rounded-lg focus:outline-none focus:bg-white focus:border-[#080808]"
                />
              </div>
              <button
                type="submit"
                disabled={authBusy}
                className="w-full py-3.5 rounded-lg bg-[#080808] text-white text-sm font-medium hover:bg-[#252525] transition-colors"
              >
                {authBusy ? 'Creating Account...' : 'Create Account'}
              </button>
            </form>
          )}

          {authView === 'forgot' && (
            <form onSubmit={handleForgotPassword} className="space-y-4">
              <p className="text-xs text-neutral-600 leading-relaxed">
                Enter your registered email address to request a single-use password reset token.
              </p>
              <input
                type="email"
                required
                value={forgotEmail}
                onChange={(e) => setForgotEmail(e.target.value)}
                placeholder="client@domain.com"
                className="w-full px-4 py-3 text-sm bg-[#F5F5F5] border border-neutral-200 rounded-lg"
              />
              <button
                type="submit"
                disabled={authBusy}
                className="w-full py-3.5 rounded-lg bg-[#080808] text-white text-sm font-medium"
              >
                {authBusy ? 'Issuing Token...' : 'Send Reset Token'}
              </button>
              <button
                type="button"
                onClick={() => setAuthView('login')}
                className="w-full py-2 text-xs text-neutral-600 hover:text-[#080808] underline"
              >
                Back to Sign In
              </button>
            </form>
          )}

          {authView === 'reset' && (
            <form onSubmit={handleResetPassword} className="space-y-4">
              {resetPreviewCode && (
                <div className="p-3 rounded-lg bg-[#F5F5F5] border border-neutral-200 text-xs text-neutral-700">
                  Preview token (configure RESEND_API_KEY in production):{' '}
                  <strong className="font-mono break-all">{resetPreviewCode}</strong>
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-neutral-600 mb-1">
                  Reset Token
                </label>
                <input
                  type="text"
                  required
                  value={resetToken}
                  onChange={(e) => setResetToken(e.target.value)}
                  placeholder="Paste reset token"
                  className="w-full px-4 py-3 text-xs font-mono bg-[#F5F5F5] border border-neutral-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-600 mb-1">
                  New Password (8+ characters)
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Enter new password"
                  className="w-full px-4 py-3 text-sm bg-[#F5F5F5] border border-neutral-200 rounded-lg"
                />
              </div>
              <button
                type="submit"
                disabled={authBusy}
                className="w-full py-3.5 rounded-lg bg-[#080808] text-white text-sm font-medium"
              >
                {authBusy ? 'Updating Password...' : 'Update Password'}
              </button>
              <button
                type="button"
                onClick={() => setAuthView('login')}
                className="w-full py-2 text-xs text-neutral-600 hover:text-[#080808] underline"
              >
                Back to Sign In
              </button>
            </form>
          )}
        </div>
      </main>
    );
  }

  return (
    <main className="max-w-[1320px] mx-auto px-5 sm:px-8 py-12">
      <div className="border-b border-neutral-200 pb-8 mb-8 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-mono tracking-[0.2em] uppercase text-neutral-500 mb-1">
            Client Account · {user.email}
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-display text-4xl font-semibold text-[#080808]">
              {user.fullName || 'Welcome'}
            </h1>
            {user.emailVerified && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Verified</span>
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {user.role === 'admin' && (
            <button
              type="button"
              onClick={() => navigate({ name: 'admin' })}
              className="px-4 py-2.5 rounded-lg bg-[#080808] text-white text-xs font-medium hover:bg-[#252525]"
            >
              Open Admin Console
            </button>
          )}
          <button
            type="button"
            onClick={logout}
            className="px-4 py-2.5 rounded-lg border border-neutral-300 text-xs font-medium text-[#080808] hover:border-[#080808] inline-flex items-center gap-2"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {/* Email Verification Notice */}
      {!user.emailVerified && (
        <div className="mb-8 p-5 rounded-2xl bg-[#F5F5F5] border border-[#BFC3C7] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Mail className="w-5 h-5 text-[#080808] shrink-0 mt-0.5" />
            <div className="text-xs space-y-1">
              <p className="font-semibold text-[#080808]">
                Verify your email address ({user.email})
              </p>
              <p className="text-neutral-600">
                Request a verification token or paste the code sent to your inbox.
                {verificationPreviewCode && (
                  <span className="block font-mono mt-1 text-[#080808]">
                    Preview code: {verificationPreviewCode}
                  </span>
                )}
              </p>
            </div>
          </div>

          <form onSubmit={handleVerifyEmail} className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={verifyingEmail}
              onClick={handleSendVerification}
              className="px-3.5 py-2 rounded-lg border border-neutral-300 bg-white text-xs font-medium hover:border-[#080808]"
            >
              Send Code
            </button>
            <input
              type="text"
              required
              value={verifyTokenInput}
              onChange={(e) => setVerifyTokenInput(e.target.value)}
              placeholder="Verification token"
              className="px-3 py-2 text-xs font-mono bg-white border border-neutral-300 rounded-lg w-44"
            />
            <button
              type="submit"
              disabled={verifyingEmail}
              className="px-4 py-2 rounded-lg bg-[#080808] text-white text-xs font-medium"
            >
              Verify
            </button>
          </form>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 mb-10">
        {[
          { id: 'orders' as const, label: `Orders (${orders.length})` },
          { id: 'profile' as const, label: 'Profile' },
          { id: 'addresses' as const, label: `Saved Addresses (${addresses.length})` },
          { id: 'wishlist' as const, label: `Wishlist (${wishlist.length})` },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`px-4 py-2.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              tab === item.id
                ? 'bg-[#080808] text-white'
                : 'bg-[#F5F5F5] text-neutral-600 hover:text-[#080808]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {loadingData ? (
        <div className="py-16 text-center text-sm text-neutral-500">
          Loading account records...
        </div>
      ) : (
        <>
          {tab === 'orders' && (
            <div className="space-y-4">
              {orders.length === 0 ? (
                <div className="p-12 rounded-2xl bg-[#F5F5F5] border border-neutral-200 text-center space-y-4">
                  <Package className="w-7 h-7 mx-auto text-neutral-400" />
                  <h2 className="font-display text-2xl font-semibold text-[#080808]">
                    No orders yet
                  </h2>
                  <p className="text-sm text-neutral-600">
                    Your confirmed orders and real-time courier updates will appear here.
                  </p>
                  <button
                    type="button"
                    onClick={() => navigate({ name: 'shop' })}
                    className="px-6 py-3 rounded-lg bg-[#080808] text-white text-xs font-medium"
                  >
                    Browse Store
                  </button>
                </div>
              ) : (
                orders.map((ord) => (
                  <div
                    key={ord.id}
                    className="p-6 rounded-xl border border-neutral-200 bg-white flex flex-col md:flex-row md:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-neutral-500">
                        <span className="text-[#080808] font-semibold">
                          {ord.orderNumber}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{new Date(ord.createdAt).toLocaleDateString()}</span>
                        <span aria-hidden="true">·</span>
                        <span className="uppercase">Payment: {ord.paymentStatus}</span>
                        <span aria-hidden="true">·</span>
                        <span className="uppercase">
                          Status: {ord.deliveryStatus.replace(/_/g, ' ')}
                        </span>
                      </div>
                      <p className="text-sm text-neutral-700">
                        {ord.items.map((i) => `${i.quantity}× ${i.productName}`).join(', ')}
                      </p>
                    </div>
                    <div className="flex items-center gap-4 shrink-0">
                      <span className="text-sm font-semibold text-[#080808] tabular-nums">
                        {formatMoney(ord.totalRwf, currency)}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          navigate({ name: 'track', orderNumber: ord.orderNumber })
                        }
                        className="px-4 py-2 rounded-lg border border-[#080808] text-xs font-medium hover:bg-[#080808] hover:text-white transition-colors"
                      >
                        Track
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'profile' && (
            <form
              onSubmit={handleSaveProfile}
              className="max-w-lg bg-white border border-neutral-200 rounded-2xl p-7 space-y-5"
            >
              <div className="flex items-center gap-3 pb-4 border-b border-neutral-200">
                <User className="w-5 h-5 text-[#080808]" />
                <h2 className="font-display text-2xl font-semibold text-[#080808]">
                  Profile Details
                </h2>
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-600 mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  disabled
                  value={user.email}
                  className="w-full px-4 py-3 text-sm bg-[#F5F5F5] border border-neutral-200 rounded-lg text-neutral-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-600 mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-4 py-3 text-sm bg-[#F5F5F5] border border-neutral-200 rounded-lg focus:outline-none focus:bg-white focus:border-[#080808]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-600 mb-1">
                  Rwanda Phone Number (+250)
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full px-4 py-3 text-sm bg-[#F5F5F5] border border-neutral-200 rounded-lg focus:outline-none focus:bg-white focus:border-[#080808]"
                />
              </div>
              <button
                type="submit"
                disabled={savingProfile}
                className="px-6 py-3 rounded-lg bg-[#080808] text-white text-xs font-medium hover:bg-[#252525]"
              >
                {savingProfile ? 'Saving...' : 'Save Changes'}
              </button>
            </form>
          )}

          {tab === 'addresses' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
              <div className="lg:col-span-7 space-y-4">
                {addresses.length === 0 ? (
                  <div className="p-10 rounded-2xl bg-[#F5F5F5] border border-neutral-200 text-center text-sm text-neutral-500">
                    No saved Rwanda delivery addresses yet.
                  </div>
                ) : (
                  addresses.map((addr) => (
                    <div
                      key={addr.id}
                      className="p-5 rounded-xl border border-neutral-200 bg-white flex items-start justify-between gap-4"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 text-xs">
                          <MapPin className="w-3.5 h-3.5" />
                          <span className="font-semibold text-[#080808]">
                            {addr.label}
                          </span>
                          {addr.isDefault && (
                            <span className="text-neutral-500">· Default</span>
                          )}
                        </div>
                        <p className="text-sm font-medium text-[#080808]">
                          {addr.recipientName} · {addr.phone}
                        </p>
                        <p className="text-xs text-neutral-600">
                          {[
                            addr.streetAddress,
                            addr.village,
                            addr.cell,
                            addr.sector,
                            addr.district,
                            addr.province,
                          ]
                            .filter(Boolean)
                            .join(', ')}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {!addr.isDefault && (
                          <button
                            type="button"
                            onClick={() => handleSetDefaultAddress(addr.id)}
                            className="text-xs underline text-neutral-600 hover:text-[#080808]"
                          >
                            Set Default
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDeleteAddress(addr.id)}
                          aria-label="Delete address"
                          className="p-2 text-neutral-400 hover:text-[#080808]"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <form
                onSubmit={handleAddAddress}
                className="lg:col-span-5 bg-[#F5F5F5] border border-neutral-200 rounded-2xl p-6 space-y-3.5"
              >
                <h2 className="font-display text-2xl font-semibold text-[#080808] flex items-center gap-2">
                  <Plus className="w-4 h-4" />
                  <span>Add Delivery Address</span>
                </h2>
                <input
                  type="text"
                  required
                  value={addrLabel}
                  onChange={(e) => setAddrLabel(e.target.value)}
                  placeholder="Label (Home, Office)"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-neutral-200 rounded-lg"
                />
                <input
                  type="text"
                  required
                  value={addrRecipient}
                  onChange={(e) => setAddrRecipient(e.target.value)}
                  placeholder="Recipient Full Name"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-neutral-200 rounded-lg"
                />
                <input
                  type="tel"
                  required
                  value={addrPhone}
                  onChange={(e) => setAddrPhone(e.target.value)}
                  placeholder="+250788123456"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-neutral-200 rounded-lg"
                />
                <div className="grid grid-cols-2 gap-3">
                  <select
                    value={addrProvince}
                    onChange={(e) => setAddrProvince(e.target.value)}
                    className="px-3 py-2.5 text-sm bg-white border border-neutral-200 rounded-lg"
                  >
                    <option value="Kigali City">Kigali City</option>
                    <option value="Northern Province">Northern Province</option>
                    <option value="Southern Province">Southern Province</option>
                    <option value="Eastern Province">Eastern Province</option>
                    <option value="Western Province">Western Province</option>
                  </select>
                  <input
                    type="text"
                    required
                    value={addrDistrict}
                    onChange={(e) => setAddrDistrict(e.target.value)}
                    placeholder="District (e.g. Gasabo)"
                    className="px-3.5 py-2.5 text-sm bg-white border border-neutral-200 rounded-lg"
                  />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="text"
                    required
                    value={addrSector}
                    onChange={(e) => setAddrSector(e.target.value)}
                    placeholder="Sector"
                    className="px-3 py-2.5 text-xs bg-white border border-neutral-200 rounded-lg"
                  />
                  <input
                    type="text"
                    required
                    value={addrCell}
                    onChange={(e) => setAddrCell(e.target.value)}
                    placeholder="Cell"
                    className="px-3 py-2.5 text-xs bg-white border border-neutral-200 rounded-lg"
                  />
                  <input
                    type="text"
                    required
                    value={addrVillage}
                    onChange={(e) => setAddrVillage(e.target.value)}
                    placeholder="Village"
                    className="px-3 py-2.5 text-xs bg-white border border-neutral-200 rounded-lg"
                  />
                </div>
                <input
                  type="text"
                  required
                  value={addrStreet}
                  onChange={(e) => setAddrStreet(e.target.value)}
                  placeholder="Detailed Street Address / House No."
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-neutral-200 rounded-lg"
                />
                <label className="flex items-center gap-2 text-xs text-neutral-700">
                  <input
                    type="checkbox"
                    checked={addrDefault}
                    onChange={(e) => setAddrDefault(e.target.checked)}
                    className="accent-[#080808]"
                  />
                  <span>Set as default delivery address</span>
                </label>
                <button
                  type="submit"
                  className="w-full py-3 rounded-lg bg-[#080808] text-white text-xs font-medium"
                >
                  Save Address
                </button>
              </form>
            </div>
          )}

          {tab === 'wishlist' && (
            <div>
              {wishlist.length === 0 ? (
                <div className="p-12 rounded-2xl bg-[#F5F5F5] border border-neutral-200 text-center space-y-4">
                  <h2 className="font-display text-2xl font-semibold text-[#080808]">
                    No saved items
                  </h2>
                  <p className="text-sm text-neutral-600">
                    Click the heart icon on any product to save it to your wishlist.
                  </p>
                  <button
                    type="button"
                    onClick={() => navigate({ name: 'shop' })}
                    className="px-6 py-3 rounded-lg bg-[#080808] text-white text-xs font-medium"
                  >
                    Explore Marketplace
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8">
                  {wishlist.map((product) => (
                    <ProductCard key={product.id} product={product} />
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </main>
  );
};
