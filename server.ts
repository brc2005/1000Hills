import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express, { NextFunction, Request, Response } from 'express';
import rateLimit from 'express-rate-limit';
import multer from 'multer';
import { createServer as createViteServer } from 'vite';
import { z } from 'zod';
import {
  addToCart,
  claimAdminCredential,
  createAddress,
  createCategory,
  createCoupon,
  createOrderFromItems,
  createPaymentRecord,
  createProduct,
  createReview,
  createUserAuthToken,
  deleteAddress,
  deleteCategory,
  deleteCoupon,
  deleteProduct,
  deleteReview,
  finalizePaymentVerification,
  findUserByEmail,
  getAdminCredentialRecord,
  getAdminDashboardStats,
  getCartItems,
  getOrderById,
  getOrderByNumber,
  getPaymentByTxRef,
  getProductBySlugOrId,
  getSiteSettingsMap,
  listAllCustomersAdmin,
  listAllOrdersAdmin,
  listAllReviewsAdmin,
  listCategories,
  listCouponsAdmin,
  listNotificationsAdmin,
  listPaymentsAdmin,
  listProducts,
  listPublicHighlightsReviews,
  listUserAddresses,
  listUserOrders,
  listUserWishlist,
  mergeGuestCartToUser,
  promoteUserToAdmin,
  registerPasswordUser,
  removeCartItem,
  resetPasswordWithToken,
  setDefaultAddress,
  subscribeNewsletter,
  toggleWishlistItem,
  updateCartItemQuantity,
  updateCategory,
  updateCoupon,
  updateOrderDeliveryStatus,
  updateProduct,
  updateReviewApproval,
  updateSiteSettingsMap,
  updateUserProfile,
  validateCoupon,
  verifyEmailWithToken,
} from './src/db/queries.ts';
import { dispatchNotification } from './src/lib/notifications.ts';
import {
  flutterwaveProvider,
  generateTxRef,
  getGatewayConfig,
  isLiveFlutterwaveConfigured,
  normalizeRwandaPhone,
  RwandaPaymentMethod,
  verifyFlutterwaveWebhookSignature,
} from './src/lib/payments.ts';
import {
  hashPassword,
  safeTimingEqual,
  signSessionToken,
  verifyPassword,
} from './src/lib/security.ts';
import {
  AuthRequest,
  requireAdmin,
  requireAuth,
  resolveOptionalAuth,
} from './src/middleware/auth.ts';

dotenv.config();

const app = express();
app.set('trust proxy', 1);

const PORT = Number(process.env.PORT) || 3000;
const ROOT_DIR = process.cwd();
const UPLOADS_DIR = path.resolve(ROOT_DIR, 'public', 'uploads');
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

// Security headers
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

app.use(express.json({ limit: '2mb' }));

// Rate limiting
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 500,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Please wait a moment and try again.' },
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 50,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts. Please wait 15 minutes.' },
});

const paymentLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many payment requests. Please wait a moment.' },
});

app.use('/api', apiLimiter);
app.use('/api/auth', authLimiter);
app.use('/api/payments', paymentLimiter);

app.use('/uploads', express.static(UPLOADS_DIR));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    if (allowed.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only JPEG, PNG, and WebP images up to 5MB are supported.'));
    }
  },
});

app.use('/api', resolveOptionalAuth);

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', brand: '1000HILLS' });
});

app.get('/api/settings', async (_req, res) => {
  try {
    const settings = await getSiteSettingsMap();
    return res.json({ settings });
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

// Monochrome SVG studio plates for multi-category sample products
app.get('/api/plate/:slug', (req, res) => {
  const slug = String(req.params.slug || '').replace(/[^a-z0-9.-]/gi, '');
  const plates: Record<
    string,
    { code: string; title: string; subtitle: string; svgBody: string }
  > = {
    'muhabura-folio.svg': {
      code: '1KH-LTH-006',
      title: 'MUHABURA FOLIO',
      subtitle: 'PEBBLED CALFSKIN · 36 × 26 CM',
      svgBody: `
        <rect x="210" y="155" width="380" height="270" rx="6" fill="#080808"/>
        <rect x="226" y="171" width="348" height="238" rx="3" fill="none" stroke="#BFC3C7" stroke-width="1"/>
        <path d="M210 215 L400 285 L590 215" fill="none" stroke="#FFFFFF" stroke-width="1.5"/>
        <rect x="382" y="274" width="36" height="16" rx="2" fill="#BFC3C7"/>
      `,
    },
    'volcanoes-monolith.svg': {
      code: '1KH-OBJ-007',
      title: 'VOLCANOES MONOLITH',
      subtitle: 'CARVED BASALT · 24 × 6 CM',
      svgBody: `
        <polygon points="160,360 640,360 660,315 180,315" fill="#080808"/>
        <polygon points="180,315 660,315 640,280 200,280" fill="#252525"/>
        <rect x="230" y="294" width="370" height="8" rx="4" fill="#BFC3C7"/>
        <line x1="260" y1="245" x2="520" y2="298" stroke="#080808" stroke-width="2.5"/>
      `,
    },
    'nyarugenge-trouser.svg': {
      code: '1KH-OUT-008',
      title: 'NYARUGENGE TROUSER',
      subtitle: 'TROPICAL WOOL · DOUBLE PLEAT',
      svgBody: `
        <path d="M285 110 L515 110 L545 480 L435 480 L400 250 L365 480 L255 480 Z" fill="#080808"/>
        <rect x="285" y="110" width="230" height="26" fill="#252525"/>
        <line x1="340" y1="136" x2="335" y2="230" stroke="#BFC3C7" stroke-width="1.5"/>
        <line x1="460" y1="136" x2="465" y2="230" stroke="#BFC3C7" stroke-width="1.5"/>
      `,
    },
    'studio-headphones.svg': {
      code: '1KH-ELC-009',
      title: 'KIGALI STUDIO ANC',
      subtitle: 'HYBRID NOISE CANCELLING · 45H',
      svgBody: `
        <path d="M265 300 C265 170 535 170 535 300" fill="none" stroke="#080808" stroke-width="22" stroke-linecap="round"/>
        <path d="M265 300 C265 170 535 170 535 300" fill="none" stroke="#BFC3C7" stroke-width="4"/>
        <rect x="225" y="275" width="58" height="125" rx="28" fill="#080808" stroke="#BFC3C7" stroke-width="2"/>
        <rect x="517" y="275" width="58" height="125" rx="28" fill="#080808" stroke="#BFC3C7" stroke-width="2"/>
      `,
    },
    'nyanza-derby.svg': {
      code: '1KH-SHO-010',
      title: 'NYANZA DERBY',
      subtitle: 'FULL-GRAIN CALFSKIN · STORM WELT',
      svgBody: `
        <path d="M190 365 C220 270 300 235 385 260 L545 320 C595 335 615 370 595 395 L185 395 Z" fill="#080808"/>
        <rect x="185" y="395" width="415" height="22" rx="3" fill="#252525"/>
        <line x1="355" y1="265" x2="420" y2="305" stroke="#BFC3C7" stroke-width="2"/>
      `,
    },
    'botanical-serum.svg': {
      code: '1KH-BTY-011',
      title: 'MORINGA SERUM',
      subtitle: 'COLD-PRESSED HIGHLAND OIL · 50 ML',
      svgBody: `
        <rect x="335" y="210" width="130" height="210" rx="14" fill="#080808"/>
        <rect x="368" y="160" width="64" height="50" rx="4" fill="#252525"/>
        <rect x="385" y="120" width="30" height="42" rx="12" fill="#080808"/>
        <rect x="355" y="265" width="90" height="100" fill="#FFFFFF"/>
        <line x1="370" y1="295" x2="430" y2="295" stroke="#080808" stroke-width="2"/>
        <line x1="370" y1="315" x2="420" y2="315" stroke="#BFC3C7" stroke-width="2"/>
      `,
    },
    'gan-charger.svg': {
      code: '1KH-PHN-012',
      title: '65W GAN FAST KIT',
      subtitle: 'DUAL USB-C PD 3.0 · RWANDA PLUG',
      svgBody: `
        <rect x="290" y="185" width="150" height="190" rx="16" fill="#080808"/>
        <rect x="440" y="245" width="70" height="70" rx="6" fill="#252525"/>
        <rect x="328" y="235" width="42" height="14" rx="7" fill="#BFC3C7"/>
        <rect x="328" y="268" width="42" height="14" rx="7" fill="#BFC3C7"/>
        <circle cx="349" cy="318" r="5" fill="#FFFFFF"/>
      `,
    },
    'mobility-mat.svg': {
      code: '1KH-SPT-013',
      title: 'PRO GRIP MAT',
      subtitle: '5MM NATURAL RUBBER · 185 × 68 CM',
      svgBody: `
        <rect x="195" y="220" width="410" height="155" rx="10" fill="#080808"/>
        <ellipse cx="220" cy="297" rx="34" ry="77" fill="#252525" stroke="#BFC3C7" stroke-width="2"/>
        <ellipse cx="220" cy="297" rx="14" ry="34" fill="#080808"/>
        <line x1="290" y1="297" x2="560" y2="297" stroke="#BFC3C7" stroke-width="1.5"/>
      `,
    },
    'pro-workstation.svg': {
      code: '1KH-CMP-014',
      title: 'KIGALI PRO 14',
      subtitle: '16GB RAM · 512GB NVME · 120HZ',
      svgBody: `
        <rect x="210" y="145" width="380" height="235" rx="10" fill="#080808" stroke="#BFC3C7" stroke-width="2"/>
        <rect x="228" y="163" width="344" height="199" fill="#181818"/>
        <polygon points="175,385 625,385 655,415 145,415" fill="#252525"/>
        <rect x="355" y="392" width="90" height="8" rx="4" fill="#BFC3C7"/>
      `,
    },
    'precision-kettle.svg': {
      code: '1KH-KIT-015',
      title: 'BOURBON KETTLE',
      subtitle: 'PID GOOSENECK · 900 ML · 1200W',
      svgBody: `
        <path d="M295 200 L445 200 L465 375 L275 375 Z" fill="#080808"/>
        <path d="M282 325 C215 320 205 225 180 205" fill="none" stroke="#080808" stroke-width="14" stroke-linecap="round"/>
        <path d="M452 225 C515 225 515 335 462 340" fill="none" stroke="#252525" stroke-width="16" stroke-linecap="round"/>
        <rect x="255" y="378" width="230" height="24" rx="4" fill="#252525"/>
        <circle cx="370" cy="390" r="5" fill="#BFC3C7"/>
      `,
    },
  };

  const plate = plates[slug] || {
    code: '1KH-STORE',
    title: '1000HILLS',
    subtitle: 'SHOP SMART • LIVE BETTER',
    svgBody: `<rect x="260" y="160" width="280" height="280" fill="#080808"/><circle cx="400" cy="300" r="70" fill="none" stroke="#BFC3C7" stroke-width="2"/>`,
  };

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600" width="800" height="600">
  <rect width="800" height="600" fill="#F5F5F5"/>
  <rect x="32" y="32" width="736" height="536" fill="none" stroke="#BFC3C7" stroke-width="1"/>
  <text x="56" y="74" font-family="monospace" font-size="12" letter-spacing="3" fill="#252525">${plate.code}</text>
  <text x="744" y="74" text-anchor="end" font-family="monospace" font-size="12" letter-spacing="3" fill="#252525">1000HILLS RWANDA</text>
  ${plate.svgBody}
  <text x="400" y="528" text-anchor="middle" font-family="sans-serif" font-weight="600" font-size="15" letter-spacing="5" fill="#080808">${plate.title}</text>
  <text x="400" y="550" text-anchor="middle" font-family="monospace" font-size="11" letter-spacing="2" fill="#252525">${plate.subtitle}</text>
</svg>`;

  res.setHeader('Content-Type', 'image/svg+xml');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.send(svg);
});

// ========================
// AUTHENTICATION ROUTES
// ========================

const registerSchema = z.object({
  fullName: z.string().min(2).max(120),
  email: z.string().email().max(180),
  phone: z.string().min(8).max(32),
  password: z.string().min(8).max(128),
});

app.post('/api/auth/register', async (req: AuthRequest, res: Response) => {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      return res
        .status(400)
        .json({ error: parsed.error.issues[0]?.message || 'Invalid input.' });
    }
    const phoneCheck = normalizeRwandaPhone(parsed.data.phone);
    if (!phoneCheck.valid) {
      return res.status(400).json({
        error: 'Enter a valid Rwanda mobile number starting with +250 7x (e.g. +250788123456).',
      });
    }
    const existing = await findUserByEmail(parsed.data.email);
    if (existing) {
      return res
        .status(409)
        .json({ error: 'An account with this email already exists.' });
    }
    const passwordHash = hashPassword(parsed.data.password);
    const uid = `local_${crypto.randomUUID()}`;
    const user = await registerPasswordUser({
      uid,
      email: parsed.data.email,
      fullName: parsed.data.fullName,
      phone: phoneCheck.formatted,
      passwordHash,
    });

    const verificationToken = await createUserAuthToken(
      user.id,
      'email_verification',
      60 * 24
    );
    await dispatchNotification({
      userId: user.id,
      type: 'email_verification',
      recipientEmail: user.email,
      subject: 'Verify your 1000HILLS email address',
      message: `Welcome to 1000HILLS. Verify your email with code: ${verificationToken}`,
    });

    if (req.guestSessionId) {
      await mergeGuestCartToUser(req.guestSessionId, user.id);
    }
    const token = signSessionToken({
      userId: user.id,
      uid: user.uid,
      email: user.email,
      role: user.role === 'admin' ? 'admin' : 'customer',
    });

    return res.status(201).json({
      token,
      verificationPreviewCode: process.env.RESEND_API_KEY
        ? undefined
        : verificationToken,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        phone: user.phone,
        role: user.role,
        emailVerified: user.emailVerified,
      },
    });
  } catch (error: any) {
    return res
      .status(500)
      .json({ error: error.message || 'Registration failed.' });
  }
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

app.post('/api/auth/login', async (req: AuthRequest, res: Response) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res
        .status(400)
        .json({ error: 'Please enter a valid email and password.' });
    }
    const user = await findUserByEmail(parsed.data.email);
    if (
      !user ||
      !user.passwordHash ||
      !verifyPassword(parsed.data.password, user.passwordHash)
    ) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
    if (req.guestSessionId) {
      await mergeGuestCartToUser(req.guestSessionId, user.id);
    }
    const token = signSessionToken({
      userId: user.id,
      uid: user.uid,
      email: user.email,
      role: user.role === 'admin' ? 'admin' : 'customer',
    });
    return res.json({
      token,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        phone: user.phone,
        role: user.role,
        emailVerified: user.emailVerified,
      },
    });
  } catch (error: any) {
    return res.status(500).json({ error: error.message || 'Sign in failed.' });
  }
});

app.post('/api/auth/forgot-password', async (req: Request, res: Response) => {
  try {
    const schema = z.object({ email: z.string().email() });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Enter a valid email address.' });
    }
    const user = await findUserByEmail(parsed.data.email);
    if (!user) {
      return res.json({
        sent: true,
        message: 'If that email exists, password reset instructions have been issued.',
      });
    }
    const resetCode = await createUserAuthToken(user.id, 'password_reset', 30);
    await dispatchNotification({
      userId: user.id,
      type: 'password_reset',
      recipientEmail: user.email,
      subject: '1000HILLS Password Reset Request',
      message: `Use reset token ${resetCode} within 30 minutes to update your password.`,
    });
    return res.json({
      sent: true,
      resetPreviewCode: process.env.RESEND_API_KEY ? undefined : resetCode,
      message: 'Password reset instructions generated.',
    });
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

app.post('/api/auth/reset-password', async (req: Request, res: Response) => {
  try {
    const schema = z.object({
      token: z.string().min(10),
      newPassword: z.string().min(8).max(128),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res
        .status(400)
        .json({ error: 'Provide a valid reset token and password (8+ chars).' });
    }
    const updated = await resetPasswordWithToken(
      parsed.data.token,
      hashPassword(parsed.data.newPassword)
    );
    if (!updated) {
      return res.status(400).json({ error: 'Invalid or expired reset token.' });
    }
    return res.json({ reset: true });
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

app.post('/api/auth/send-verification', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const code = await createUserAuthToken(
      req.authUser!.id,
      'email_verification',
      60 * 24
    );
    await dispatchNotification({
      userId: req.authUser!.id,
      type: 'email_verification',
      recipientEmail: req.authUser!.email,
      subject: 'Verify your 1000HILLS email address',
      message: `Your 1000HILLS verification token is: ${code}`,
    });
    return res.json({
      sent: true,
      verificationPreviewCode: process.env.RESEND_API_KEY ? undefined : code,
    });
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

app.post('/api/auth/verify-email', async (req: Request, res: Response) => {
  try {
    const schema = z.object({ token: z.string().min(10) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Verification token is required.' });
    }
    const verifiedUser = await verifyEmailWithToken(parsed.data.token);
    if (!verifiedUser) {
      return res
        .status(400)
        .json({ error: 'Invalid or expired verification token.' });
    }
    return res.json({ verified: true, email: verifiedUser.email });
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

app.post('/api/auth/firebase-sync', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    if (req.guestSessionId && req.authUser) {
      await mergeGuestCartToUser(req.guestSessionId, req.authUser.id);
    }
    return res.json({ user: req.authUser });
  } catch (error: any) {
    return res.status(500).json({ error: error.message || 'Unable to sync account.' });
  }
});

app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res: Response) => {
  return res.json({ user: req.authUser });
});

app.patch('/api/auth/profile', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const schema = z.object({
      fullName: z.string().min(2).max(120),
      phone: z.string().max(32),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid profile details.' });
    }
    let formattedPhone = parsed.data.phone;
    if (formattedPhone.trim()) {
      const check = normalizeRwandaPhone(formattedPhone);
      if (!check.valid) {
        return res.status(400).json({
          error: 'Enter a valid Rwanda mobile number (+2507xxxxxxxx).',
        });
      }
      formattedPhone = check.formatted;
    }
    const updated = await updateUserProfile(req.authUser!.id, {
      fullName: parsed.data.fullName,
      phone: formattedPhone,
    });
    return res.json({
      user: {
        id: updated.id,
        email: updated.email,
        fullName: updated.fullName,
        phone: updated.phone,
        role: updated.role,
        emailVerified: updated.emailVerified,
      },
    });
  } catch (error: any) {
    return res.status(500).json({ error: error.message || 'Failed to update profile.' });
  }
});

app.get('/api/auth/admin-bootstrap', async (_req: Request, res: Response) => {
  try {
    const envPasscodeSet = Boolean(
      process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim()
    );
    const record = await getAdminCredentialRecord();
    return res.json({
      configuredViaEnv: envPasscodeSet,
      claimed: Boolean(record),
    });
  } catch (error: any) {
    return res.status(500).json({ error: error.message || 'Unable to check admin status.' });
  }
});

app.post('/api/auth/admin-claim', async (req: AuthRequest, res: Response) => {
  try {
    if (process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim()) {
      return res.status(403).json({
        error: 'Admin passcode is managed via server environment configuration.',
      });
    }
    const schema = z.object({
      email: z.string().email(),
      passcode: z.string().min(8).max(128),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res
        .status(400)
        .json({ error: 'Provide a valid email and passcode (8+ chars).' });
    }
    const existing = await getAdminCredentialRecord();
    if (existing) {
      return res.status(409).json({ error: 'Admin access has already been claimed.' });
    }
    const passcodeHash = hashPassword(parsed.data.passcode);
    const created = await claimAdminCredential(passcodeHash, parsed.data.email);
    if (!created) {
      return res.status(409).json({ error: 'Admin access has already been claimed.' });
    }

    let user = await findUserByEmail(parsed.data.email);
    if (!user) {
      user = await registerPasswordUser({
        uid: `local_${crypto.randomUUID()}`,
        email: parsed.data.email,
        fullName: '1000HILLS Administrator',
        phone: '+250788000100',
        passwordHash: passcodeHash,
      });
    }
    const adminUser = await promoteUserToAdmin(user.id);
    const token = signSessionToken({
      userId: adminUser.id,
      uid: adminUser.uid,
      email: adminUser.email,
      role: 'admin',
    });

    return res.status(201).json({
      token,
      user: {
        id: adminUser.id,
        email: adminUser.email,
        fullName: adminUser.fullName,
        phone: adminUser.phone,
        role: 'admin',
        emailVerified: true,
      },
    });
  } catch (error: any) {
    return res.status(500).json({ error: error.message || 'Admin setup failed.' });
  }
});

app.post('/api/auth/admin-passcode', async (req: Request, res: Response) => {
  try {
    const schema = z.object({
      email: z.string().email().optional(),
      passcode: z.string().min(1),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Passcode is required.' });
    }

    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    let authorized = false;
    let targetEmail = parsed.data.email?.trim().toLowerCase() || '';

    if (envPasscode) {
      authorized = safeTimingEqual(parsed.data.passcode, envPasscode);
      if (!targetEmail) targetEmail = 'admin@1000hills.rw';
    } else {
      const record = await getAdminCredentialRecord();
      if (!record) {
        return res
          .status(404)
          .json({ error: 'No admin passcode has been claimed yet.' });
      }
      authorized = verifyPassword(parsed.data.passcode, record.passcodeHash);
      if (!targetEmail) targetEmail = record.claimedByEmail;
    }

    if (!authorized) {
      return res.status(401).json({ error: 'Invalid administrator passcode.' });
    }

    let user = await findUserByEmail(targetEmail);
    if (!user) {
      user = await registerPasswordUser({
        uid: `local_${crypto.randomUUID()}`,
        email: targetEmail,
        fullName: '1000HILLS Administrator',
        phone: '+250788000100',
        passwordHash: hashPassword(crypto.randomBytes(16).toString('hex')),
      });
    }
    const adminUser = await promoteUserToAdmin(user.id);
    const token = signSessionToken({
      userId: adminUser.id,
      uid: adminUser.uid,
      email: adminUser.email,
      role: 'admin',
    });

    return res.json({
      token,
      user: {
        id: adminUser.id,
        email: adminUser.email,
        fullName: adminUser.fullName,
        phone: adminUser.phone,
        role: 'admin',
        emailVerified: true,
      },
    });
  } catch (error: any) {
    return res
      .status(500)
      .json({ error: error.message || 'Admin verification failed.' });
  }
});

// ========================
// STOREFRONT CATALOG ROUTES
// ========================

app.get('/api/categories', async (_req: Request, res: Response) => {
  try {
    const items = await listCategories();
    return res.json({ categories: items });
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

app.get('/api/reviews/highlights', async (_req: Request, res: Response) => {
  try {
    const highlights = await listPublicHighlightsReviews(6);
    return res.json({ highlights });
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

app.get('/api/products', async (req: Request, res: Response) => {
  try {
    const search =
      typeof req.query.search === 'string' ? req.query.search : undefined;
    const category =
      typeof req.query.category === 'string' ? req.query.category : undefined;
    const minPrice = req.query.minPrice ? Number(req.query.minPrice) : undefined;
    const maxPrice = req.query.maxPrice ? Number(req.query.maxPrice) : undefined;
    const inStockOnly = req.query.inStock === 'true';
    const sortRaw = typeof req.query.sort === 'string' ? req.query.sort : 'newest';
    const sort = ['newest', 'popular', 'price_asc', 'price_desc'].includes(
      sortRaw
    )
      ? (sortRaw as 'newest' | 'popular' | 'price_asc' | 'price_desc')
      : 'newest';
    const flagRaw = typeof req.query.flag === 'string' ? req.query.flag : undefined;
    const flag =
      flagRaw &&
      ['featured', 'trending', 'bestseller', 'new', 'offer'].includes(flagRaw)
        ? (flagRaw as 'featured' | 'trending' | 'bestseller' | 'new' | 'offer')
        : undefined;
    const page = req.query.page ? Number(req.query.page) : 1;
    const limit = req.query.limit ? Number(req.query.limit) : 12;

    const result = await listProducts({
      search,
      categorySlug: category,
      minPrice: Number.isFinite(minPrice) ? minPrice : undefined,
      maxPrice: Number.isFinite(maxPrice) ? maxPrice : undefined,
      inStockOnly,
      sort,
      flag,
      page: Number.isFinite(page) ? page : 1,
      limit: Number.isFinite(limit) ? limit : 12,
    });
    return res.json(result);
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

app.get('/api/products/:slugOrId', async (req: Request, res: Response) => {
  try {
    const product = await getProductBySlugOrId(String(req.params.slugOrId));
    if (!product) {
      return res.status(404).json({ error: 'Product not found.' });
    }
    return res.json({ product });
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

app.post('/api/products/:id/reviews', async (req: AuthRequest, res: Response) => {
  try {
    const productId = Number(req.params.id);
    if (!Number.isInteger(productId) || productId <= 0) {
      return res.status(400).json({ error: 'Invalid product ID.' });
    }
    const schema = z.object({
      authorName: z.string().min(2).max(80),
      rating: z.number().int().min(1).max(5),
      title: z.string().max(120).optional().default(''),
      comment: z.string().min(5).max(1200),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res
        .status(400)
        .json({ error: parsed.error.issues[0]?.message || 'Invalid review.' });
    }
    const review = await createReview({
      productId,
      userId: req.authUser?.id ?? null,
      authorName: parsed.data.authorName,
      rating: parsed.data.rating,
      title: parsed.data.title,
      comment: parsed.data.comment,
    });
    return res.status(201).json({ review });
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

app.post('/api/coupons/validate', async (req: Request, res: Response) => {
  try {
    const schema = z.object({
      code: z.string().min(2).max(40),
      subtotalRwf: z.number().int().nonnegative(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Enter a valid coupon code.' });
    }
    const result = await validateCoupon(
      parsed.data.code,
      parsed.data.subtotalRwf
    );
    if (!result.valid) {
      return res.status(400).json({ valid: false, error: result.message });
    }
    return res.json({
      valid: true,
      code: result.coupon.code,
      discountType: result.coupon.discountType,
      discountValue: result.coupon.discountValue,
      discountRwf: result.discountRwf,
    });
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

app.post('/api/newsletter', async (req: Request, res: Response) => {
  try {
    const schema = z.object({ email: z.string().email() });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res
        .status(400)
        .json({ error: 'Please enter a valid email address.' });
    }
    await subscribeNewsletter(parsed.data.email);
    return res.status(201).json({ subscribed: true });
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

// ========================
// SHOPPING CART ROUTES
// ========================

function getCartIdentity(req: AuthRequest) {
  if (req.authUser) return { userId: req.authUser.id };
  if (req.guestSessionId) return { guestSessionId: req.guestSessionId };
  return null;
}

app.get('/api/cart', async (req: AuthRequest, res: Response) => {
  try {
    const identity = getCartIdentity(req);
    if (!identity) return res.json({ items: [] });
    const items = await getCartItems(identity);
    return res.json({ items });
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

app.post('/api/cart', async (req: AuthRequest, res: Response) => {
  try {
    const identity = getCartIdentity(req);
    if (!identity) {
      return res.status(400).json({ error: 'Missing cart session identifier.' });
    }
    const schema = z.object({
      productId: z.number().int().positive(),
      quantity: z.number().int().min(1).max(25).default(1),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid cart item.' });
    }
    const items = await addToCart(
      identity,
      parsed.data.productId,
      parsed.data.quantity
    );
    return res.json({ items });
  } catch (error: any) {
    return res.status(400).json({ error: error.message });
  }
});

app.patch('/api/cart/:id', async (req: AuthRequest, res: Response) => {
  try {
    const identity = getCartIdentity(req);
    if (!identity) return res.status(400).json({ error: 'Missing cart session.' });
    const cartItemId = Number(req.params.id);
    const schema = z.object({ quantity: z.number().int().min(0).max(50) });
    const parsed = schema.safeParse(req.body);
    if (!Number.isInteger(cartItemId) || !parsed.success) {
      return res.status(400).json({ error: 'Invalid quantity update.' });
    }
    const items = await updateCartItemQuantity(
      identity,
      cartItemId,
      parsed.data.quantity
    );
    return res.json({ items });
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

app.delete('/api/cart/:id', async (req: AuthRequest, res: Response) => {
  try {
    const identity = getCartIdentity(req);
    if (!identity) return res.status(400).json({ error: 'Missing cart session.' });
    const cartItemId = Number(req.params.id);
    if (!Number.isInteger(cartItemId)) {
      return res.status(400).json({ error: 'Invalid cart item ID.' });
    }
    const items = await removeCartItem(identity, cartItemId);
    return res.json({ items });
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

// ========================
// CUSTOMER ACCOUNT ROUTES
// ========================

app.get('/api/account/orders', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const orders = await listUserOrders(req.authUser!.id);
    return res.json({ orders });
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

app.get('/api/account/addresses', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const addresses = await listUserAddresses(req.authUser!.id);
    return res.json({ addresses });
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

app.post('/api/account/addresses', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const schema = z.object({
      label: z.string().min(1).max(40),
      recipientName: z.string().min(2).max(120),
      phone: z.string().min(8).max(32),
      province: z.string().max(80).optional().default('Kigali City'),
      district: z.string().min(2).max(80),
      sector: z.string().min(2).max(80),
      cell: z.string().min(1).max(80),
      village: z.string().min(1).max(80),
      streetAddress: z.string().min(3).max(240),
      isDefault: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res
        .status(400)
        .json({ error: 'Please complete all Rwanda address fields.' });
    }
    const phoneCheck = normalizeRwandaPhone(parsed.data.phone);
    if (!phoneCheck.valid) {
      return res.status(400).json({
        error: 'Enter a valid Rwanda mobile number (+250 7xxxxxxxx).',
      });
    }
    const address = await createAddress(req.authUser!.id, {
      ...parsed.data,
      phone: phoneCheck.formatted,
    });
    return res.status(201).json({ address });
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

app.patch('/api/account/addresses/:id/default', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id))
      return res.status(400).json({ error: 'Invalid address ID.' });
    const address = await setDefaultAddress(req.authUser!.id, id);
    if (!address) return res.status(404).json({ error: 'Address not found.' });
    return res.json({ address });
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

app.delete('/api/account/addresses/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id))
      return res.status(400).json({ error: 'Invalid address ID.' });
    const removed = await deleteAddress(req.authUser!.id, id);
    if (!removed) return res.status(404).json({ error: 'Address not found.' });
    return res.json({ deleted: true });
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

app.get('/api/account/wishlist', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const items = await listUserWishlist(req.authUser!.id);
    return res.json({ items });
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

app.post('/api/account/wishlist/toggle', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const schema = z.object({ productId: z.number().int().positive() });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success)
      return res.status(400).json({ error: 'Invalid product ID.' });
    const result = await toggleWishlistItem(
      req.authUser!.id,
      parsed.data.productId
    );
    const items = await listUserWishlist(req.authUser!.id);
    return res.json({ ...result, items });
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

// ========================
// ORDER & PAYMENT ROUTES
// ========================

app.get('/api/payments/config', (_req: Request, res: Response) => {
  res.json(getGatewayConfig());
});

app.post('/api/orders', async (req: AuthRequest, res: Response) => {
  try {
    const schema = z.object({
      customerName: z.string().min(2).max(120),
      customerEmail: z.string().email().max(180),
      customerPhone: z.string().min(8).max(32),
      shippingProvince: z.string().max(80).optional(),
      shippingDistrict: z.string().min(2).max(80),
      shippingSector: z.string().min(2).max(80),
      shippingCell: z.string().min(1).max(80),
      shippingVillage: z.string().min(1).max(80),
      shippingAddress: z.string().min(3).max(240),
      deliveryNotes: z.string().max(400).optional().default(''),
      paymentMethod: z.enum(['mtn_momo', 'airtel_money', 'card']),
      couponCode: z.string().max(40).optional(),
      items: z
        .array(
          z.object({
            productId: z.number().int().positive(),
            quantity: z.number().int().min(1).max(25),
          })
        )
        .min(1),
      clearServerCart: z.boolean().optional().default(true),
    });

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error:
          parsed.error.issues[0]?.message || 'Invalid checkout information.',
      });
    }

    const phoneCheck = normalizeRwandaPhone(parsed.data.customerPhone);
    if (!phoneCheck.valid) {
      return res.status(400).json({
        error:
          'Enter a valid Rwanda mobile number starting with +250 7x (e.g. +250788123456).',
      });
    }

    const cartIdentity = parsed.data.clearServerCart
      ? getCartIdentity(req) || undefined
      : undefined;

    const created = await createOrderFromItems({
      userId: req.authUser?.id ?? null,
      customerName: parsed.data.customerName,
      customerEmail: parsed.data.customerEmail,
      customerPhone: phoneCheck.formatted,
      shippingProvince: parsed.data.shippingProvince,
      shippingDistrict: parsed.data.shippingDistrict,
      shippingSector: parsed.data.shippingSector,
      shippingCell: parsed.data.shippingCell,
      shippingVillage: parsed.data.shippingVillage,
      shippingAddress: parsed.data.shippingAddress,
      deliveryNotes: parsed.data.deliveryNotes,
      paymentMethod: parsed.data.paymentMethod,
      couponCode: parsed.data.couponCode,
      items: parsed.data.items,
      cartIdentity,
    });

    await dispatchNotification({
      userId: req.authUser?.id ?? null,
      orderId: created.order.id,
      type: 'order_confirmation',
      recipientEmail: created.order.customerEmail,
      subject: `1000HILLS Order ${created.order.orderNumber} Received`,
      message: `Thank you ${created.order.customerName}. Your order ${created.order.orderNumber} (${created.order.totalRwf.toLocaleString()} RWF) is pending payment verification.`,
    });

    return res.status(201).json(created);
  } catch (error: any) {
    return res
      .status(400)
      .json({ error: error.message || 'Unable to place order.' });
  }
});

app.get('/api/orders/:orderNumber/track', async (req: Request, res: Response) => {
  try {
    const order = await getOrderByNumber(String(req.params.orderNumber));
    if (!order) {
      return res
        .status(404)
        .json({ error: 'No order found with that reference number.' });
    }
    return res.json({
      order: {
        orderNumber: order.orderNumber,
        customerName: order.customerName,
        shippingProvince: order.shippingProvince,
        shippingDistrict: order.shippingDistrict,
        shippingSector: order.shippingSector,
        shippingCell: order.shippingCell,
        shippingVillage: order.shippingVillage,
        subtotalRwf: order.subtotalRwf,
        deliveryFeeRwf: order.deliveryFeeRwf,
        discountRwf: order.discountRwf,
        totalRwf: order.totalRwf,
        paymentMethod: order.paymentMethod,
        paymentStatus: order.paymentStatus,
        deliveryStatus: order.deliveryStatus,
        trackingTimeline: order.trackingTimeline,
        items: order.items,
        createdAt: order.createdAt,
      },
    });
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

app.post('/api/payments/initiate', async (req: Request, res: Response) => {
  try {
    const schema = z.object({
      orderId: z.number().int().positive(),
      payerPhone: z.string().max(32).optional(),
      idempotencyKey: z.string().max(120).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res
        .status(400)
        .json({ error: 'Invalid payment initiation request.' });
    }

    const order = await getOrderById(parsed.data.orderId);
    if (!order) {
      return res.status(404).json({ error: 'Order not found.' });
    }
    if (order.paymentStatus === 'successful') {
      return res
        .status(400)
        .json({ error: 'Order payment has already been verified.' });
    }

    let payerPhone = order.customerPhone;
    if (parsed.data.payerPhone && parsed.data.payerPhone.trim()) {
      const check = normalizeRwandaPhone(parsed.data.payerPhone);
      if (!check.valid) {
        return res.status(400).json({
          error: 'Enter a valid Rwanda Mobile Money number (+250 7xxxxxxxx).',
        });
      }
      payerPhone = check.formatted;
    }

    const txRef = generateTxRef(order.orderNumber);
    const idempotencyKey =
      parsed.data.idempotencyKey?.trim() ||
      `idem_${order.orderNumber}_${Date.now()}`;

    const appBaseUrl =
      process.env.APP_BASE_URL?.trim() ||
      (process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL'
        ? process.env.APP_URL
        : `${req.protocol}://${req.get('host')}`);

    const method = order.paymentMethod as RwandaPaymentMethod;
    const gatewayResponse = await flutterwaveProvider.initiatePayment({
      txRef,
      amountRwf: order.totalRwf,
      customerEmail: order.customerEmail,
      customerName: order.customerName,
      customerPhone: payerPhone,
      paymentMethod: method,
      redirectUrl: `${appBaseUrl.replace(/\/$/, '')}/?payment_callback=1&tx_ref=${encodeURIComponent(txRef)}&order=${encodeURIComponent(order.orderNumber)}`,
      orderNumber: order.orderNumber,
    });

    const txRecord = await createPaymentRecord({
      orderId: order.id,
      txRef,
      idempotencyKey,
      provider: 'flutterwave',
      paymentMethod: order.paymentMethod,
      amountRwf: order.totalRwf,
      status:
        gatewayResponse.mode === 'unconfigured' ? 'unconfigured' : 'pending',
      mode: gatewayResponse.mode,
      payerPhone,
      rawSummary: {
        providerReference: gatewayResponse.providerReference,
        channel: order.paymentMethod,
      },
    });

    return res.json({
      transaction: txRecord,
      orderNumber: order.orderNumber,
      amountRwf: order.totalRwf,
      mode: gatewayResponse.mode,
      paymentUrl: gatewayResponse.paymentUrl,
      instructions: gatewayResponse.instructions,
      missingKeys: gatewayResponse.missingKeys || [],
    });
  } catch (error: any) {
    return res
      .status(500)
      .json({ error: error.message || 'Unable to start payment.' });
  }
});

app.post('/api/payments/verify', async (req: Request, res: Response) => {
  try {
    const schema = z.object({
      txRef: z.string().min(4),
      transactionId: z.string().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Missing transaction reference.' });
    }

    const existingTx = await getPaymentByTxRef(parsed.data.txRef);
    if (!existingTx) {
      return res.status(404).json({ error: 'Transaction reference not found.' });
    }

    if (!isLiveFlutterwaveConfigured()) {
      return res.status(503).json({
        status: 'unconfigured',
        mode: 'unconfigured',
        error:
          'Flutterwave API credentials are not configured. Set FLUTTERWAVE_SECRET_KEY in environment secrets to verify transactions.',
      });
    }

    const verification = await flutterwaveProvider.verifyTransaction({
      transactionId: parsed.data.transactionId,
      txRef: existingTx.txRef,
      expectedAmountRwf: existingTx.amountRwf,
    });

    if (verification.status === 'pending') {
      return res.json({ status: 'pending', mode: existingTx.mode });
    }

    const result = await finalizePaymentVerification({
      txRef: existingTx.txRef,
      status: verification.verified ? 'successful' : 'failed',
      providerTransactionId: verification.providerTransactionId,
      rawSummary: verification.rawSummary,
    });

    if (result.transaction.status === 'successful' && !result.alreadyVerified) {
      await dispatchNotification({
        userId: result.order.userId,
        orderId: result.order.id,
        type: 'order_confirmation',
        recipientEmail: result.order.customerEmail,
        subject: `Payment Confirmed — 1000HILLS Order ${result.order.orderNumber}`,
        message: `Payment of ${result.order.totalRwf.toLocaleString()} RWF for order ${result.order.orderNumber} is verified. Your items are being prepared.`,
      });
    }

    return res.json({
      status: result.transaction.status,
      order: result.order,
      mode: existingTx.mode,
    });
  } catch (error: any) {
    return res
      .status(500)
      .json({ error: error.message || 'Payment verification failed.' });
  }
});

// Official Flutterwave Webhook Callback
app.post('/api/payments/webhook', async (req: Request, res: Response) => {
  try {
    const signature = req.headers['verif-hash'];
    const headerStr = typeof signature === 'string' ? signature : undefined;
    if (!verifyFlutterwaveWebhookSignature(headerStr)) {
      return res.status(401).json({ error: 'Invalid webhook signature.' });
    }

    const eventData = req.body?.data;
    const txRef =
      typeof eventData?.tx_ref === 'string' ? eventData.tx_ref : null;
    const txId = eventData?.id ? String(eventData.id) : undefined;

    if (!txRef) {
      return res
        .status(400)
        .json({ error: 'Missing tx_ref in webhook payload.' });
    }

    const existingTx = await getPaymentByTxRef(txRef);
    if (!existingTx) {
      return res.status(404).json({ error: 'Transaction not found.' });
    }

    if (isLiveFlutterwaveConfigured()) {
      const verified = await flutterwaveProvider.verifyTransaction({
        transactionId: txId,
        txRef,
        expectedAmountRwf: existingTx.amountRwf,
      });
      if (verified.status !== 'pending') {
        const result = await finalizePaymentVerification({
          txRef,
          status: verified.verified ? 'successful' : 'failed',
          providerTransactionId: verified.providerTransactionId,
          rawSummary: verified.rawSummary,
        });
        if (
          result.transaction.status === 'successful' &&
          !result.alreadyVerified
        ) {
          await dispatchNotification({
            userId: result.order.userId,
            orderId: result.order.id,
            type: 'order_confirmation',
            recipientEmail: result.order.customerEmail,
            subject: `Payment Confirmed — 1000HILLS Order ${result.order.orderNumber}`,
            message: `Payment for order ${result.order.orderNumber} (${result.order.totalRwf.toLocaleString()} RWF) has been verified.`,
          });
        }
      }
    }

    return res.status(200).json({ received: true });
  } catch (error: any) {
    console.error('Webhook processing error:', error);
    return res.status(500).json({ error: 'Webhook error' });
  }
});

// ========================
// ADMIN DASHBOARD ROUTES
// ========================

app.get(
  '/api/admin/stats',
  requireAuth,
  requireAdmin,
  async (_req: AuthRequest, res: Response) => {
    try {
      const stats = await getAdminDashboardStats();
      return res.json(stats);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }
);

app.post(
  '/api/admin/upload',
  requireAuth,
  requireAdmin,
  upload.single('image'),
  async (req: AuthRequest, res: Response) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'No image file provided.' });
      }
      const extMap: Record<string, string> = {
        'image/jpeg': '.jpg',
        'image/png': '.png',
        'image/webp': '.webp',
      };
      const ext = extMap[req.file.mimetype] || '.jpg';
      const filename = `prod_${crypto.randomBytes(12).toString('hex')}${ext}`;

      const supabaseUrl = process.env.SUPABASE_URL?.trim();
      const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
      const supabaseBucket =
        process.env.SUPABASE_STORAGE_BUCKET?.trim() || 'products';

      if (supabaseUrl && supabaseKey) {
        const uploadResp = await fetch(
          `${supabaseUrl.replace(/\/$/, '')}/storage/v1/object/${encodeURIComponent(supabaseBucket)}/${filename}`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${supabaseKey}`,
              'Content-Type': req.file.mimetype,
            },
            body: new Uint8Array(req.file.buffer),
          }
        );
        if (uploadResp.ok) {
          const publicUrl = `${supabaseUrl.replace(/\/$/, '')}/storage/v1/object/public/${encodeURIComponent(supabaseBucket)}/${filename}`;
          return res.status(201).json({ imageUrl: publicUrl, storage: 'supabase' });
        }
      }

      const resolved = path.resolve(UPLOADS_DIR, filename);
      if (!resolved.startsWith(UPLOADS_DIR + path.sep)) {
        return res.status(400).json({ error: 'Invalid upload path.' });
      }
      fs.writeFileSync(resolved, req.file.buffer);
      return res
        .status(201)
        .json({ imageUrl: `/uploads/${filename}`, storage: 'local' });
    } catch (error: any) {
      return res
        .status(500)
        .json({ error: error.message || 'Image upload failed.' });
    }
  }
);

app.post(
  '/api/admin/categories',
  requireAuth,
  requireAdmin,
  async (req: AuthRequest, res: Response) => {
    try {
      const schema = z.object({
        name: z.string().min(2).max(80),
        slug: z
          .string()
          .min(2)
          .max(80)
          .regex(/^[a-z0-9-]+$/),
        description: z.string().max(300).optional().default(''),
        sortOrder: z.number().int().optional().default(0),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Invalid category data.' });
      }
      const category = await createCategory(parsed.data);
      return res.status(201).json({ category });
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }
);

app.patch(
  '/api/admin/categories/:id',
  requireAuth,
  requireAdmin,
  async (req: AuthRequest, res: Response) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id))
        return res.status(400).json({ error: 'Invalid ID.' });
      const schema = z.object({
        name: z.string().min(2).max(80).optional(),
        description: z.string().max(300).optional(),
        sortOrder: z.number().int().optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Invalid category update.' });
      }
      const updated = await updateCategory(id, parsed.data);
      if (!updated)
        return res.status(404).json({ error: 'Category not found.' });
      return res.json({ category: updated });
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }
);

app.delete(
  '/api/admin/categories/:id',
  requireAuth,
  requireAdmin,
  async (req: AuthRequest, res: Response) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id))
        return res.status(400).json({ error: 'Invalid ID.' });
      const removed = await deleteCategory(id);
      if (!removed)
        return res.status(404).json({ error: 'Category not found.' });
      return res.json({ deleted: true });
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }
);

app.get(
  '/api/admin/products',
  requireAuth,
  requireAdmin,
  async (_req: AuthRequest, res: Response) => {
    try {
      const result = await listProducts({
        includeInactive: true,
        limit: 48,
        page: 1,
      });
      return res.json(result);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }
);

const productBodySchema = z.object({
  name: z.string().min(2).max(160),
  slug: z
    .string()
    .min(2)
    .max(160)
    .regex(/^[a-z0-9-]+$/),
  sku: z.string().min(2).max(60),
  categoryId: z.number().int().positive().nullable(),
  shortDescription: z.string().max(300).default(''),
  description: z.string().min(5).max(4000),
  specifications: z
    .array(z.object({ label: z.string(), value: z.string() }))
    .optional()
    .default([]),
  priceRwf: z.number().int().positive(),
  compareAtPriceRwf: z.number().int().positive().nullable().optional(),
  stock: z.number().int().min(0),
  imageUrl: z.string().min(1),
  galleryUrls: z.array(z.string()).optional().default([]),
  isFeatured: z.boolean().optional().default(false),
  isTrending: z.boolean().optional().default(false),
  isBestSeller: z.boolean().optional().default(false),
  isNewArrival: z.boolean().optional().default(false),
  isSpecialOffer: z.boolean().optional().default(false),
  isActive: z.boolean().optional().default(true),
});

app.post(
  '/api/admin/products',
  requireAuth,
  requireAdmin,
  async (req: AuthRequest, res: Response) => {
    try {
      const parsed = productBodySchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          error:
            parsed.error.issues[0]?.message || 'Invalid product payload.',
        });
      }
      const product = await createProduct({
        ...parsed.data,
        galleryUrls:
          parsed.data.galleryUrls.length > 0
            ? parsed.data.galleryUrls
            : [parsed.data.imageUrl],
      });
      return res.status(201).json({ product });
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }
);

app.patch(
  '/api/admin/products/:id',
  requireAuth,
  requireAdmin,
  async (req: AuthRequest, res: Response) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id))
        return res.status(400).json({ error: 'Invalid product ID.' });
      const parsed = productBodySchema.partial().safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          error: parsed.error.issues[0]?.message || 'Invalid product update.',
        });
      }
      const updated = await updateProduct(id, parsed.data);
      if (!updated)
        return res.status(404).json({ error: 'Product not found.' });
      return res.json({ product: updated });
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }
);

app.delete(
  '/api/admin/products/:id',
  requireAuth,
  requireAdmin,
  async (req: AuthRequest, res: Response) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id))
        return res.status(400).json({ error: 'Invalid product ID.' });
      const removed = await deleteProduct(id);
      if (!removed)
        return res.status(404).json({ error: 'Product not found.' });
      return res.json({ deleted: true });
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }
);

app.get(
  '/api/admin/orders',
  requireAuth,
  requireAdmin,
  async (_req: AuthRequest, res: Response) => {
    try {
      const orders = await listAllOrdersAdmin();
      return res.json({ orders });
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }
);

app.get(
  '/api/admin/reports/orders.csv',
  requireAuth,
  requireAdmin,
  async (_req: AuthRequest, res: Response) => {
    try {
      const orders = await listAllOrdersAdmin();
      const header =
        'OrderNumber,CustomerName,Email,Phone,District,Sector,SubtotalRWF,DeliveryRWF,DiscountRWF,TotalRWF,PaymentMethod,PaymentStatus,DeliveryStatus,CreatedAt';
      const csvRows = orders.map((o) =>
        [
          o.orderNumber,
          `"${o.customerName.replace(/"/g, '""')}"`,
          o.customerEmail,
          o.customerPhone,
          o.shippingDistrict,
          o.shippingSector,
          o.subtotalRwf,
          o.deliveryFeeRwf,
          o.discountRwf,
          o.totalRwf,
          o.paymentMethod,
          o.paymentStatus,
          o.deliveryStatus,
          new Date(o.createdAt).toISOString(),
        ].join(',')
      );
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="1000hills-orders-report.csv"'
      );
      return res.send([header, ...csvRows].join('\n'));
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }
);

app.patch(
  '/api/admin/orders/:id/status',
  requireAuth,
  requireAdmin,
  async (req: AuthRequest, res: Response) => {
    try {
      const id = Number(req.params.id);
      const schema = z.object({
        deliveryStatus: z.enum([
          'pending_payment',
          'paid',
          'processing',
          'ready_for_delivery',
          'shipped',
          'delivered',
          'cancelled',
          'refunded',
        ]),
        note: z.string().max(240).optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!Number.isInteger(id) || !parsed.success) {
        return res.status(400).json({ error: 'Invalid status update.' });
      }
      const order = await updateOrderDeliveryStatus(
        id,
        parsed.data.deliveryStatus,
        parsed.data.note
      );
      if (!order) return res.status(404).json({ error: 'Order not found.' });

      await dispatchNotification({
        userId: order.userId,
        orderId: order.id,
        type: 'order_status',
        recipientEmail: order.customerEmail,
        subject: `Order ${order.orderNumber} Status Updated`,
        message: `Your 1000HILLS order ${order.orderNumber} is now: ${parsed.data.deliveryStatus.replace(/_/g, ' ')}.`,
      });

      return res.json({ order });
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }
);

app.get(
  '/api/admin/customers',
  requireAuth,
  requireAdmin,
  async (_req: AuthRequest, res: Response) => {
    try {
      const customers = await listAllCustomersAdmin();
      return res.json({ customers });
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }
);

app.get(
  '/api/admin/transactions',
  requireAuth,
  requireAdmin,
  async (_req: AuthRequest, res: Response) => {
    try {
      const transactions = await listPaymentsAdmin();
      return res.json({ transactions });
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }
);

app.get(
  '/api/admin/notifications',
  requireAuth,
  requireAdmin,
  async (_req: AuthRequest, res: Response) => {
    try {
      const items = await listNotificationsAdmin();
      return res.json({ notifications: items });
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }
);

app.get(
  '/api/admin/coupons',
  requireAuth,
  requireAdmin,
  async (_req: AuthRequest, res: Response) => {
    try {
      const coupons = await listCouponsAdmin();
      return res.json({ coupons });
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }
);

app.post(
  '/api/admin/coupons',
  requireAuth,
  requireAdmin,
  async (req: AuthRequest, res: Response) => {
    try {
      const schema = z.object({
        code: z.string().min(2).max(40),
        discountType: z.enum(['percentage', 'fixed']),
        discountValue: z.number().int().positive(),
        minOrderRwf: z.number().int().min(0).default(0),
        maxUses: z.number().int().positive().nullable().optional(),
        isActive: z.boolean().optional().default(true),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Invalid coupon parameters.' });
      }
      const coupon = await createCoupon(parsed.data);
      return res.status(201).json({ coupon });
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }
);

app.patch(
  '/api/admin/coupons/:id',
  requireAuth,
  requireAdmin,
  async (req: AuthRequest, res: Response) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id))
        return res.status(400).json({ error: 'Invalid coupon ID.' });
      const updated = await updateCoupon(id, req.body);
      if (!updated) return res.status(404).json({ error: 'Coupon not found.' });
      return res.json({ coupon: updated });
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }
);

app.delete(
  '/api/admin/coupons/:id',
  requireAuth,
  requireAdmin,
  async (req: AuthRequest, res: Response) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id))
        return res.status(400).json({ error: 'Invalid coupon ID.' });
      const removed = await deleteCoupon(id);
      if (!removed) return res.status(404).json({ error: 'Coupon not found.' });
      return res.json({ deleted: true });
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }
);

app.get(
  '/api/admin/reviews',
  requireAuth,
  requireAdmin,
  async (_req: AuthRequest, res: Response) => {
    try {
      const reviews = await listAllReviewsAdmin();
      return res.json({ reviews });
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }
);

app.patch(
  '/api/admin/reviews/:id',
  requireAuth,
  requireAdmin,
  async (req: AuthRequest, res: Response) => {
    try {
      const id = Number(req.params.id);
      const schema = z.object({ isApproved: z.boolean() });
      const parsed = schema.safeParse(req.body);
      if (!Number.isInteger(id) || !parsed.success) {
        return res.status(400).json({ error: 'Invalid review update.' });
      }
      const review = await updateReviewApproval(id, parsed.data.isApproved);
      if (!review) return res.status(404).json({ error: 'Review not found.' });
      return res.json({ review });
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }
);

app.delete(
  '/api/admin/reviews/:id',
  requireAuth,
  requireAdmin,
  async (req: AuthRequest, res: Response) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id))
        return res.status(400).json({ error: 'Invalid review ID.' });
      const removed = await deleteReview(id);
      if (!removed) return res.status(404).json({ error: 'Review not found.' });
      return res.json({ deleted: true });
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }
);

app.patch(
  '/api/admin/settings',
  requireAuth,
  requireAdmin,
  async (req: AuthRequest, res: Response) => {
    try {
      const schema = z.object({
        kigali_delivery_fee_rwf: z.string().regex(/^\d+$/).optional(),
        provincial_delivery_fee_rwf: z.string().regex(/^\d+$/).optional(),
        free_delivery_threshold_rwf: z.string().regex(/^\d+$/).optional(),
        store_slogan: z.string().min(2).max(120).optional(),
        support_email: z.string().email().optional(),
        support_phone: z.string().min(6).max(32).optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Invalid settings update.' });
      }
      const cleanUpdates: Record<string, string> = {};
      for (const [k, v] of Object.entries(parsed.data)) {
        if (v !== undefined) cleanUpdates[k] = v;
      }
      const settings = await updateSiteSettingsMap(cleanUpdates);
      return res.json({ settings });
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }
);

app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error('Unhandled API error:', err);
  res.status(400).json({ error: err.message || 'Request processing error.' });
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'custom',
    });
    app.use(vite.middlewares);

    app.use('*', async (req, res, next) => {
      if (req.originalUrl.startsWith('/api')) return next();
      try {
        const htmlTemplate = fs.readFileSync(
          path.resolve(ROOT_DIR, 'index.html'),
          'utf-8'
        );
        const transformed = await vite.transformIndexHtml(
          req.originalUrl,
          htmlTemplate
        );
        res.status(200).set({ 'Content-Type': 'text/html' }).end(transformed);
      } catch (e) {
        next(e);
      }
    });
  } else {
    const distDir = path.resolve(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.originalUrl.startsWith('/api')) return next();
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`1000HILLS server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
