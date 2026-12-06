import React from 'react';
import { X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { StoreProvider, useStore } from './context/StoreContext';
import { Navbar } from './components/Navbar';
import { CartDrawer } from './components/CartDrawer';
import { CompareModal } from './components/CompareModal';
import { Footer } from './components/Footer';
import { HomePage } from './pages/HomePage';
import { ShopPage } from './pages/ShopPage';
import { ProductDetailPage } from './pages/ProductDetailPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { TrackOrderPage } from './pages/TrackOrderPage';
import { AccountPage } from './pages/AccountPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';

const ToastContainer: React.FC = () => {
  const { toasts, dismissToast } = useStore();
  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.2 }}
            className={`pointer-events-auto px-4 py-3 rounded-xl border text-xs font-medium flex items-center justify-between gap-3 shadow-lg ${
              t.type === 'error'
                ? 'bg-[#080808] text-white border-red-400'
                : 'bg-[#080808] text-white border-[#252525]'
            }`}
          >
            <span>{t.text}</span>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              aria-label="Dismiss notification"
              className="text-neutral-400 hover:text-white shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
};

const MainRouter: React.FC = () => {
  const { route, navigate } = useStore();

  return (
    <div className="min-h-screen flex flex-col bg-white text-[#080808]">
      <Navbar />
      <CartDrawer />
      <CompareModal />
      <ToastContainer />

      <div className="flex-1">
        {route.name === 'home' && <HomePage />}
        {route.name === 'shop' && <ShopPage />}
        {route.name === 'product' && <ProductDetailPage slug={route.slug} />}
        {route.name === 'checkout' && <CheckoutPage />}
        {route.name === 'track' && (
          <TrackOrderPage initialOrderNumber={route.orderNumber} />
        )}
        {route.name === 'account' && <AccountPage initialTab={route.tab} />}
        {route.name === 'admin' && <AdminDashboardPage />}
        {route.name === 'not-found' && (
          <main className="max-w-[720px] mx-auto px-5 py-28 text-center space-y-4">
            <h1 className="font-display text-5xl font-semibold">404</h1>
            <p className="text-sm text-neutral-600">
              The requested page could not be found.
            </p>
            <button
              type="button"
              onClick={() => navigate({ name: 'home' })}
              className="px-6 py-3 rounded-lg bg-[#080808] text-white text-xs font-medium"
            >
              Return Home
            </button>
          </main>
        )}
      </div>

      <Footer />
    </div>
  );
};

export default function App() {
  return (
    <StoreProvider>
      <MainRouter />
    </StoreProvider>
  );
}
