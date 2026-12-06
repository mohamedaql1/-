import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type {
  ActivityLog,
  AIMatchLog,
  AttendanceRecord,
  Client,
  ClientInteraction,
  Deal,
  OfficeSettings,
  Owner,
  Profile,
  Task,
  Unit,
} from '../src/shared/types.ts';
import { getCairoTodayDate } from '../src/shared/arabic.ts';

export interface StoredProfile extends Profile {
  password_hash: string;
}

export interface DatabaseSchema {
  office_settings: OfficeSettings;
  profiles: StoredProfile[];
  clients: Client[];
  owners: Owner[];
  units: Unit[];
  deals: Deal[];
  client_interactions: ClientInteraction[];
  tasks: Task[];
  activity_log: ActivityLog[];
  attendance: AttendanceRecord[];
  ai_matches: AIMatchLog[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'alaql-db.json');

function createEmptyDb(): DatabaseSchema {
  return {
    office_settings: {
      name: 'مكتب آل عقل للتسويق والاستثمار العقاري',
      phone: '01000000000',
      address: 'دسوق - كفر الشيخ - جمهورية مصر العربية',
      logo_url: '/src/assets/images/alaql_brand_logo_1796560099250.jpg',
      updated_at: new Date().toISOString(),
    },
    profiles: [],
    clients: [],
    owners: [],
    units: [],
    deals: [],
    client_interactions: [],
    tasks: [],
    activity_log: [],
    attendance: [],
    ai_matches: [],
  };
}

let writeChain: Promise<void> = Promise.resolve();
let dbCache: DatabaseSchema | null = null;

export function loadDb(): DatabaseSchema {
  if (dbCache) return dbCache;
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DB_FILE)) {
    dbCache = createEmptyDb();
    fs.writeFileSync(DB_FILE, JSON.stringify(dbCache, null, 2), 'utf8');
    return dbCache;
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<DatabaseSchema>;
    const base = createEmptyDb();
    dbCache = {
      office_settings: parsed.office_settings ?? base.office_settings,
      profiles: Array.isArray(parsed.profiles) ? parsed.profiles : [],
      clients: Array.isArray(parsed.clients) ? parsed.clients : [],
      owners: Array.isArray(parsed.owners) ? parsed.owners : [],
      units: Array.isArray(parsed.units) ? parsed.units : [],
      deals: Array.isArray(parsed.deals) ? parsed.deals : [],
      client_interactions: Array.isArray(parsed.client_interactions) ? parsed.client_interactions : [],
      tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
      activity_log: Array.isArray(parsed.activity_log) ? parsed.activity_log : [],
      attendance: Array.isArray(parsed.attendance) ? parsed.attendance : [],
      ai_matches: Array.isArray(parsed.ai_matches) ? parsed.ai_matches : [],
    };
    return dbCache;
  } catch {
    dbCache = createEmptyDb();
    return dbCache;
  }
}

export async function mutateDb<T>(fn: (db: DatabaseSchema) => T | Promise<T>): Promise<T> {
  let result!: T;
  writeChain = writeChain.then(async () => {
    const db = loadDb();
    result = await fn(db);
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = `${DB_FILE}.${crypto.randomUUID()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(db, null, 2), 'utf8');
    fs.renameSync(tmp, DB_FILE);
  });
  await writeChain;
  return result;
}

export function appendActivity(
  db: DatabaseSchema,
  actor: { id: string; full_name: string },
  action: 'insert' | 'update' | 'delete',
  tableName: string,
  recordId: string,
  summary: string
): void {
  db.activity_log.unshift({
    id: crypto.randomUUID(),
    actor_id: actor.id,
    actor_name: actor.full_name,
    action,
    table_name: tableName,
    record_id: recordId,
    summary,
    created_at: new Date().toISOString(),
  });
  if (db.activity_log.length > 2000) {
    db.activity_log.length = 2000;
  }
}

export function computeTaskEffectiveStatus(task: Task): Task {
  if (task.status === 'تم') return task;
  const today = getCairoTodayDate();
  const dueDay = task.due_date.slice(0, 10);
  if (dueDay < today) {
    return { ...task, status: 'متأخر' };
  }
  return task;
}

export function ensureRecurringTasksForToday(db: DatabaseSchema): boolean {
  const today = getCairoTodayDate();
  const templates = db.tasks.filter((t) => !t.deleted_at && t.is_recurring && t.recurrence_rule === 'daily');
  let added = false;

  for (const tpl of templates) {
    const alreadyExistsToday = db.tasks.some(
      (t) =>
        !t.deleted_at &&
        !t.is_recurring &&
        t.assigned_to === tpl.assigned_to &&
        t.title === tpl.title &&
        t.due_date.slice(0, 10) === today
    );
    if (!alreadyExistsToday && tpl.due_date.slice(0, 10) <= today) {
      db.tasks.unshift({
        id: crypto.randomUUID(),
        title: tpl.title,
        description: tpl.description,
        assigned_to: tpl.assigned_to,
        created_by: tpl.created_by,
        due_date: `${today}T10:00:00`,
        priority: tpl.priority,
        status: 'جديد',
        completed_at: null,
        is_recurring: false,
        recurrence_rule: undefined,
        created_at: new Date().toISOString(),
        deleted_at: null,
      });
      added = true;
    }
  }
  return added;
}

export function seedInitialSampleData(db: DatabaseSchema, admin: StoredProfile): void {
  const now = new Date();
  const today = getCairoTodayDate();
  const yesterdayDate = new Date(now.getTime() - 86400000).toISOString().slice(0, 10);
  const twoDaysAgo = new Date(now.getTime() - 2 * 86400000).toISOString();

  const owner1Id = crypto.randomUUID();
  const owner2Id = crypto.randomUUID();
  const owner3Id = crypto.randomUUID();

  db.owners.push(
    {
      id: owner1Id,
      full_name: 'الحاج محمود عبد الرحمن الشهاوي',
      phone: '01012345678',
      whatsapp: '01012345678',
      address: 'شارع الشركات - دسوق',
      notes: 'مالك عقارات وأبراج سكنية في دسوق - متعاون في المعاينات',
      created_by: admin.id,
      created_at: now.toISOString(),
      deleted_at: null,
    },
    {
      id: owner2Id,
      full_name: 'الأستاذ سعد إبراهيم الدسوقي',
      phone: '01123456789',
      whatsapp: '01123456789',
      address: 'قرية شباس الشهداء - مركز دسوق',
      notes: 'يمتلك مساحات أراضي زراعية على ترعة رئيسية',
      created_by: admin.id,
      created_at: now.toISOString(),
      deleted_at: null,
    },
    {
      id: owner3Id,
      full_name: 'المهندس طارق فتحي النجار',
      phone: '01234567890',
      whatsapp: '01234567890',
      address: 'تقسيم المحافظة - كفر الشيخ',
      notes: 'مهندس مقاولات - يقبل التفاوض الجاد',
      created_by: admin.id,
      created_at: now.toISOString(),
      deleted_at: null,
    }
  );

  const unit1Id = crypto.randomUUID();
  const unit2Id = crypto.randomUUID();
  const unit3Id = crypto.randomUUID();
  const unit4Id = crypto.randomUUID();
  const unit5Id = crypto.randomUUID();

  db.units.push(
    {
      id: unit1Id,
      owner_id: owner1Id,
      unit_type: 'apartment',
      purpose: 'sale',
      title: 'شقة 135م سوبر لوكس بشارع الاستاد - دسوق',
      governorate: 'كفر الشيخ',
      city: 'دسوق',
      area_name: 'شارع الاستاد',
      address: 'برج النخيل بجوار نادي دسوق الرياضي',
      price: 890000,
      is_negotiable: true,
      status: 'متاحة',
      description: 'شقة واجهة بحرية مشطبة سوبر لوكس، 3 غرف نوم + ريسبشن قطعتين + مطبخ وحمام، عدادات كاملة ومرخصة.',
      images: ['/src/assets/images/unit_apartment_desouk_1796560099778.jpg'],
      created_by: admin.id,
      created_at: now.toISOString(),
      deleted_at: null,
      floor: 6,
      rooms: 3,
      bathrooms: 2,
      area_sqm: 135,
      finishing: 'سوبر لوكس',
      has_elevator: true,
      has_garage: false,
      furnished: false,
      year_built: 2022,
    },
    {
      id: unit2Id,
      owner_id: owner2Id,
      unit_type: 'land',
      purpose: 'sale',
      title: 'أرض زراعية خصبة 3 فدان و12 قيراط على ترعة مباشرة - شباس',
      governorate: 'كفر الشيخ',
      city: 'شبا',
      area_name: 'طريق شباس الشهداء',
      address: 'زمام شباس الشهداء - ري بحاري دائم',
      price: 5460000,
      is_negotiable: true,
      status: 'متاحة',
      description: 'أرض طينية سوداء عالية الخصوبة قطعتين متجاورتين، تطل على طريق ممهد وترعة رئيسية، مسجلة شهر عقاري.',
      images: ['/src/assets/images/unit_farmland_delta_1796560099309.jpg'],
      created_by: admin.id,
      created_at: now.toISOString(),
      deleted_at: null,
      feddan_count: 3,
      qirat_count: 12,
      plots_count: 2,
      land_use: 'زراعي',
      water_source: 'ترعة',
      road_access: 'على طريق',
      deed_status: 'شهر عقاري',
      price_per_qirat: 65000,
      total_price: 5460000,
    },
    {
      id: unit3Id,
      owner_id: owner3Id,
      unit_type: 'villa',
      purpose: 'sale',
      title: 'فيلا مستقلة 320م بحديقة خاصة - تقسيم المحافظة كفر الشيخ',
      governorate: 'كفر الشيخ',
      city: 'كفر الشيخ',
      area_name: 'تقسيم المحافظة',
      address: 'شارع 12 تقسيم المحافظة',
      price: 4250000,
      is_negotiable: true,
      status: 'متاحة',
      description: 'فيلا دورين + روف مع حديقة أمامية وجراج خاص يتسع لسيارتين، تشطيب كامل حديث.',
      images: ['/src/assets/images/unit_villa_exterior_1796560100631.jpg'],
      created_by: admin.id,
      created_at: now.toISOString(),
      deleted_at: null,
      floor: 2,
      rooms: 5,
      bathrooms: 4,
      area_sqm: 320,
      finishing: 'تشطيب كامل',
      has_elevator: false,
      has_garage: true,
      furnished: false,
      year_built: 2024,
    },
    {
      id: unit4Id,
      owner_id: owner1Id,
      unit_type: 'apartment',
      purpose: 'sale',
      title: 'شقة 120م تشطيب كامل الدور الرابع - حي دحروج دسوق',
      governorate: 'كفر الشيخ',
      city: 'دسوق',
      area_name: 'حي دحروج',
      address: 'شارع الجمهورية المتفرع من دحروج',
      price: 780000,
      is_negotiable: true,
      status: 'متاحة',
      description: 'شقة 3 غرف نوم وصالة كبيرة، دور رابع أسانسير شغال، قريبة من المدارس والمواصلات.',
      images: ['/src/assets/images/unit_apartment_desouk_1796560099778.jpg'],
      created_by: admin.id,
      created_at: now.toISOString(),
      deleted_at: null,
      floor: 4,
      rooms: 3,
      bathrooms: 1,
      area_sqm: 120,
      finishing: 'تشطيب كامل',
      has_elevator: true,
      has_garage: false,
      furnished: false,
      year_built: 2020,
    },
    {
      id: unit5Id,
      owner_id: owner3Id,
      unit_type: 'shop',
      purpose: 'rent',
      title: 'محل تجاري 55م على شارع رئيسي - وسط دسوق',
      governorate: 'كفر الشيخ',
      city: 'دسوق',
      area_name: 'ميدان المحطة',
      address: 'شارع سعد زغلول الرئيسي',
      price: 9500,
      is_negotiable: false,
      status: 'متاحة',
      description: 'محل واجهة زجاج سيكوريت، مناسب لصيدلية أو مكتب هندسي أو توكيل تجاري.',
      images: [],
      created_by: admin.id,
      created_at: now.toISOString(),
      deleted_at: null,
      floor: 0,
      rooms: 1,
      bathrooms: 1,
      area_sqm: 55,
      finishing: 'سوبر لوكس',
      has_elevator: false,
      has_garage: false,
      furnished: false,
      year_built: 2021,
    }
  );

  const client1Id = crypto.randomUUID();
  const client2Id = crypto.randomUUID();
  const client3Id = crypto.randomUUID();

  db.clients.push(
    {
      id: client1Id,
      full_name: 'أحمد محمد العشري',
      phone: '01098765432',
      whatsapp: '01098765432',
      governorate: 'كفر الشيخ',
      city: 'دسوق',
      client_type: 'مشتري',
      interest_type: 'شقة',
      budget_min: 750000,
      budget_max: 950000,
      payment_method: 'كاش',
      preferred_areas: 'شارع الاستاد، حي دحروج، وسط دسوق',
      rooms_min: 3,
      area_min: 120,
      floor_pref: 'دور عالي بأسانسير',
      finishing_pref: 'سوبر لوكس',
      notes: 'عميل جاد وجاهز للمعاينة خلال هذا الأسبوع',
      source: 'فيسبوك',
      status: 'معاينة',
      assigned_to: admin.id,
      created_by: admin.id,
      last_contact_at: now.toISOString(),
      next_follow_up: `${today}T16:00:00`,
      created_at: now.toISOString(),
      deleted_at: null,
    },
    {
      id: client2Id,
      full_name: 'الحاج إبراهيم السعيد غانم',
      phone: '01065432198',
      whatsapp: '01065432198',
      governorate: 'كفر الشيخ',
      city: 'شبا',
      client_type: 'مشتري',
      interest_type: 'أرض زراعية',
      budget_min: 4500000,
      budget_max: 6000000,
      payment_method: 'كاش',
      preferred_areas: 'شباس، دسوق، طريق كفر الشيخ',
      notes: 'يبحث عن أرض مساحتها من 2 إلى 4 فدان ري بحاري وعقد مسجل',
      source: 'توصية',
      status: 'تفاوض',
      assigned_to: admin.id,
      created_by: admin.id,
      last_contact_at: twoDaysAgo,
      next_follow_up: `${yesterdayDate}T12:00:00`,
      created_at: twoDaysAgo,
      deleted_at: null,
    },
    {
      id: client3Id,
      full_name: 'د. كريم عبد الفتاح',
      phone: '01287654321',
      whatsapp: '01287654321',
      governorate: 'كفر الشيخ',
      city: 'دسوق',
      client_type: 'مستأجر',
      interest_type: 'محل',
      budget_min: 7000,
      budget_max: 12000,
      payment_method: 'كاش',
      preferred_areas: 'ميدان المحطة، شارع سعد زغلول',
      area_min: 45,
      notes: 'يبحث عن مقر عيادة أو مركز تحاليل',
      source: 'واتساب',
      status: 'جديد',
      assigned_to: admin.id,
      created_by: admin.id,
      last_contact_at: now.toISOString(),
      next_follow_up: `${today}T18:00:00`,
      created_at: now.toISOString(),
      deleted_at: null,
    }
  );

  db.client_interactions.push(
    {
      id: crypto.randomUUID(),
      client_id: client1Id,
      employee_id: admin.id,
      type: 'اتصال',
      notes: 'تم التواصل وتأكيد الميزانية حتى 950 ألف كاش وتحديد موعد معاينة شقة شارع الاستاد.',
      created_at: now.toISOString(),
    },
    {
      id: crypto.randomUUID(),
      client_id: client2Id,
      employee_id: admin.id,
      type: 'معاينة',
      notes: 'عاين أرض شباس وأعجب بموقعها على الترعة والطريق، جاري التفاوض على سعر القيراط.',
      created_at: twoDaysAgo,
    }
  );

  db.deals.push({
    id: crypto.randomUUID(),
    client_id: client2Id,
    unit_id: unit2Id,
    employee_id: admin.id,
    stage: 'تفاوض',
    agreed_price: 5300000,
    commission_amount: 106000,
    commission_paid: false,
    deal_date: today,
    notes: 'تفاوض مبدئي على 5,300,000 ج.م لدفع فوري',
    created_by: admin.id,
    created_at: now.toISOString(),
    deleted_at: null,
  });

  db.tasks.push(
    {
      id: crypto.randomUUID(),
      title: 'تأكيد موعد معاينة شقة شارع الاستاد مع أ. أحمد العشري',
      description: 'الاتصال بالمالك لتجهيز المفتاح الساعة 5 مساءً',
      assigned_to: admin.id,
      created_by: admin.id,
      due_date: `${today}T15:00:00`,
      priority: 'عاجل',
      status: 'قيد التنفيذ',
      completed_at: null,
      is_recurring: false,
      created_at: now.toISOString(),
      deleted_at: null,
    },
    {
      id: crypto.randomUUID(),
      title: 'مراجعة أوراق الشهر العقاري لأرض شباس',
      description: 'التأكد من شهادة التصرفات العقارية قبل جلسة التفاوض',
      assigned_to: admin.id,
      created_by: admin.id,
      due_date: `${yesterdayDate}T14:00:00`,
      priority: 'مهم',
      status: 'جديد',
      completed_at: null,
      is_recurring: false,
      created_at: twoDaysAgo,
      deleted_at: null,
    },
    {
      id: crypto.randomUUID(),
      title: 'متابعة العملاء الجدد والرد على رسائل واتساب',
      description: 'مهمة متكررة يومياً لمراجعة استفسارات اليوم',
      assigned_to: admin.id,
      created_by: admin.id,
      due_date: `${today}T10:00:00`,
      priority: 'عادي',
      status: 'جديد',
      completed_at: null,
      is_recurring: true,
      recurrence_rule: 'daily',
      created_at: now.toISOString(),
      deleted_at: null,
    }
  );

  db.attendance.push({
    id: crypto.randomUUID(),
    user_id: admin.id,
    work_date: today,
    check_in_at: now.toISOString(),
    check_out_at: null,
    status: 'حاضر',
    note: 'تفعيل النظام',
  });

  appendActivity(
    db,
    admin,
    'insert',
    'units',
    unit1Id,
    `تهيئة المكتب وإضافة 5 وحدات عقارية و3 عملاء للبدء السريع`
  );
}
