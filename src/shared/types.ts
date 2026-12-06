export type UserRole = 'admin' | 'employee';

export interface OfficeSettings {
  name: string;
  phone: string;
  address: string;
  logo_url: string;
  updated_at: string;
}

export interface Profile {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  role: UserRole;
  is_active: boolean;
  avatar_url?: string;
  created_at: string;
}

export type ClientType = 'مشتري' | 'مستأجر' | 'بائع' | 'مالك بيعرض';
export type InterestType = 'شقة' | 'أرض زراعية' | 'محل' | 'فيلا';
export type PaymentMethod = 'كاش' | 'تقسيط';
export type ClientSource = 'فيسبوك' | 'واتساب' | 'معرض' | 'توصية' | 'اتصال مباشر' | 'أخرى';
export type ClientStatus = 'جديد' | 'قيد المتابعة' | 'معاينة' | 'تفاوض' | 'تم التعاقد' | 'مغلق';

export interface Client {
  id: string;
  full_name: string;
  phone: string;
  phone_2?: string;
  whatsapp?: string;
  email?: string;
  national_id?: string;
  address?: string;
  governorate: string;
  city: string;
  client_type: ClientType;
  interest_type: InterestType;
  budget_min: number;
  budget_max: number;
  payment_method: PaymentMethod;
  preferred_areas: string;
  rooms_min?: number;
  area_min?: number;
  floor_pref?: string;
  finishing_pref?: string;
  notes?: string;
  source: ClientSource;
  status: ClientStatus;
  assigned_to: string;
  created_by: string;
  last_contact_at?: string;
  next_follow_up?: string;
  created_at: string;
  deleted_at?: string | null;
}

export interface Owner {
  id: string;
  full_name: string;
  phone: string;
  phone_2?: string;
  whatsapp?: string;
  address?: string;
  notes?: string;
  created_by: string;
  created_at: string;
  deleted_at?: string | null;
}

export type UnitType = 'apartment' | 'land' | 'shop' | 'villa';
export type UnitPurpose = 'sale' | 'rent';
export type UnitStatus = 'متاحة' | 'محجوزة' | 'مباعة' | 'مسحوبة';
export type FinishingType = 'طوب أحمر' | 'نصف تشطيب' | 'تشطيب كامل' | 'سوبر لوكس';
export type LandUseType = 'زراعي' | 'بناء';
export type WaterSourceType = 'ترعة' | 'بئر';
export type RoadAccessType = 'على طريق' | 'داخل';
export type DeedStatusType = 'شهر عقاري' | 'عقد ابتدائي' | 'وضع يد';

export interface Unit {
  id: string;
  owner_id: string;
  unit_type: UnitType;
  purpose: UnitPurpose;
  title: string;
  governorate: string;
  city: string;
  area_name: string;
  address?: string;
  price: number;
  is_negotiable: boolean;
  status: UnitStatus;
  description?: string;
  images: string[];
  created_by: string;
  created_at: string;
  deleted_at?: string | null;
  // Apartment / Villa / Shop fields
  floor?: number;
  rooms?: number;
  bathrooms?: number;
  area_sqm?: number;
  finishing?: FinishingType;
  has_elevator?: boolean;
  has_garage?: boolean;
  furnished?: boolean;
  year_built?: number;
  // Agricultural land fields
  feddan_count?: number;
  qirat_count?: number;
  plots_count?: number;
  land_use?: LandUseType;
  water_source?: WaterSourceType;
  road_access?: RoadAccessType;
  deed_status?: DeedStatusType;
  price_per_qirat?: number;
  total_price?: number;
}

export type DealStage = 'مبدئي' | 'معاينة' | 'تفاوض' | 'تعاقد' | 'مكتمل' | 'ملغي';

export interface Deal {
  id: string;
  client_id: string;
  unit_id: string;
  employee_id: string;
  stage: DealStage;
  agreed_price: number;
  commission_amount: number | null;
  commission_paid: boolean | null;
  deal_date: string;
  notes?: string;
  created_by: string;
  created_at: string;
  deleted_at?: string | null;
}

export type InteractionType = 'اتصال' | 'واتساب' | 'معاينة' | 'اجتماع';

export interface ClientInteraction {
  id: string;
  client_id: string;
  employee_id: string;
  type: InteractionType;
  notes: string;
  created_at: string;
}

export type TaskPriority = 'عادي' | 'مهم' | 'عاجل';
export type TaskStatus = 'جديد' | 'قيد التنفيذ' | 'تم' | 'متأخر';

export interface Task {
  id: string;
  title: string;
  description?: string;
  assigned_to: string;
  created_by: string;
  due_date: string;
  priority: TaskPriority;
  status: TaskStatus;
  completed_at?: string | null;
  is_recurring: boolean;
  recurrence_rule?: string;
  created_at: string;
  deleted_at?: string | null;
}

export interface ActivityLog {
  id: string;
  actor_id: string;
  actor_name: string;
  action: 'insert' | 'update' | 'delete';
  table_name: string;
  record_id: string;
  summary: string;
  created_at: string;
}

export type AttendanceStatus = 'حاضر' | 'إجازة' | 'غايب';

export interface AttendanceRecord {
  id: string;
  user_id: string;
  work_date: string;
  check_in_at?: string | null;
  check_out_at?: string | null;
  status: AttendanceStatus;
  note?: string;
}

export interface AIMatchItem {
  unit_id: string;
  score: number;
  reason: string;
  unit?: Unit;
}

export interface AIMatchResponse {
  matches: AIMatchItem[];
  summary: string;
  usedFallback: boolean;
  fallbackNotice?: string;
  remainingToday: number;
  dailyLimit: number;
  model: string;
}

export interface AIMatchLog {
  id: string;
  user_id: string;
  query_text: string;
  parsed_needs: Record<string, unknown>;
  results: AIMatchItem[];
  model: string;
  used_fallback: boolean;
  created_at: string;
}
