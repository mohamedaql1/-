import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { z } from 'zod';
import {
  appendActivity,
  computeTaskEffectiveStatus,
  ensureRecurringTasksForToday,
  loadDb,
  mutateDb,
  seedInitialSampleData,
  type StoredProfile,
} from './server/db.ts';
import {
  checkLoginRateLimit,
  clearFailedLogins,
  hashPassword,
  recordFailedLogin,
  requireAdmin,
  requireAuth,
  signSessionToken,
  toPublicProfile,
  verifyPassword,
  type AuthenticatedRequest,
} from './server/auth.ts';
import { AI_DAILY_LIMIT, getRemainingAiQuota, matchUnitsWithAI } from './server/ai.ts';
import {
  calcLandMetrics,
  formatEGP,
  getCairoMonthPrefix,
  getCairoTodayDate,
  UNIT_TYPE_LABELS,
} from './src/shared/arabic.ts';

const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const bootstrapSchema = z.object({
  full_name: z.string().trim().min(2, 'الاسم مطلوب (حرفان على الأقل)').max(120),
  email: z.string().trim().email('البريد الإلكتروني غير صحيح').toLowerCase(),
  phone: z.string().trim().min(8, 'رقم الهاتف غير صحيح').max(20),
  password: z
    .string()
    .min(8, 'كلمة المرور يجب أن لا تقل عن 8 أحرف وأرقام')
    .max(100),
  office_name: z.string().trim().min(2).max(160).optional(),
  seed_sample_data: z.boolean().optional().default(true),
});

const loginSchema = z.object({
  email: z.string().trim().email('أدخل بريداً إلكترونياً صحيحاً').toLowerCase(),
  password: z.string().min(1, 'كلمة المرور مطلوبة'),
});

const createUserSchema = z.object({
  full_name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().toLowerCase(),
  phone: z.string().trim().min(8).max(20),
  role: z.enum(['admin', 'employee']),
  password: z.string().min(8, 'كلمة المرور يجب أن تكون 8 أحرف على الأقل').max(100),
});

const updateUserSchema = z.object({
  full_name: z.string().trim().min(2).max(120).optional(),
  phone: z.string().trim().min(8).max(20).optional(),
  role: z.enum(['admin', 'employee']).optional(),
  is_active: z.boolean().optional(),
  password: z.string().min(8).max(100).optional(),
});

const clientSchema = z.object({
  full_name: z.string().trim().min(2, 'اسم العميل مطلوب').max(140),
  phone: z.string().trim().min(8, 'رقم الهاتف إلزامي').max(25),
  phone_2: z.string().trim().max(25).optional().or(z.literal('')),
  whatsapp: z.string().trim().max(25).optional().or(z.literal('')),
  email: z.string().trim().email().optional().or(z.literal('')),
  national_id: z.string().trim().max(20).optional().or(z.literal('')),
  address: z.string().trim().max(250).optional().or(z.literal('')),
  governorate: z.string().trim().min(1).max(80).default('كفر الشيخ'),
  city: z.string().trim().min(1).max(80).default('دسوق'),
  client_type: z.enum(['مشتري', 'مستأجر', 'بائع', 'مالك بيعرض']),
  interest_type: z.enum(['شقة', 'أرض زراعية', 'محل', 'فيلا']),
  budget_min: z.coerce.number().min(0).default(0),
  budget_max: z.coerce.number().min(0).default(0),
  payment_method: z.enum(['كاش', 'تقسيط']).default('كاش'),
  preferred_areas: z.string().trim().max(300).default(''),
  rooms_min: z.coerce.number().int().min(0).max(30).optional(),
  area_min: z.coerce.number().min(0).optional(),
  floor_pref: z.string().trim().max(80).optional().or(z.literal('')),
  finishing_pref: z.string().trim().max(80).optional().or(z.literal('')),
  notes: z.string().trim().max(1500).optional().or(z.literal('')),
  source: z.enum(['فيسبوك', 'واتساب', 'معرض', 'توصية', 'اتصال مباشر', 'أخرى']).default('اتصال مباشر'),
  status: z.enum(['جديد', 'قيد المتابعة', 'معاينة', 'تفاوض', 'تم التعاقد', 'مغلق']).default('جديد'),
  assigned_to: z.string().trim().optional(),
  next_follow_up: z.string().trim().optional().or(z.literal('')),
});

const ownerSchema = z.object({
  full_name: z.string().trim().min(2, 'اسم المالك مطلوب').max(140),
  phone: z.string().trim().min(8, 'رقم الهاتف إلزامي').max(25),
  phone_2: z.string().trim().max(25).optional().or(z.literal('')),
  whatsapp: z.string().trim().max(25).optional().or(z.literal('')),
  address: z.string().trim().max(250).optional().or(z.literal('')),
  notes: z.string().trim().max(1500).optional().or(z.literal('')),
});

const unitSchema = z.object({
  owner_id: z.string().trim().min(1, 'يجب اختيار المالك'),
  unit_type: z.enum(['apartment', 'land', 'shop', 'villa']),
  purpose: z.enum(['sale', 'rent']),
  title: z.string().trim().min(3, 'عنوان الوحدة مطلوب').max(200),
  governorate: z.string().trim().min(1).max(80).default('كفر الشيخ'),
  city: z.string().trim().min(1).max(80).default('دسوق'),
  area_name: z.string().trim().min(1, 'المنطقة مطلوبة').max(120),
  address: z.string().trim().max(250).optional().or(z.literal('')),
  price: z.coerce.number().min(0, 'السعر يجب أن يكون رقماً موجباً'),
  is_negotiable: z.boolean().default(true),
  status: z.enum(['متاحة', 'محجوزة', 'مباعة', 'مسحوبة']).default('متاحة'),
  description: z.string().trim().max(2500).optional().or(z.literal('')),
  images: z.array(z.string()).max(12).default([]),
  // Apartment/Villa/Shop
  floor: z.coerce.number().int().min(-2).max(100).optional(),
  rooms: z.coerce.number().int().min(0).max(50).optional(),
  bathrooms: z.coerce.number().int().min(0).max(30).optional(),
  area_sqm: z.coerce.number().min(0).optional(),
  finishing: z.enum(['طوب أحمر', 'نصف تشطيب', 'تشطيب كامل', 'سوبر لوكس']).optional(),
  has_elevator: z.boolean().optional(),
  has_garage: z.boolean().optional(),
  furnished: z.boolean().optional(),
  year_built: z.coerce.number().int().min(1950).max(2035).optional(),
  // Land
  feddan_count: z.coerce.number().min(0).optional(),
  qirat_count: z.coerce.number().min(0).max(23.99).optional(),
  plots_count: z.coerce.number().int().min(1).optional(),
  land_use: z.enum(['زراعي', 'بناء']).optional(),
  water_source: z.enum(['ترعة', 'بئر']).optional(),
  road_access: z.enum(['على طريق', 'داخل']).optional(),
  deed_status: z.enum(['شهر عقاري', 'عقد ابتدائي', 'وضع يد']).optional(),
  price_per_qirat: z.coerce.number().min(0).optional(),
  total_price: z.coerce.number().min(0).optional(),
});

const dealSchema = z.object({
  client_id: z.string().trim().min(1, 'يجب اختيار العميل'),
  unit_id: z.string().trim().min(1, 'يجب اختيار الوحدة'),
  employee_id: z.string().trim().optional(),
  stage: z.enum(['مبدئي', 'معاينة', 'تفاوض', 'تعاقد', 'مكتمل', 'ملغي']).default('مبدئي'),
  agreed_price: z.coerce.number().min(0),
  commission_amount: z.coerce.number().min(0).default(0),
  commission_paid: z.boolean().default(false),
  deal_date: z.string().trim().min(8).max(30),
  notes: z.string().trim().max(1500).optional().or(z.literal('')),
});

const interactionSchema = z.object({
  type: z.enum(['اتصال', 'واتساب', 'معاينة', 'اجتماع']),
  notes: z.string().trim().min(2, 'اكتب ملخص المتابعة').max(1500),
});

const taskSchema = z.object({
  title: z.string().trim().min(2, 'عنوان المهمة مطلوب').max(200),
  description: z.string().trim().max(1200).optional().or(z.literal('')),
  assigned_to: z.string().trim().min(1, 'يجب تحديد الموظف المسؤول'),
  due_date: z.string().trim().min(8),
  priority: z.enum(['عادي', 'مهم', 'عاجل']).default('عادي'),
  status: z.enum(['جديد', 'قيد التنفيذ', 'تم', 'متأخر']).default('جديد'),
  is_recurring: z.boolean().default(false),
  recurrence_rule: z.string().trim().optional(),
});

const attendanceAdminSchema = z.object({
  user_id: z.string().trim().min(1),
  work_date: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/),
  status: z.enum(['حاضر', 'إجازة', 'غايب']),
  note: z.string().trim().max(300).optional().or(z.literal('')),
});

const uploadSchema = z.object({
  filename: z.string().trim().min(1).max(160),
  dataUrl: z.string().min(20),
});

const officeSettingsSchema = z.object({
  name: z.string().trim().min(2).max(180),
  phone: z.string().trim().min(6).max(30),
  address: z.string().trim().min(2).max(250),
  logo_url: z.string().trim().max(500).optional(),
});

const aiMatchRequestSchema = z.object({
  queryText: z.string().trim().min(3, 'اكتب وصف طلب العميل أولاً').max(1200),
  clientId: z.string().trim().optional(),
});

function sanitizeCsvCell(val: unknown): string {
  let str = val === null || val === undefined ? '' : String(val);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '8mb' }));

  // Serve uploaded property photos safely
  app.get('/uploads/:filename', (req, res) => {
    const safeName = path.basename(req.params.filename);
    const resolved = path.resolve(UPLOADS_DIR, safeName);
    if (!resolved.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).end();
      return;
    }
    res.sendFile(resolved);
  });

  // --- Auth & Bootstrap ---
  app.get('/api/auth/status', (_req, res) => {
    const db = loadDb();
    res.json({
      needsBootstrap: db.profiles.length === 0,
      office: db.office_settings,
    });
  });

  app.post('/api/auth/bootstrap', async (req, res) => {
    const parsed = bootstrapSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'بيانات غير صحيحة' });
      return;
    }
    try {
      const result = await mutateDb((db) => {
        if (db.profiles.length > 0) {
          throw new Error('ALREADY_BOOTSTRAPPED');
        }
        const admin: StoredProfile = {
          id: crypto.randomUUID(),
          full_name: parsed.data.full_name,
          email: parsed.data.email,
          phone: parsed.data.phone,
          role: 'admin',
          is_active: true,
          password_hash: hashPassword(parsed.data.password),
          created_at: new Date().toISOString(),
        };
        db.profiles.push(admin);
        if (parsed.data.office_name) {
          db.office_settings.name = parsed.data.office_name;
          db.office_settings.phone = parsed.data.phone;
          db.office_settings.updated_at = new Date().toISOString();
        }
        if (parsed.data.seed_sample_data) {
          seedInitialSampleData(db, admin);
        }
        const token = signSessionToken(admin);
        return { token, user: toPublicProfile(admin), office: db.office_settings };
      });
      res.status(201).json(result);
    } catch (err) {
      if (err instanceof Error && err.message === 'ALREADY_BOOTSTRAPPED') {
        res.status(403).json({ error: 'تم تفعيل حساب المدير مسبقاً، استخدم شاشة تسجيل الدخول' });
        return;
      }
      res.status(500).json({ error: 'حدث خطأ أثناء تفعيل المكتب' });
    }
  });

  app.post('/api/auth/login', (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'بيانات الدخول غير مكتملة' });
      return;
    }
    const rateKey = `${req.ip}:${parsed.data.email}`;
    const limit = checkLoginRateLimit(rateKey);
    if (!limit.allowed) {
      res.status(429).json({
        error: `تم تجاوز عدد محاولات الدخول المسموحة. حاول مرة أخرى بعد ${Math.ceil((limit.retryAfterSec ?? 60) / 60)} دقيقة.`,
      });
      return;
    }

    const db = loadDb();
    const user = db.profiles.find((p) => p.email.toLowerCase() === parsed.data.email);
    if (!user || !verifyPassword(parsed.data.password, user.password_hash)) {
      recordFailedLogin(rateKey);
      res.status(401).json({ error: 'البريد الإلكتروني أو كلمة المرور غير صحيحة' });
      return;
    }
    if (!user.is_active) {
      res.status(403).json({ error: 'تم تعطيل هذا الحساب من قِبل مدير المكتب' });
      return;
    }
    clearFailedLogins(rateKey);
    const token = signSessionToken(user);
    res.json({
      token,
      user: toPublicProfile(user),
      office: db.office_settings,
    });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = loadDb();
    res.json({
      user: toPublicProfile(req.user!),
      office: db.office_settings,
    });
  });

  // --- Profiles / Staff (Read names for dropdowns, Admin manages accounts) ---
  app.get('/api/profiles', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = loadDb();
    if (req.user!.role === 'admin') {
      res.json(db.profiles.map(toPublicProfile));
      return;
    }
    // Employee only needs minimal directory (id, full_name, role, is_active) for assignments
    res.json(
      db.profiles.map((p) => ({
        id: p.id,
        full_name: p.full_name,
        email: p.id === req.user!.id ? p.email : '',
        phone: p.id === req.user!.id ? p.phone : '',
        role: p.role,
        is_active: p.is_active,
        created_at: p.created_at,
      }))
    );
  });

  app.post('/api/profiles', requireAuth, requireAdmin, async (req: AuthenticatedRequest, res) => {
    const parsed = createUserSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'بيانات المستخدم غير صحيحة' });
      return;
    }
    try {
      const created = await mutateDb((db) => {
        if (db.profiles.some((p) => p.email.toLowerCase() === parsed.data.email)) {
          throw new Error('EMAIL_EXISTS');
        }
        const profile: StoredProfile = {
          id: crypto.randomUUID(),
          full_name: parsed.data.full_name,
          email: parsed.data.email,
          phone: parsed.data.phone,
          role: parsed.data.role,
          is_active: true,
          password_hash: hashPassword(parsed.data.password),
          created_at: new Date().toISOString(),
        };
        db.profiles.push(profile);
        appendActivity(
          db,
          req.user!,
          'insert',
          'profiles',
          profile.id,
          `أضاف مستخدم جديد: ${profile.full_name} (${profile.role === 'admin' ? 'مدير' : 'موظف'})`
        );
        return toPublicProfile(profile);
      });
      res.status(201).json(created);
    } catch (err) {
      if (err instanceof Error && err.message === 'EMAIL_EXISTS') {
        res.status(409).json({ error: 'البريد الإلكتروني مستخدم بالفعل لحساب آخر' });
        return;
      }
      res.status(500).json({ error: 'تعذر إنشاء المستخدم' });
    }
  });

  app.patch('/api/profiles/:id', requireAuth, requireAdmin, async (req: AuthenticatedRequest, res) => {
    const parsed = updateUserSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'بيانات التحديث غير صحيحة' });
      return;
    }
    const targetId = String(req.params.id);
    try {
      const updated = await mutateDb((db) => {
        const idx = db.profiles.findIndex((p) => p.id === targetId);
        if (idx === -1) throw new Error('NOT_FOUND');
        const target = db.profiles[idx];
        // Prevent admin from locking themselves out as the sole active admin
        if (
          target.id === req.user!.id &&
          (parsed.data.is_active === false || parsed.data.role === 'employee')
        ) {
          throw new Error('SELF_LOCKOUT');
        }
        if (parsed.data.full_name !== undefined) target.full_name = parsed.data.full_name;
        if (parsed.data.phone !== undefined) target.phone = parsed.data.phone;
        if (parsed.data.role !== undefined) target.role = parsed.data.role;
        if (parsed.data.is_active !== undefined) target.is_active = parsed.data.is_active;
        if (parsed.data.password) target.password_hash = hashPassword(parsed.data.password);

        appendActivity(db, req.user!, 'update', 'profiles', target.id, `حدّث بيانات الموظف: ${target.full_name}`);
        return toPublicProfile(target);
      });
      res.json(updated);
    } catch (err) {
      if (err instanceof Error && err.message === 'NOT_FOUND') {
        res.status(404).json({ error: 'المستخدم غير موجود' });
        return;
      }
      if (err instanceof Error && err.message === 'SELF_LOCKOUT') {
        res.status(400).json({ error: 'لا يمكن تعطيل حسابك الشخصي أو تخفيض صلاحيتك أثناء العمل' });
        return;
      }
      res.status(500).json({ error: 'تعذر تحديث بيانات المستخدم' });
    }
  });

  // --- Office Settings ---
  app.patch('/api/settings/office', requireAuth, requireAdmin, async (req: AuthenticatedRequest, res) => {
    const parsed = officeSettingsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'بيانات المكتب غير صحيحة' });
      return;
    }
    const updated = await mutateDb((db) => {
      db.office_settings = {
        ...db.office_settings,
        ...parsed.data,
        logo_url: parsed.data.logo_url || db.office_settings.logo_url,
        updated_at: new Date().toISOString(),
      };
      appendActivity(db, req.user!, 'update', 'office_settings', 'office', 'حدّث إعدادات وبيانات المكتب');
      return db.office_settings;
    });
    res.json(updated);
  });

  // --- Image Upload (Authenticated, <= 5MB) ---
  app.post('/api/uploads', requireAuth, async (req: AuthenticatedRequest, res) => {
    const parsed = uploadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'بيانات الصورة غير صالحة' });
      return;
    }
    const match = parsed.data.dataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
    if (!match) {
      res.status(400).json({ error: 'نوع الملف غير مدعوم. يُسمح بـ JPG أو PNG أو WEBP فقط' });
      return;
    }
    const mime = match[1];
    const buffer = Buffer.from(match[2], 'base64');
    if (buffer.byteLength > 5 * 1024 * 1024) {
      res.status(400).json({ error: 'حجم الصورة يتجاوز الحد الأقصى المسموح (5 ميجابايت)' });
      return;
    }
    const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
    const fileName = `${crypto.randomUUID()}.${ext}`;
    const resolved = path.resolve(UPLOADS_DIR, fileName);
    if (!resolved.startsWith(UPLOADS_DIR + path.sep)) {
      res.status(400).json({ error: 'مسار غير آمن' });
      return;
    }
    fs.writeFileSync(resolved, buffer);
    res.status(201).json({ url: `/uploads/${fileName}` });
  });

  // --- Clients ---
  app.get('/api/clients', requireAuth, (_req, res) => {
    const db = loadDb();
    res.json(db.clients.filter((c) => !c.deleted_at));
  });

  app.post('/api/clients', requireAuth, async (req: AuthenticatedRequest, res) => {
    const parsed = clientSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'بيانات العميل غير مكتملة' });
      return;
    }
    const created = await mutateDb((db) => {
      const now = new Date().toISOString();
      const client = {
        id: crypto.randomUUID(),
        ...parsed.data,
        assigned_to:
          req.user!.role === 'admin' && parsed.data.assigned_to
            ? parsed.data.assigned_to
            : req.user!.id,
        created_by: req.user!.id,
        last_contact_at: now,
        created_at: now,
        deleted_at: null,
      };
      db.clients.unshift(client);
      appendActivity(
        db,
        req.user!,
        'insert',
        'clients',
        client.id,
        `أضاف عميل: ${client.full_name} (${client.client_type} - ${client.interest_type})`
      );
      return client;
    });
    res.status(201).json(created);
  });

  app.patch('/api/clients/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
    const parsed = clientSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'بيانات التعديل غير صحيحة' });
      return;
    }
    const id = String(req.params.id);
    try {
      const updated = await mutateDb((db) => {
        const client = db.clients.find((c) => c.id === id && !c.deleted_at);
        if (!client) throw new Error('NOT_FOUND');
        if (
          req.user!.role !== 'admin' &&
          client.created_by !== req.user!.id &&
          client.assigned_to !== req.user!.id
        ) {
          throw new Error('FORBIDDEN');
        }
        const safePatch = { ...parsed.data };
        if (req.user!.role !== 'admin') {
          delete safePatch.assigned_to;
        }
        Object.assign(client, safePatch);
        appendActivity(db, req.user!, 'update', 'clients', client.id, `عدّل بيانات العميل: ${client.full_name}`);
        return client;
      });
      res.json(updated);
    } catch (err) {
      if (err instanceof Error && err.message === 'NOT_FOUND') {
        res.status(404).json({ error: 'العميل غير موجود' });
        return;
      }
      if (err instanceof Error && err.message === 'FORBIDDEN') {
        res.status(403).json({ error: 'غير مسموح بتعديل عميل أضافه موظف آخر' });
        return;
      }
      res.status(500).json({ error: 'تعذر تحديث بيانات العميل' });
    }
  });

  app.delete('/api/clients/:id', requireAuth, requireAdmin, async (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id);
    try {
      await mutateDb((db) => {
        const client = db.clients.find((c) => c.id === id && !c.deleted_at);
        if (!client) throw new Error('NOT_FOUND');
        client.deleted_at = new Date().toISOString();
        appendActivity(db, req.user!, 'delete', 'clients', client.id, `حذف (أرشفة) العميل: ${client.full_name}`);
      });
      res.json({ ok: true });
    } catch {
      res.status(404).json({ error: 'العميل غير موجود' });
    }
  });

  // --- Client Interactions ---
  app.get('/api/clients/:id/interactions', requireAuth, (req, res) => {
    const db = loadDb();
    const list = db.client_interactions
      .filter((i) => i.client_id === String(req.params.id))
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
    res.json(list);
  });

  app.post('/api/clients/:id/interactions', requireAuth, async (req: AuthenticatedRequest, res) => {
    const parsed = interactionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'بيانات المتابعة غير مكتملة' });
      return;
    }
    const clientId = String(req.params.id);
    try {
      const created = await mutateDb((db) => {
        const client = db.clients.find((c) => c.id === clientId && !c.deleted_at);
        if (!client) throw new Error('NOT_FOUND');
        const now = new Date().toISOString();
        const interaction = {
          id: crypto.randomUUID(),
          client_id: client.id,
          employee_id: req.user!.id,
          type: parsed.data.type,
          notes: parsed.data.notes,
          created_at: now,
        };
        db.client_interactions.unshift(interaction);
        client.last_contact_at = now;
        appendActivity(
          db,
          req.user!,
          'insert',
          'client_interactions',
          interaction.id,
          `سجّل متابعة (${parsed.data.type}) للعميل: ${client.full_name}`
        );
        return interaction;
      });
      res.status(201).json(created);
    } catch {
      res.status(404).json({ error: 'العميل غير موجود' });
    }
  });

  // --- Owners ---
  app.get('/api/owners', requireAuth, (_req, res) => {
    const db = loadDb();
    res.json(db.owners.filter((o) => !o.deleted_at));
  });

  app.post('/api/owners', requireAuth, async (req: AuthenticatedRequest, res) => {
    const parsed = ownerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'بيانات المالك غير مكتملة' });
      return;
    }
    const created = await mutateDb((db) => {
      const owner = {
        id: crypto.randomUUID(),
        ...parsed.data,
        created_by: req.user!.id,
        created_at: new Date().toISOString(),
        deleted_at: null,
      };
      db.owners.unshift(owner);
      appendActivity(db, req.user!, 'insert', 'owners', owner.id, `أضاف مالك جديد: ${owner.full_name}`);
      return owner;
    });
    res.status(201).json(created);
  });

  app.patch('/api/owners/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
    const parsed = ownerSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'بيانات التعديل غير صحيحة' });
      return;
    }
    const id = String(req.params.id);
    try {
      const updated = await mutateDb((db) => {
        const owner = db.owners.find((o) => o.id === id && !o.deleted_at);
        if (!owner) throw new Error('NOT_FOUND');
        if (req.user!.role !== 'admin' && owner.created_by !== req.user!.id) {
          throw new Error('FORBIDDEN');
        }
        Object.assign(owner, parsed.data);
        appendActivity(db, req.user!, 'update', 'owners', owner.id, `عدّل بيانات المالك: ${owner.full_name}`);
        return owner;
      });
      res.json(updated);
    } catch (err) {
      if (err instanceof Error && err.message === 'NOT_FOUND') {
        res.status(404).json({ error: 'المالك غير موجود' });
        return;
      }
      if (err instanceof Error && err.message === 'FORBIDDEN') {
        res.status(403).json({ error: 'غير مسموح بتعديل مالك أضافه موظف آخر' });
        return;
      }
      res.status(500).json({ error: 'تعذر تعديل المالك' });
    }
  });

  app.delete('/api/owners/:id', requireAuth, requireAdmin, async (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id);
    try {
      await mutateDb((db) => {
        const owner = db.owners.find((o) => o.id === id && !o.deleted_at);
        if (!owner) throw new Error('NOT_FOUND');
        owner.deleted_at = new Date().toISOString();
        appendActivity(db, req.user!, 'delete', 'owners', owner.id, `حذف (أرشفة) المالك: ${owner.full_name}`);
      });
      res.json({ ok: true });
    } catch {
      res.status(404).json({ error: 'المالك غير موجود' });
    }
  });

  // --- Units ---
  app.get('/api/units', requireAuth, (_req, res) => {
    const db = loadDb();
    res.json(db.units.filter((u) => !u.deleted_at));
  });

  app.post('/api/units', requireAuth, async (req: AuthenticatedRequest, res) => {
    const parsed = unitSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'بيانات الوحدة غير مكتملة' });
      return;
    }
    try {
      const created = await mutateDb((db) => {
        const ownerExists = db.owners.some((o) => o.id === parsed.data.owner_id && !o.deleted_at);
        if (!ownerExists) throw new Error('OWNER_NOT_FOUND');

        const data = { ...parsed.data };
        if (data.unit_type === 'land') {
          const { totalQirats } = calcLandMetrics(data.feddan_count || 0, data.qirat_count || 0);
          if (totalQirats > 0) {
            if (data.price_per_qirat && !data.total_price) {
              data.total_price = Math.round(totalQirats * data.price_per_qirat);
            } else if (data.total_price && !data.price_per_qirat) {
              data.price_per_qirat = Math.round(data.total_price / totalQirats);
            }
            if (data.total_price) data.price = data.total_price;
          }
        }

        const unit = {
          id: crypto.randomUUID(),
          ...data,
          created_by: req.user!.id,
          created_at: new Date().toISOString(),
          deleted_at: null,
        };
        db.units.unshift(unit);
        appendActivity(
          db,
          req.user!,
          'insert',
          'units',
          unit.id,
          `أضاف وحدة: ${UNIT_TYPE_LABELS[unit.unit_type]} – ${unit.city} – ${formatEGP(unit.price)}`
        );
        return unit;
      });
      res.status(201).json(created);
    } catch (err) {
      if (err instanceof Error && err.message === 'OWNER_NOT_FOUND') {
        res.status(400).json({ error: 'المالك المحدد غير موجود' });
        return;
      }
      res.status(500).json({ error: 'تعذر إضافة الوحدة' });
    }
  });

  app.patch('/api/units/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
    const parsed = unitSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'بيانات التعديل غير صحيحة' });
      return;
    }
    const id = String(req.params.id);
    try {
      const updated = await mutateDb((db) => {
        const unit = db.units.find((u) => u.id === id && !u.deleted_at);
        if (!unit) throw new Error('NOT_FOUND');
        if (req.user!.role !== 'admin' && unit.created_by !== req.user!.id) {
          throw new Error('FORBIDDEN');
        }
        Object.assign(unit, parsed.data);
        if (unit.unit_type === 'land') {
          const { totalQirats } = calcLandMetrics(unit.feddan_count || 0, unit.qirat_count || 0);
          if (totalQirats > 0 && unit.total_price) {
            unit.price = unit.total_price;
            unit.price_per_qirat = Math.round(unit.total_price / totalQirats);
          }
        }
        appendActivity(db, req.user!, 'update', 'units', unit.id, `عدّل وحدة: ${unit.title}`);
        return unit;
      });
      res.json(updated);
    } catch (err) {
      if (err instanceof Error && err.message === 'NOT_FOUND') {
        res.status(404).json({ error: 'الوحدة غير موجودة' });
        return;
      }
      if (err instanceof Error && err.message === 'FORBIDDEN') {
        res.status(403).json({ error: 'غير مسموح بتعديل وحدة أضافها موظف آخر' });
        return;
      }
      res.status(500).json({ error: 'تعذر تعديل الوحدة' });
    }
  });

  app.delete('/api/units/:id', requireAuth, requireAdmin, async (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id);
    try {
      await mutateDb((db) => {
        const unit = db.units.find((u) => u.id === id && !u.deleted_at);
        if (!unit) throw new Error('NOT_FOUND');
        unit.deleted_at = new Date().toISOString();
        appendActivity(db, req.user!, 'delete', 'units', unit.id, `حذف (أرشفة) وحدة: ${unit.title}`);
      });
      res.json({ ok: true });
    } catch {
      res.status(404).json({ error: 'الوحدة غير موجودة' });
    }
  });

  // --- Deals (with strict Commission Privacy for Employees) ---
  app.get('/api/deals', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = loadDb();
    const visible = db.deals
      .filter((d) => !d.deleted_at)
      .map((d) => {
        if (req.user!.role === 'admin' || d.employee_id === req.user!.id) {
          return d;
        }
        return {
          ...d,
          commission_amount: null,
          commission_paid: null,
        };
      });
    res.json(visible);
  });

  app.post('/api/deals', requireAuth, async (req: AuthenticatedRequest, res) => {
    const parsed = dealSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'بيانات الديل غير مكتملة' });
      return;
    }
    try {
      const created = await mutateDb((db) => {
        const client = db.clients.find((c) => c.id === parsed.data.client_id && !c.deleted_at);
        const unit = db.units.find((u) => u.id === parsed.data.unit_id && !u.deleted_at);
        if (!client || !unit) throw new Error('REF_NOT_FOUND');

        const deal = {
          id: crypto.randomUUID(),
          ...parsed.data,
          employee_id:
            req.user!.role === 'admin' && parsed.data.employee_id
              ? parsed.data.employee_id
              : req.user!.id,
          created_by: req.user!.id,
          created_at: new Date().toISOString(),
          deleted_at: null,
        };
        db.deals.unshift(deal);
        if (deal.stage === 'مكتمل') {
          unit.status = 'مباعة';
          client.status = 'تم التعاقد';
        }
        appendActivity(
          db,
          req.user!,
          'insert',
          'deals',
          deal.id,
          `سجّل ديل (${deal.stage}) للعميل ${client.full_name} على ${unit.title}`
        );
        return deal;
      });
      res.status(201).json(created);
    } catch {
      res.status(400).json({ error: 'تأكد من صحة العميل والوحدة المختارين' });
    }
  });

  app.patch('/api/deals/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
    const parsed = dealSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'بيانات التحديث غير صحيحة' });
      return;
    }
    const id = String(req.params.id);
    try {
      const updated = await mutateDb((db) => {
        const deal = db.deals.find((d) => d.id === id && !d.deleted_at);
        if (!deal) throw new Error('NOT_FOUND');
        if (req.user!.role !== 'admin' && deal.employee_id !== req.user!.id) {
          throw new Error('FORBIDDEN');
        }
        const safePatch = { ...parsed.data };
        if (req.user!.role !== 'admin') {
          delete safePatch.employee_id;
        }
        Object.assign(deal, safePatch);
        if (deal.stage === 'مكتمل') {
          const unit = db.units.find((u) => u.id === deal.unit_id);
          if (unit) unit.status = 'مباعة';
        }
        appendActivity(db, req.user!, 'update', 'deals', deal.id, `حدّث مرحلة الديل إلى: ${deal.stage}`);
        return deal;
      });
      res.json(updated);
    } catch (err) {
      if (err instanceof Error && err.message === 'NOT_FOUND') {
        res.status(404).json({ error: 'الديل غير موجود' });
        return;
      }
      if (err instanceof Error && err.message === 'FORBIDDEN') {
        res.status(403).json({ error: 'غير مسموح بتعديل ديل خاص بموظف آخر' });
        return;
      }
      res.status(500).json({ error: 'تعذر تحديث الديل' });
    }
  });

  app.delete('/api/deals/:id', requireAuth, requireAdmin, async (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id);
    try {
      await mutateDb((db) => {
        const deal = db.deals.find((d) => d.id === id && !d.deleted_at);
        if (!deal) throw new Error('NOT_FOUND');
        deal.deleted_at = new Date().toISOString();
        appendActivity(db, req.user!, 'delete', 'deals', deal.id, `حذف (أرشفة) ديل بقيمة ${formatEGP(deal.agreed_price)}`);
      });
      res.json({ ok: true });
    } catch {
      res.status(404).json({ error: 'الديل غير موجود' });
    }
  });

  // --- Tasks ---
  app.get('/api/tasks', requireAuth, async (req: AuthenticatedRequest, res) => {
    await mutateDb((db) => {
      ensureRecurringTasksForToday(db);
    });
    const db = loadDb();
    const list = db.tasks
      .filter((t) => !t.deleted_at && !t.is_recurring)
      .filter((t) => (req.user!.role === 'admin' ? true : t.assigned_to === req.user!.id))
      .map(computeTaskEffectiveStatus);

    const templates =
      req.user!.role === 'admin'
        ? db.tasks.filter((t) => !t.deleted_at && t.is_recurring)
        : [];
    res.json({ tasks: list, templates });
  });

  app.post('/api/tasks', requireAuth, requireAdmin, async (req: AuthenticatedRequest, res) => {
    const parsed = taskSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'بيانات المهمة غير مكتملة' });
      return;
    }
    const created = await mutateDb((db) => {
      const task = {
        id: crypto.randomUUID(),
        ...parsed.data,
        recurrence_rule: parsed.data.is_recurring ? parsed.data.recurrence_rule || 'daily' : undefined,
        created_by: req.user!.id,
        completed_at: parsed.data.status === 'تم' ? new Date().toISOString() : null,
        created_at: new Date().toISOString(),
        deleted_at: null,
      };
      db.tasks.unshift(task);
      if (task.is_recurring) {
        ensureRecurringTasksForToday(db);
      }
      const assignee = db.profiles.find((p) => p.id === task.assigned_to)?.full_name || 'موظف';
      appendActivity(db, req.user!, 'insert', 'tasks', task.id, `أنشأ مهمة "${task.title}" للموظف ${assignee}`);
      return computeTaskEffectiveStatus(task);
    });
    res.status(201).json(created);
  });

  app.patch('/api/tasks/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
    const parsed = taskSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'بيانات تحديث المهمة غير صحيحة' });
      return;
    }
    const id = String(req.params.id);
    try {
      const updated = await mutateDb((db) => {
        const task = db.tasks.find((t) => t.id === id && !t.deleted_at);
        if (!task) throw new Error('NOT_FOUND');
        if (req.user!.role !== 'admin') {
          if (task.assigned_to !== req.user!.id) throw new Error('FORBIDDEN');
          if (!parsed.data.status || !['قيد التنفيذ', 'تم'].includes(parsed.data.status)) {
            throw new Error('FORBIDDEN');
          }
          task.status = parsed.data.status;
          task.completed_at = parsed.data.status === 'تم' ? new Date().toISOString() : null;
        } else {
          Object.assign(task, parsed.data);
          if (parsed.data.status === 'تم') {
            task.completed_at = new Date().toISOString();
          } else if (parsed.data.status) {
            task.completed_at = null;
          }
        }
        appendActivity(db, req.user!, 'update', 'tasks', task.id, `حدّث حالة المهمة "${task.title}" إلى ${task.status}`);
        return computeTaskEffectiveStatus(task);
      });
      res.json(updated);
    } catch (err) {
      if (err instanceof Error && err.message === 'NOT_FOUND') {
        res.status(404).json({ error: 'المهمة غير موجودة' });
        return;
      }
      if (err instanceof Error && err.message === 'FORBIDDEN') {
        res.status(403).json({ error: 'غير مسموح بتعديل هذه المهمة' });
        return;
      }
      res.status(500).json({ error: 'تعذر تحديث المهمة' });
    }
  });

  app.delete('/api/tasks/:id', requireAuth, requireAdmin, async (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id);
    try {
      await mutateDb((db) => {
        const task = db.tasks.find((t) => t.id === id && !t.deleted_at);
        if (!task) throw new Error('NOT_FOUND');
        task.deleted_at = new Date().toISOString();
        appendActivity(db, req.user!, 'delete', 'tasks', task.id, `حذف (أرشفة) المهمة: ${task.title}`);
      });
      res.json({ ok: true });
    } catch {
      res.status(404).json({ error: 'المهمة غير موجودة' });
    }
  });

  // --- Attendance ---
  app.get('/api/attendance', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = loadDb();
    const dateFilter = typeof req.query.date === 'string' ? req.query.date : getCairoTodayDate();
    if (req.user!.role === 'admin') {
      res.json(db.attendance.filter((a) => a.work_date === dateFilter));
      return;
    }
    res.json(db.attendance.filter((a) => a.work_date === dateFilter && a.user_id === req.user!.id));
  });

  app.post('/api/attendance/check-in', requireAuth, async (req: AuthenticatedRequest, res) => {
    const today = getCairoTodayDate();
    const record = await mutateDb((db) => {
      let existing = db.attendance.find((a) => a.user_id === req.user!.id && a.work_date === today);
      const now = new Date().toISOString();
      if (!existing) {
        existing = {
          id: crypto.randomUUID(),
          user_id: req.user!.id,
          work_date: today,
          check_in_at: now,
          check_out_at: null,
          status: 'حاضر',
        };
        db.attendance.unshift(existing);
      } else {
        existing.status = 'حاضر';
        if (!existing.check_in_at) existing.check_in_at = now;
      }
      appendActivity(db, req.user!, 'insert', 'attendance', existing.id, `سجّل حضور اليوم`);
      return existing;
    });
    res.json(record);
  });

  app.post('/api/attendance/check-out', requireAuth, async (req: AuthenticatedRequest, res) => {
    const today = getCairoTodayDate();
    const record = await mutateDb((db) => {
      let existing = db.attendance.find((a) => a.user_id === req.user!.id && a.work_date === today);
      const now = new Date().toISOString();
      if (!existing) {
        existing = {
          id: crypto.randomUUID(),
          user_id: req.user!.id,
          work_date: today,
          check_in_at: now,
          check_out_at: now,
          status: 'حاضر',
        };
        db.attendance.unshift(existing);
      } else {
        existing.check_out_at = now;
      }
      appendActivity(db, req.user!, 'update', 'attendance', existing.id, `سجّل انصراف اليوم`);
      return existing;
    });
    res.json(record);
  });

  app.post('/api/attendance/admin', requireAuth, requireAdmin, async (req: AuthenticatedRequest, res) => {
    const parsed = attendanceAdminSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'بيانات الحضور غير صحيحة' });
      return;
    }
    const record = await mutateDb((db) => {
      let existing = db.attendance.find(
        (a) => a.user_id === parsed.data.user_id && a.work_date === parsed.data.work_date
      );
      if (!existing) {
        existing = {
          id: crypto.randomUUID(),
          user_id: parsed.data.user_id,
          work_date: parsed.data.work_date,
          check_in_at: parsed.data.status === 'حاضر' ? new Date().toISOString() : null,
          check_out_at: null,
          status: parsed.data.status,
          note: parsed.data.note,
        };
        db.attendance.unshift(existing);
      } else {
        existing.status = parsed.data.status;
        existing.note = parsed.data.note;
      }
      const targetName = db.profiles.find((p) => p.id === parsed.data.user_id)?.full_name || 'موظف';
      appendActivity(
        db,
        req.user!,
        'update',
        'attendance',
        existing.id,
        `عدّل حالة حضور ${targetName} ليوم ${parsed.data.work_date} إلى (${parsed.data.status})`
      );
      return existing;
    });
    res.json(record);
  });

  // --- Activity Log (Admin sees all, Employee sees ONLY their own) ---
  app.get('/api/activity', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = loadDb();
    const list =
      req.user!.role === 'admin'
        ? db.activity_log
        : db.activity_log.filter((a) => a.actor_id === req.user!.id);
    res.json(list.slice(0, 200));
  });

  // --- Dashboard Overview ---
  app.get('/api/dashboard', requireAuth, async (req: AuthenticatedRequest, res) => {
    await mutateDb((db) => {
      ensureRecurringTasksForToday(db);
    });
    const db = loadDb();
    const today = getCairoTodayDate();
    const monthPrefix = getCairoMonthPrefix();
    const nowIso = new Date().toISOString();

    const activeClients = db.clients.filter((c) => !c.deleted_at);
    const activeUnits = db.units.filter((u) => !u.deleted_at);
    const activeDeals = db.deals.filter((d) => !d.deleted_at);
    const activeTasks = db.tasks
      .filter((t) => !t.deleted_at && !t.is_recurring)
      .map(computeTaskEffectiveStatus);

    const availableUnitsCount = activeUnits.filter((u) => u.status === 'متاحة').length;
    const completedDealsAll = activeDeals.filter((d) => d.stage === 'مكتمل');
    const completedDealsMonth = completedDealsAll.filter((d) => d.deal_date.startsWith(monthPrefix));

    // Commissions: Admin sees office total, Employee sees ONLY their own commissions
    const visibleCompletedDeals =
      req.user!.role === 'admin'
        ? completedDealsAll
        : completedDealsAll.filter((d) => d.employee_id === req.user!.id);
    const collectedCommissions = visibleCompletedDeals
      .filter((d) => d.commission_paid)
      .reduce((sum, d) => sum + (d.commission_amount ?? 0), 0);

    const visibleTasks =
      req.user!.role === 'admin'
        ? activeTasks
        : activeTasks.filter((t) => t.assigned_to === req.user!.id);
    const overdueTasks = visibleTasks.filter((t) => t.status === 'متأخر');

    const overdueFollowUpClients = activeClients.filter(
      (c) =>
        c.status !== 'تم التعاقد' &&
        c.status !== 'مغلق' &&
        c.next_follow_up &&
        c.next_follow_up < nowIso
    );

    const visibleLogs =
      req.user!.role === 'admin'
        ? db.activity_log.slice(0, 20)
        : db.activity_log.filter((a) => a.actor_id === req.user!.id).slice(0, 20);

    const staffRows =
      req.user!.role === 'admin'
        ? db.profiles.map((p) => {
            const att = db.attendance.find((a) => a.user_id === p.id && a.work_date === today);
            const lastAct = db.activity_log.find((a) => a.actor_id === p.id);
            const openTasksCount = activeTasks.filter(
              (t) => t.assigned_to === p.id && t.status !== 'تم'
            ).length;
            const dealsThisMonthCount = activeDeals.filter(
              (d) => d.employee_id === p.id && d.deal_date.startsWith(monthPrefix)
            ).length;
            return {
              id: p.id,
              full_name: p.full_name,
              role: p.role,
              is_active: p.is_active,
              attendance_status: att?.status ?? 'غير مسجل',
              check_in_at: att?.check_in_at ?? null,
              last_activity_summary: lastAct?.summary ?? 'لا يوجد نشاط مسجل بعد',
              last_activity_at: lastAct?.created_at ?? null,
              open_tasks_count: openTasksCount,
              deals_month_count: dealsThisMonthCount,
            };
          })
        : [];

    const myAttendance = db.attendance.find(
      (a) => a.user_id === req.user!.id && a.work_date === today
    );

    res.json({
      kpis: {
        clientsCount: activeClients.length,
        availableUnitsCount,
        totalUnitsCount: activeUnits.length,
        completedDealsMonthCount: completedDealsMonth.length,
        completedDealsTotalCount: completedDealsAll.length,
        collectedCommissions,
        overdueTasksCount: overdueTasks.length,
      },
      staffRows,
      recentActivity: visibleLogs,
      alerts: {
        overdueTasks: overdueTasks.slice(0, 6),
        overdueFollowUps: overdueFollowUpClients.slice(0, 6),
      },
      myAttendance: myAttendance ?? null,
      today,
    });
  });

  // --- CSV Export (UTF-8 BOM for Arabic Excel compatibility) ---
  app.get('/api/export/:entity', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = loadDb();
    const entity = req.params.entity;
    let headers: string[] = [];
    let rows: unknown[][] = [];

    if (entity === 'clients') {
      headers = ['الاسم', 'الهاتف', 'واتساب', 'النوع', 'الاهتمام', 'المدينة', 'الميزانية من', 'الميزانية إلى', 'الدفع', 'الحالة', 'المصدر', 'المناطق المفضلة'];
      rows = db.clients
        .filter((c) => !c.deleted_at)
        .map((c) => [
          c.full_name,
          c.phone,
          c.whatsapp || '',
          c.client_type,
          c.interest_type,
          c.city,
          c.budget_min,
          c.budget_max,
          c.payment_method,
          c.status,
          c.source,
          c.preferred_areas,
        ]);
    } else if (entity === 'units') {
      headers = ['العنوان', 'النوع', 'الغرض', 'المدينة', 'المنطقة', 'السعر', 'الحالة', 'المساحة م²', 'الغرف', 'الفدان', 'القيراط', 'المالك'];
      const ownerMap = new Map(db.owners.map((o) => [o.id, o.full_name]));
      rows = db.units
        .filter((u) => !u.deleted_at)
        .map((u) => [
          u.title,
          UNIT_TYPE_LABELS[u.unit_type] || u.unit_type,
          u.purpose === 'sale' ? 'بيع' : 'إيجار',
          u.city,
          u.area_name,
          u.price,
          u.status,
          u.area_sqm || '',
          u.rooms || '',
          u.feddan_count ?? '',
          u.qirat_count ?? '',
          ownerMap.get(u.owner_id) || '',
        ]);
    } else if (entity === 'deals') {
      headers = ['التاريخ', 'العميل', 'الوحدة', 'المرحلة', 'السعر المتفق عليه', 'العمولة', 'تم التحصيل', 'المسؤول'];
      const clientMap = new Map(db.clients.map((c) => [c.id, c.full_name]));
      const unitMap = new Map(db.units.map((u) => [u.id, u.title]));
      const staffMap = new Map(db.profiles.map((p) => [p.id, p.full_name]));
      rows = db.deals
        .filter((d) => !d.deleted_at)
        .map((d) => {
          const canSeeComm = req.user!.role === 'admin' || d.employee_id === req.user!.id;
          return [
            d.deal_date,
            clientMap.get(d.client_id) || '',
            unitMap.get(d.unit_id) || '',
            d.stage,
            d.agreed_price,
            canSeeComm ? d.commission_amount ?? 0 : 'محجوب',
            canSeeComm ? (d.commission_paid ? 'نعم' : 'لا') : 'محجوب',
            staffMap.get(d.employee_id) || '',
          ];
        });
    } else {
      res.status(400).json({ error: 'نوع التصدير غير مدعوم' });
      return;
    }

    const csv =
      '\uFEFF' +
      [headers, ...rows].map((r) => r.map(sanitizeCsvCell).join(',')).join('\r\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="alaql-${entity}-${getCairoTodayDate()}.csv"`);
    res.send(csv);
  });

  // --- AI Matching ---
  app.get('/api/ai/quota', requireAuth, (req: AuthenticatedRequest, res) => {
    const quota = getRemainingAiQuota(req.user!.id);
    const db = loadDb();
    const recent = db.ai_matches
      .filter((m) => m.user_id === req.user!.id)
      .slice(0, 10);
    res.json({
      ...quota,
      dailyLimit: AI_DAILY_LIMIT,
      recent,
    });
  });

  app.post('/api/ai/match', requireAuth, async (req: AuthenticatedRequest, res) => {
    const parsed = aiMatchRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'اكتب تفاصيل الطلب بشكل واضح' });
      return;
    }
    const db = loadDb();
    const client = parsed.data.clientId
      ? db.clients.find((c) => c.id === parsed.data.clientId && !c.deleted_at) ?? null
      : null;

    try {
      const result = await matchUnitsWithAI({
        userId: req.user!.id,
        queryText: parsed.data.queryText,
        clientContext: client,
      });
      res.json(result);
    } catch (err) {
      if (err instanceof Error && err.message.startsWith('QUOTA_EXCEEDED:')) {
        res.status(429).json({ error: err.message.replace('QUOTA_EXCEEDED:', '') });
        return;
      }
      res.status(500).json({ error: 'تعذر تنفيذ المطابقة الذكية حالياً' });
    }
  });

  // --- Vite Dev Middleware or Static Production Build ---
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Al-Aql Real Estate Office server running on port ${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
