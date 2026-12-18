-- ============================================================================
-- کاتالوگ تازهٔ نان تارت: نام‌ها، بسته‌بندی، قیمت‌ها، توضیحات، ترکیبات و یک عکس
-- ============================================================================

-- دستهٔ سنگک -----------------------------------------------------------------
insert into categories (id, name, slug, sort_order, description)
values (gen_random_uuid(), 'سنگک', 'sangak', 9, 'نان سنگک سنتی با آرد کامل')
on conflict (slug) do nothing;

-- محصولات (قیمت‌ها به تومان؛ قیمت ۰ یعنی «قیمت روز · تماس») -------------------
insert into products
  (category_id, name, slug, short_description, description, weight_grams, pieces_count, price, health_id,
   is_active, is_featured, is_new, is_popular, is_available_today, daily_stock, ingredients,
   meta_title, meta_description, published_at)
select
  c.id, v.name, v.slug, v.short_description, v.description, null::int, v.pieces_count, v.price,
  'دارای شناسهٔ بهداشتی', true, v.is_featured, v.is_new, v.is_popular, true, 0, v.ingredients,
  v.name || ' | نان تارت کاشمر — TART BREAD', v.short_description, now()
from (values
  ('tanoori', 'tanoori', 'نان تنوری با آرد کامل بسته ۳تایی',
   'سه عدد نان تنوری با آرد کامل، تازه از تنور',
   'نان تنوری با آرد کامل؛ پخت روزانه در تنور سنتی با پوستهٔ طلایی و عطر گندم. بستهٔ سه‌تایی با شناسهٔ بهداشتی و نظارت آزمایشگاه کنترل کیفیت مجتمع نان تارت.',
   3, 80000, 'آرد گندم کامل، آب، خمیرمایه، نمک', true, false, true),

  ('tanoori-wholewheat-5pack', 'tanoori', 'نان تنوری با آرد کامل بسته ۵تایی',
   'پنج عدد نان تنوری با آرد کامل، تازه از تنور',
   'نان تنوری با آرد کامل؛ پخت روزانه در تنور سنتی با پوستهٔ طلایی و عطر گندم. بستهٔ پنج‌تایی برای سفره‌های بزرگ‌تر، با شناسهٔ بهداشتی و نظارت آزمایشگاه کنترل کیفیت مجتمع نان تارت.',
   5, 130000, 'آرد گندم کامل، آب، خمیرمایه، نمک', true, false, false),

  ('baguette', 'baguette', 'نان باگت بسته چهارتایی',
   'چهار عدد نان باگت تازه با پوستهٔ ترد و مغز نرم',
   'نان باگت با پوستهٔ ترد و مغز نرم؛ بستهٔ چهارتایی. پخت روزانه با شناسهٔ بهداشتی و نظارت آزمایشگاه کنترل کیفیت مجتمع نان تارت.',
   4, 90000, 'آرد گندم، آب، خمیرمایه، نمک، شکر، روغن', true, false, false),

  ('half-baguette', 'baguette', 'نان نیم باگت بسته ۵تایی',
   'پنج عدد نان نیم باگت تازه با پوستهٔ طلایی و مغز نرم',
   'نان نیم باگت با پوستهٔ طلایی و مغز نرم؛ بستهٔ پنج‌تایی. پخت روزانه با شناسهٔ بهداشتی و نظارت آزمایشگاه کنترل کیفیت مجتمع نان تارت.',
   5, 55000, 'آرد گندم، آب، خمیرمایه، نمک، شکر', false, false, false),

  ('toast', 'toast', 'نان تست بسته یک عددی',
   'یک بسته نان تست حجیم با بافت نرم و یکدست',
   'نان تست حجیم با بافت نرم و یکدست؛ یک بسته. پخت روزانه با شناسهٔ بهداشتی و نظارت آزمایشگاه کنترل کیفیت مجتمع نان تارت.',
   1, 75000, 'آرد گندم، آب، شیر خشک، شکر، روغن، خمیرمایه، نمک', false, false, false),

  ('hamburger-buns', 'toast', 'نان همبرگری بسته ۴تایی',
   'چهار عدد نان همبرگری نرم با رویهٔ کنجد',
   'نان همبرگری نرم و یکدست با رویهٔ کنجد؛ بستهٔ چهارتایی. پخت روزانه با شناسهٔ بهداشتی و نظارت آزمایشگاه کنترل کیفیت مجتمع نان تارت.',
   4, 90000, 'آرد گندم، آب، شیر خشک، شکر، روغن، خمیرمایه، نمک، کنجد', false, true, false),

  ('fateer', 'fateer', 'نان فتیر بسته ۲تایی',
   'دو عدد فطیر سنتی کاشمر با طعم اصیل',
   'فطیر سنتی کاشمر با طعم اصیل و بافت لایه‌لایه؛ بستهٔ دو‌تایی. پخت روزانه با شناسهٔ بهداشتی و نظارت آزمایشگاه کنترل کیفیت مجتمع نان تارت.',
   2, 60000, 'آرد گندم، آب، شیر، شکر، روغن، خمیرمایه، نمک', false, false, false),

  ('pizza', 'pizza', 'نان پیتزا بسته ۴تایی',
   'چهار عدد پایهٔ پیتزای خانگی نرم و خوش‌عطر',
   'نان پیتزا با پایهٔ نرم و خوش‌عطر؛ بستهٔ چهارتایی. پخت روزانه با شناسهٔ بهداشتی و نظارت آزمایشگاه کنترل کیفیت مجتمع نان تارت.',
   4, 110000, 'آرد گندم، آب، شکر، روغن، خمیرمایه، نمک', false, false, false),

  ('sangak-plain', 'sangak', 'نان سنگک ساده با آرد کامل',
   'سنگک سنتی پخت‌شده در تنور با آرد کامل',
   'نان سنگک سنتی با آرد کامل؛ پخت روزانه در تنور با بافت متخلخل. دارای شناسهٔ بهداشتی و نظارت آزمایشگاه کنترل کیفیت مجتمع نان تارت.',
   1, 50000, 'آرد گندم کامل، آب، خمیرمایه، نمک', false, false, true),

  ('sangak-sesame', 'sangak', 'نان سنگک دو رو کنجد با آرد کامل',
   'سنگک دو رو کنجد با آرد کامل و عطر کنجد تازه',
   'نان سنگک سنتی با آرد کامل و کنجد روی هر دو طرف؛ پخت روزانه در تنور. دارای شناسهٔ بهداشتی و نظارت آزمایشگاه کنترل کیفیت مجتمع نان تارت.',
   1, 75000, 'آرد گندم کامل، آب، خمیرمایه، نمک، کنجد', true, false, false)
) as v(slug, category_slug, name, short_description, description, pieces_count, price, ingredients, is_featured, is_new, is_popular)
join categories c on c.slug = v.category_slug
on conflict (slug) do update set
  category_id = excluded.category_id,
  name = excluded.name,
  short_description = excluded.short_description,
  description = excluded.description,
  weight_grams = null,
  pieces_count = excluded.pieces_count,
  price = excluded.price,
  health_id = excluded.health_id,
  is_active = true,
  is_featured = excluded.is_featured,
  is_new = excluded.is_new,
  is_popular = excluded.is_popular,
  is_available_today = true,
  daily_stock = 0,
  ingredients = excluded.ingredients,
  meta_title = excluded.meta_title,
  meta_description = excluded.meta_description,
  published_at = coalesce(products.published_at, now());

-- محصولات قدیمی که در فهرست تازه نیستند از فروشگاه برداشته می‌شوند (تاریخچهٔ سفارش‌ها می‌ماند)
update products
  set is_active = false, is_featured = false
  where slug in ('lavash', 'roghani', 'wholegrain');

-- هر محصول فعال فقط یک عکس حرفه‌ای و تنها از خود محصول دارد --------------------
delete from product_images
where product_id in (
  select id from products
  where slug in ('tanoori', 'tanoori-wholewheat-5pack', 'baguette', 'half-baguette',
                 'toast', 'hamburger-buns', 'fateer', 'pizza', 'sangak-plain', 'sangak-sesame')
);

insert into product_images (product_id, url, alt_text, is_cover, sort_order)
select p.id, v.url, v.alt, true, 0
from (values
  ('tanoori', '/content/bread/tanoori-3.jpg', 'نان تنوری با آرد کامل بسته سه‌تایی'),
  ('tanoori-wholewheat-5pack', '/content/bread/tanoori-5.jpg', 'نان تنوری با آرد کامل بسته پنج‌تایی'),
  ('baguette', '/content/bread/baguette-4pack.jpg', 'نان باگت بسته چهارتایی'),
  ('half-baguette', '/content/bread/half-baguette.jpg', 'نان نیم باگت بسته پنج‌تایی'),
  ('toast', '/content/bread/toast.jpg', 'نان تست بسته یک عددی'),
  ('hamburger-buns', '/content/bread/hamburger-buns.jpg', 'نان همبرگری بسته چهارتایی'),
  ('fateer', '/content/bread/fatir.jpg', 'نان فتیر بسته دو‌تایی'),
  ('pizza', '/content/bread/pizza.jpg', 'نان پیتزا بسته چهارتایی'),
  ('sangak-plain', '/content/bread/sangak-plain.jpg', 'نان سنگک ساده با آرد کامل'),
  ('sangak-sesame', '/content/bread/sangak-sesame.jpg', 'نان سنگک دو رو کنجد با آرد کامل')
) as v(slug, url, alt)
join products p on p.slug = v.slug
where p.is_active = true;
