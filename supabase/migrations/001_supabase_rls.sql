-- 1000HILLS E-Commerce Platform — Supabase PostgreSQL & Row-Level Security Migration
-- Apply in Supabase SQL Editor if migrating outside Cloud SQL.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Helper function to check admin role
CREATE OR REPLACE FUNCTION public.is_admin(uid uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles ur
    JOIN public.profiles p ON p.id = ur.user_id
    WHERE p.email = auth.jwt() ->> 'email'
      AND ur.role = 'admin'
  );
$$;

-- Enable RLS across sensitive customer and merchant tables
ALTER TABLE IF EXISTS public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.addresses ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.carts ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.cart_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.wishlists ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.wishlist_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.site_settings ENABLE ROW LEVEL SECURITY;

-- Public read access for catalog tables
ALTER TABLE IF EXISTS public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.product_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.reviews ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public catalog read categories" ON public.categories FOR SELECT USING (true);
CREATE POLICY "Public catalog read active products" ON public.products FOR SELECT USING (is_active = true);
CREATE POLICY "Public catalog read product images" ON public.product_images FOR SELECT USING (true);
CREATE POLICY "Public read approved reviews" ON public.reviews FOR SELECT USING (is_approved = true);
CREATE POLICY "Public read site settings" ON public.site_settings FOR SELECT USING (true);

-- Customers may only view/edit their own profile, addresses, wishlists, and orders
CREATE POLICY "Users read own profile" ON public.profiles FOR SELECT USING (email = auth.jwt() ->> 'email' OR public.is_admin(auth.uid()));
CREATE POLICY "Users update own profile" ON public.profiles FOR UPDATE USING (email = auth.jwt() ->> 'email');

CREATE POLICY "Users manage own addresses" ON public.addresses FOR ALL USING (
  user_id IN (SELECT id FROM public.profiles WHERE email = auth.jwt() ->> 'email')
);

CREATE POLICY "Users view own orders" ON public.orders FOR SELECT USING (
  customer_email = auth.jwt() ->> 'email' OR public.is_admin(auth.uid())
);

-- Prevent customers from self-assigning admin roles
CREATE POLICY "Only admins manage roles" ON public.user_roles FOR ALL USING (public.is_admin(auth.uid()));
CREATE POLICY "Only admins manage payments" ON public.payments FOR SELECT USING (public.is_admin(auth.uid()));
