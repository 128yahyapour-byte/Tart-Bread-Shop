-- ============================================================================
-- ورود مدیر با شمارهٔ موبایل (ورود با ایمیل در سایت وجود ندارد)
-- ============================================================================

-- ایمیل فقط برای سازگاری با داده‌های قبلی می‌ماند و دیگر برای ورود لازم نیست.
alter table admin_users alter column email drop not null;

-- حساب مدیر ارشد حسین یحیی‌پور با شمارهٔ موبایل ۰۹۳۵۸۴۲۴۴۰۲
update admin_users
  set phone = '09358424402',
      full_name = 'حسین یحیی پور'
  where id = (
    select id from admin_users where role = 'super_admin' order by created_at asc limit 1
  )
  and (phone is null or phone = '09358424402')
  and not exists (
    select 1 from admin_users other
    where other.phone = '09358424402' and other.id <> admin_users.id
  );

-- رمز نخست ورود مدیر ارشد «1234» است؛ با بازیابی پیامکی یا تغییر رمز قابل عوض‌شدن است.
update admin_users
  set password_hash = crypt('1234', gen_salt('bf', 12)),
      must_change_password = false,
      failed_login_attempts = 0,
      locked_until = null
  where phone = '09358424402'
    and role = 'super_admin';
