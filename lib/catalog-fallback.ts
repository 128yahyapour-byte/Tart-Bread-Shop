/**
 * ویترین جایگزین (آفلاین/پیش‌نمایش) وقتی DATABASE_URL در دسترس نیست.
 * روی سایت زنده، محصولات از پایگاه‌داده خوانده می‌شوند؛ این فهرست فقط
 * برای پیش‌نمایش و نمایش بدون اتصال است تا فروشگاه خالی نماند.
 */

export const fallbackCategories = [
  { id: "cat-tanoori", name: "تنوری", slug: "tanoori" },
  { id: "cat-baguette", name: "باگت", slug: "baguette" },
  { id: "cat-toast", name: "تست", slug: "toast" },
  { id: "cat-fateer", name: "فطیر", slug: "fateer" },
  { id: "cat-pizza", name: "پیتزا", slug: "pizza" },
  { id: "cat-sangak", name: "سنگک", slug: "sangak" }
];

function product(
  index: number,
  data: {
    slug: string;
    name: string;
    category_id: string;
    category_name: string;
    category_slug: string;
    price: number;
    pieces_count: number;
    short_description: string;
    description: string;
    ingredients: string;
    image: string;
    alt: string;
    is_featured?: boolean;
    is_new?: boolean;
    is_popular?: boolean;
  }
) {
  return {
    id: `00000000-0000-0000-0000-0000000000${String(index).padStart(2, "0")}`,
    name: data.name,
    slug: data.slug,
    short_description: data.short_description,
    description: data.description,
    price: data.price,
    health_id: "دارای شناسهٔ بهداشتی",
    is_active: true,
    is_available_today: true,
    daily_stock: 0,
    daily_stock_used: 0,
    daily_stock_date: null as string | null,
    min_order_qty: 1,
    max_order_qty: 20,
    pieces_count: data.pieces_count,
    weight_grams: null as number | null,
    ingredients: data.ingredients,
    is_featured: Boolean(data.is_featured),
    is_new: Boolean(data.is_new),
    is_popular: Boolean(data.is_popular),
    category_id: data.category_id,
    categories: { name: data.category_name, slug: data.category_slug },
    rating_average: 0,
    rating_count: 0,
    published_at: "2026-01-01T00:00:00.000Z",
    product_images: [{ url: `/content/bread/${data.image}`, alt_text: data.alt, is_cover: true, sort_order: 0 }]
  };
}

export const fallbackProducts = [
  product(1, {
    slug: "tanoori",
    name: "نان تنوری با آرد کامل بسته ۳تایی",
    category_id: "cat-tanoori",
    category_name: "تنوری",
    category_slug: "tanoori",
    price: 80000,
    pieces_count: 3,
    short_description: "سه عدد نان تنوری با آرد کامل، تازه از تنور",
    description: "نان تنوری با آرد کامل؛ پخت روزانه در تنور سنتی با پوستهٔ طلایی و عطر گندم. بستهٔ سه‌تایی با شناسهٔ بهداشتی.",
    ingredients: "آرد گندم کامل، آب، خمیرمایه، نمک",
    image: "tanoori-3.webp",
    alt: "نان تنوری با آرد کامل بسته سه‌تایی",
    is_featured: true,
    is_popular: true
  }),
  product(2, {
    slug: "tanoori-wholewheat-5pack",
    name: "نان تنوری با آرد کامل بسته ۵تایی",
    category_id: "cat-tanoori",
    category_name: "تنوری",
    category_slug: "tanoori",
    price: 130000,
    pieces_count: 5,
    short_description: "پنج عدد نان تنوری با آرد کامل، تازه از تنور",
    description: "نان تنوری با آرد کامل؛ پخت روزانه در تنور سنتی با پوستهٔ طلایی و عطر گندم. بستهٔ پنج‌تایی با شناسهٔ بهداشتی.",
    ingredients: "آرد گندم کامل، آب، خمیرمایه، نمک",
    image: "tanoori-5.webp",
    alt: "نان تنوری با آرد کامل بسته پنج‌تایی",
    is_featured: true
  }),
  product(3, {
    slug: "baguette",
    name: "نان باگت بسته چهارتایی",
    category_id: "cat-baguette",
    category_name: "باگت",
    category_slug: "baguette",
    price: 90000,
    pieces_count: 4,
    short_description: "چهار عدد نان باگت تازه با پوستهٔ ترد و مغز نرم",
    description: "نان باگت با پوستهٔ ترد و مغز نرم؛ بستهٔ چهارتایی. پخت روزانه با شناسهٔ بهداشتی.",
    ingredients: "آرد گندم، آب، خمیرمایه، نمک، شکر، روغن",
    image: "baguette-4pack.webp",
    alt: "نان باگت بسته چهارتایی"
  }),
  product(4, {
    slug: "half-baguette",
    name: "نان نیم باگت بسته ۵تایی",
    category_id: "cat-baguette",
    category_name: "باگت",
    category_slug: "baguette",
    price: 55000,
    pieces_count: 5,
    short_description: "پنج عدد نان نیم باگت تازه با پوستهٔ طلایی و مغز نرم",
    description: "نان نیم باگت با پوستهٔ طلایی و مغز نرم؛ بستهٔ پنج‌تایی. پخت روزانه با شناسهٔ بهداشتی.",
    ingredients: "آرد گندم، آب، خمیرمایه، نمک، شکر",
    image: "half-baguette.webp",
    alt: "نان نیم باگت بسته پنج‌تایی"
  }),
  product(5, {
    slug: "toast",
    name: "نان تست بسته یک عددی",
    category_id: "cat-toast",
    category_name: "تست",
    category_slug: "toast",
    price: 75000,
    pieces_count: 1,
    short_description: "یک بسته نان تست حجیم با بافت نرم و یکدست",
    description: "نان تست حجیم با بافت نرم و یکدست؛ یک بسته. پخت روزانه با شناسهٔ بهداشتی.",
    ingredients: "آرد گندم، آب، شیر خشک، شکر، روغن، خمیرمایه، نمک",
    image: "toast.webp",
    alt: "نان تست بسته یک عددی"
  }),
  product(6, {
    slug: "hamburger-buns",
    name: "نان همبرگری بسته ۴تایی",
    category_id: "cat-toast",
    category_name: "تست",
    category_slug: "toast",
    price: 90000,
    pieces_count: 4,
    short_description: "چهار عدد نان همبرگری نرم با رویهٔ کنجد",
    description: "نان همبرگری نرم و یکدست با رویهٔ کنجد؛ بستهٔ چهارتایی. پخت روزانه با شناسهٔ بهداشتی.",
    ingredients: "آرد گندم، آب، شیر خشک، شکر، روغن، خمیرمایه، نمک، کنجد",
    image: "hamburger-buns.webp",
    alt: "نان همبرگری بسته چهارتایی",
    is_new: true
  }),
  product(7, {
    slug: "fateer",
    name: "نان فتیر بسته ۲تایی",
    category_id: "cat-fateer",
    category_name: "فطیر",
    category_slug: "fateer",
    price: 60000,
    pieces_count: 2,
    short_description: "دو عدد فطیر سنتی کاشمر با طعم اصیل",
    description: "فطیر سنتی کاشمر با طعم اصیل و بافت لایه‌لایه؛ بستهٔ دو‌تایی. پخت روزانه با شناسهٔ بهداشتی.",
    ingredients: "آرد گندم، آب، شیر، شکر، روغن، خمیرمایه، نمک",
    image: "fatir.webp",
    alt: "نان فتیر بسته دو‌تایی"
  }),
  product(8, {
    slug: "pizza",
    name: "نان پیتزا بسته ۴تایی",
    category_id: "cat-pizza",
    category_name: "پیتزا",
    category_slug: "pizza",
    price: 110000,
    pieces_count: 4,
    short_description: "چهار عدد پایهٔ پیتزای خانگی نرم و خوش‌عطر",
    description: "نان پیتزا با پایهٔ نرم و خوش‌عطر؛ بستهٔ چهارتایی. پخت روزانه با شناسهٔ بهداشتی.",
    ingredients: "آرد گندم، آب، شکر، روغن، خمیرمایه، نمک",
    image: "pizza.webp",
    alt: "نان پیتزا بسته چهارتایی"
  }),
  product(9, {
    slug: "sangak-plain",
    name: "نان سنگک ساده با آرد کامل",
    category_id: "cat-sangak",
    category_name: "سنگک",
    category_slug: "sangak",
    price: 50000,
    pieces_count: 1,
    short_description: "سنگک سنتی پخت‌شده در تنور با آرد کامل",
    description: "نان سنگک سنتی با آرد کامل؛ پخت روزانه در تنور با بافت متخلخل. دارای شناسهٔ بهداشتی.",
    ingredients: "آرد گندم کامل، آب، خمیرمایه، نمک",
    image: "sangak-plain.webp",
    alt: "نان سنگک ساده با آرد کامل",
    is_popular: true
  }),
  product(10, {
    slug: "sangak-sesame",
    name: "نان سنگک دو رو کنجد با آرد کامل",
    category_id: "cat-sangak",
    category_name: "سنگک",
    category_slug: "sangak",
    price: 75000,
    pieces_count: 1,
    short_description: "سنگک دو رو کنجد با آرد کامل و عطر کنجد تازه",
    description: "نان سنگک سنتی با آرد کامل و کنجد روی هر دو طرف؛ پخت روزانه در تنور. دارای شناسهٔ بهداشتی.",
    ingredients: "آرد گندم کامل، آب، خمیرمایه، نمک، کنجد",
    image: "sangak-sesame.webp",
    alt: "نان سنگک دو رو کنجد با آرد کامل",
    is_featured: true
  })
];
