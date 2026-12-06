-- =============================================================================
-- مكتب آل عقل للتسويق والاستثمار العقاري
-- Supabase PostgreSQL Migration: الجداول الأساسية + Triggers + Row Level Security
-- شغّل هذا الملف مرة واحدة من: Supabase Dashboard -> SQL Editor -> New Query -> Run
-- =============================================================================

create extension if not exists "pgcrypto";

-- 1. جدول إعدادات المكتب
create table if not exists public.office_settings (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'مكتب آل عقل للتسويق والاستثمار العقاري',
  phone text not null default '',
  address text not null default '',
  logo_url text default '/logo.png',
  updated_at timestamptz not null default now()
);

-- 2. جدول بيانات الموظفين (مرتبط بـ auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default 'مستخدم جديد',
  phone text not null default '',
  role text not null default 'employee' check (role in ('admin', 'employee')),
  is_active boolean not null default true,
  avatar_url text,
  created_at timestamptz not null default now()
);

-- دالة مساعدة لمعرفة دور المستخدم الحالي بدون تكرار لا نهائي في RLS
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin' and is_active = true
  );
$$;

create or replace function public.is_active_staff()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and is_active = true
  );
$$;

-- Trigger لإنشاء صف في profiles تلقائياً عند إضافة مستخدم في auth.users
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, phone, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)),
    coalesce(new.raw_user_meta_data->>'phone', ''),
    'employee'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 3. جدول الملاك
create table if not exists public.owners (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  phone text not null,
  phone_2 text,
  whatsapp text,
  address text,
  notes text,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- 4. جدول العملاء
create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  phone text not null,
  phone_2 text,
  whatsapp text,
  email text,
  national_id text,
  address text,
  governorate text not null default 'كفر الشيخ',
  city text not null default 'دسوق',
  client_type text not null check (client_type in ('مشتري', 'مستأجر', 'بائع', 'مالك بيعرض')),
  interest_type text not null check (interest_type in ('شقة', 'أرض زراعية', 'محل', 'فيلا')),
  budget_min numeric not null default 0,
  budget_max numeric not null default 0,
  payment_method text not null default 'كاش' check (payment_method in ('كاش', 'تقسيط')),
  preferred_areas text default '',
  rooms_min int,
  area_min numeric,
  floor_pref text,
  finishing_pref text,
  notes text,
  source text not null default 'اتصال مباشر',
  status text not null default 'جديد' check (status in ('جديد', 'قيد المتابعة', 'معاينة', 'تفاوض', 'تم التعاقد', 'مغلق')),
  assigned_to uuid not null references public.profiles(id),
  created_by uuid not null references public.profiles(id),
  last_contact_at timestamptz default now(),
  next_follow_up timestamptz,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- 5. جدول الوحدات (شقق + أراضي زراعية + فيلات + محلات)
create table if not exists public.units (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.owners(id),
  unit_type text not null check (unit_type in ('apartment', 'land', 'shop', 'villa')),
  purpose text not null check (purpose in ('sale', 'rent')),
  title text not null,
  governorate text not null default 'كفر الشيخ',
  city text not null default 'دسوق',
  area_name text not null,
  address text,
  price numeric not null default 0,
  is_negotiable boolean not null default true,
  status text not null default 'متاحة' check (status in ('متاحة', 'محجوزة', 'مباعة', 'مسحوبة')),
  description text,
  images jsonb not null default '[]'::jsonb,
  -- حقول الشقق / الفيلات
  floor int,
  rooms int,
  bathrooms int,
  area_sqm numeric,
  finishing text,
  has_elevator boolean default false,
  has_garage boolean default false,
  furnished boolean default false,
  year_built int,
  -- حقول الأراضي الزراعية
  feddan_count numeric,
  qirat_count numeric,
  plots_count int,
  land_use text,
  water_source text,
  road_access text,
  deed_status text,
  price_per_qirat numeric,
  total_price numeric,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- 6. جدول الديلز
create table if not exists public.deals (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id),
  unit_id uuid not null references public.units(id),
  employee_id uuid not null references public.profiles(id),
  stage text not null default 'مبدئي' check (stage in ('مبدئي', 'معاينة', 'تفاوض', 'تعاقد', 'مكتمل', 'ملغي')),
  agreed_price numeric not null default 0,
  commission_amount numeric not null default 0,
  commission_paid boolean not null default false,
  deal_date date not null default current_date,
  notes text,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- 7. جدول سجل متابعات العملاء
create table if not exists public.client_interactions (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id),
  employee_id uuid not null references public.profiles(id),
  type text not null check (type in ('اتصال', 'واتساب', 'معاينة', 'اجتماع')),
  notes text not null,
  created_at timestamptz not null default now()
);

create or replace function public.update_client_last_contact()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.clients set last_contact_at = new.created_at where id = new.client_id;
  return new;
end;
$$;

drop trigger if exists on_interaction_created on public.client_interactions;
create trigger on_interaction_created
  after insert on public.client_interactions
  for each row execute function public.update_client_last_contact();

-- 8. جدول المهام اليومية
create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  assigned_to uuid not null references public.profiles(id),
  created_by uuid not null references public.profiles(id),
  due_date timestamptz not null,
  priority text not null default 'عادي' check (priority in ('عادي', 'مهم', 'عاجل')),
  status text not null default 'جديد' check (status in ('جديد', 'قيد التنفيذ', 'تم', 'متأخر')),
  completed_at timestamptz,
  is_recurring boolean not null default false,
  recurrence_rule text,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- 9. جدول الحضور اليومي
create table if not exists public.attendance (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id),
  work_date date not null default current_date,
  check_in_at timestamptz,
  check_out_at timestamptz,
  status text not null default 'حاضر' check (status in ('حاضر', 'إجازة', 'غايب')),
  note text,
  unique (user_id, work_date)
);

-- 10. جدول سجل النشاط التلقائي (من الداتابيز مباشرة)
create table if not exists public.activity_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id),
  actor_name text not null,
  action text not null check (action in ('insert', 'update', 'delete')),
  table_name text not null,
  record_id uuid not null,
  summary text not null,
  created_at timestamptz not null default now()
);

create or replace function public.log_table_activity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor_id uuid;
  v_actor_name text;
  v_action text;
  v_record_id uuid;
  v_summary text;
begin
  v_actor_id := auth.uid();
  select full_name into v_actor_name from public.profiles where id = v_actor_id;
  v_actor_name := coalesce(v_actor_name, 'النظام');

  if tg_op = 'INSERT' then
    v_action := 'insert';
    v_record_id := new.id;
  elsif tg_op = 'UPDATE' then
    if old.deleted_at is null and new.deleted_at is not null then
      v_action := 'delete';
    else
      v_action := 'update';
    end if;
    v_record_id := new.id;
  end if;

  v_summary := tg_table_name || ' (' || v_action || ')';
  insert into public.activity_log (actor_id, actor_name, action, table_name, record_id, summary)
  values (v_actor_id, v_actor_name, v_action, tg_table_name, v_record_id, v_summary);

  return new;
end;
$$;

-- 11. جدول سجل عمليات الـAI
create table if not exists public.ai_matches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id),
  query_text text not null,
  parsed_needs jsonb not null default '{}'::jsonb,
  results jsonb not null default '[]'::jsonb,
  model text not null,
  created_at timestamptz not null default now()
);

-- =============================================================================
-- تفعيل Row Level Security (RLS) على جميع الجداول
-- =============================================================================
alter table public.office_settings enable row level security;
alter table public.profiles enable row level security;
alter table public.owners enable row level security;
alter table public.clients enable row level security;
alter table public.units enable row level security;
alter table public.deals enable row level security;
alter table public.client_interactions enable row level security;
alter table public.tasks enable row level security;
alter table public.attendance enable row level security;
alter table public.activity_log enable row level security;
alter table public.ai_matches enable row level security;

-- Policies: profiles
create policy "staff_read_profiles" on public.profiles
  for select using (public.is_active_staff());
create policy "admin_manage_profiles" on public.profiles
  for all using (public.is_admin()) with check (public.is_admin());

-- Policies: office_settings
create policy "staff_read_office" on public.office_settings
  for select using (public.is_active_staff());
create policy "admin_write_office" on public.office_settings
  for all using (public.is_admin()) with check (public.is_admin());

-- Policies: clients
create policy "staff_read_clients" on public.clients
  for select using (public.is_active_staff() and deleted_at is null);
create policy "staff_insert_clients" on public.clients
  for insert with check (public.is_active_staff() and created_by = auth.uid());
create policy "owner_or_admin_update_clients" on public.clients
  for update using (
    public.is_admin() or (public.is_active_staff() and (created_by = auth.uid() or assigned_to = auth.uid()) and deleted_at is null)
  );

-- Policies: owners
create policy "staff_read_owners" on public.owners
  for select using (public.is_active_staff() and deleted_at is null);
create policy "staff_insert_owners" on public.owners
  for insert with check (public.is_active_staff() and created_by = auth.uid());
create policy "owner_or_admin_update_owners" on public.owners
  for update using (
    public.is_admin() or (public.is_active_staff() and created_by = auth.uid() and deleted_at is null)
  );

-- Policies: units
create policy "staff_read_units" on public.units
  for select using (public.is_active_staff() and deleted_at is null);
create policy "staff_insert_units" on public.units
  for insert with check (public.is_active_staff() and created_by = auth.uid());
create policy "owner_or_admin_update_units" on public.units
  for update using (
    public.is_admin() or (public.is_active_staff() and created_by = auth.uid() and deleted_at is null)
  );

-- Policies: deals (يرى الموظف الديلز الخاصة به، والأدمن يرى الجميع)
create policy "read_deals_role_based" on public.deals
  for select using (
    deleted_at is null and (public.is_admin() or (public.is_active_staff() and employee_id = auth.uid()))
  );
create policy "staff_insert_deals" on public.deals
  for insert with check (public.is_active_staff() and created_by = auth.uid());
create policy "update_deals_role_based" on public.deals
  for update using (
    public.is_admin() or (public.is_active_staff() and employee_id = auth.uid() and deleted_at is null)
  );

-- Policies: tasks
create policy "read_tasks_role_based" on public.tasks
  for select using (
    deleted_at is null and (public.is_admin() or (public.is_active_staff() and assigned_to = auth.uid()))
  );
create policy "admin_manage_tasks" on public.tasks
  for insert with check (public.is_admin());
create policy "employee_complete_own_tasks" on public.tasks
  for update using (
    public.is_admin() or (public.is_active_staff() and assigned_to = auth.uid())
  );

-- Policies: activity_log
create policy "read_activity_role_based" on public.activity_log
  for select using (public.is_admin() or (public.is_active_staff() and actor_id = auth.uid()));

-- Policies: attendance
create policy "read_attendance_role_based" on public.attendance
  for select using (public.is_admin() or (public.is_active_staff() and user_id = auth.uid()));
create policy "self_checkin_attendance" on public.attendance
  for insert with check (public.is_active_staff() and user_id = auth.uid());
create policy "admin_or_self_update_attendance" on public.attendance
  for update using (public.is_admin() or (public.is_active_staff() and user_id = auth.uid()));

-- Policies: ai_matches
create policy "read_own_ai_matches" on public.ai_matches
  for select using (public.is_admin() or user_id = auth.uid());
create policy "insert_own_ai_matches" on public.ai_matches
  for insert with check (public.is_active_staff() and user_id = auth.uid());

-- لتحويل أول مستخدم إلى Admin بعد تسجيله من Authentication -> Users:
-- update public.profiles set role = 'admin' where id = 'UUID_المستخدم_هنا';
