-- ============================================================================
-- ۰۰۴۲ — پیش‌تنظیم‌های دسترسی پنل (نقش‌های سفارشی قابل تعریف)
-- مدیر ارشد مجموعه‌های نام‌دار از مجوزهای دقیق می‌سازد (مثل «آشپزخانه» یا
-- «رسید») و روی حساب‌های تیم اعمال می‌کند؛ ویرایش یک پیش‌تنظیم دسترسی همهٔ
-- اعضای آن را هم‌زمان به‌روز می‌کند. حساب‌های اعمال‌شده preset_id می‌گیرند و
-- حذف پیش‌تنظیم دسترسی‌شان را به‌صورت رونوشت ثابت نگه می‌دارد.
-- ============================================================================

create table if not exists admin_permission_presets (
  id uuid primary key default gen_random_uuid(),
  name varchar(80) not null unique,
  description varchar(255),
  permissions jsonb not null default '[]'::jsonb,
  created_by uuid references admin_users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table admin_permission_presets enable row level security;

alter table admin_users
  add column if not exists preset_id uuid references admin_permission_presets(id) on delete set null;
