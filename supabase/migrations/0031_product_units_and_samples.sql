-- ============================================================================
-- ۰۰۳۱ — واحد فروش محصول و نمونهٔ مقدار وزن، ترکیبات و قیمت برای محصولات فعلی
-- واحد فقط یکی از «بسته»، «عدد» یا «کیلو» (یا خالی) است.
-- ============================================================================

alter table products add column if not exists unit varchar(20);

alter table products drop constraint if exists products_unit_check;
alter table products add constraint products_unit_check
  check (unit is null or unit in ('بسته', 'عدد', 'کیلو'));

-- واحد نمونه برای محصولات فعلی: بسته‌های چندعددی «بسته» و نان‌های تکی «عدد».
update products
set unit = case
  when coalesce(pieces_count, 1) > 1 then 'بسته'
  when slug in ('sangak-plain', 'sangak-sesame') then 'عدد'
  else coalesce(unit, 'عدد')
end
where is_active = true;

-- وزن نمونه بر اساس تعداد در بسته (هر عدد حدود ۳۰۰ گرم).
update products
set weight_grams = case
  when slug = 'tanoori' then 900
  when slug = 'tanoori-wholewheat-5pack' then 1500
  when slug = 'baguette' then 1200
  when slug = 'half-baguette' then 1000
  when slug = 'toast' then 400
  when slug = 'hamburger-buns' then 360
  when slug = 'fateer' then 500
  when slug = 'pizza' then 800
  when slug = 'sangak-plain' then 700
  when slug = 'sangak-sesame' then 750
  else greatest(coalesce(pieces_count, 1), 1) * 300
end
where is_active = true and weight_grams is null;

-- ترکیبات نمونه برای محصولاتی که ترکیبات ندارند.
update products
set ingredients = 'آرد گندم، آب، خمیرمایه، نمک'
where is_active = true and (ingredients is null or btrim(ingredients) = '');

-- قیمت نمونه برای محصولاتی که قیمتشان صفر است.
update products
set price = 50000
where is_active = true and price = 0;
