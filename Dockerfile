# مجتمع نان تارت — تصویر یکپارچهٔ پلتفرم (گردو؛ و در صورت نیاز سرور شخصی/VPS)
# یک اپ، یک پایگاه‌داده: nginx جلوی همه چیز می‌ایستد — فروشگاه Next روی
# 127.0.0.1:3001 از پشت پرده سرو می‌شود و سایت‌های استاتیک دیگر (حاج‌محمود،
# وکیل، نهال، ۱۲۸ی) مستقیم از nginx. هر پروژه دامنهٔ خودش را دارد و داده‌ها
# روی Postgres سرور با پایگاه‌داده‌های جدا تفکیک می‌شوند.
FROM node:20-slim AS base
WORKDIR /app

FROM base AS deps
COPY package.json package-lock.json* ./
RUN npm install --no-audit --no-fund

FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

FROM node:20-slim AS runner
WORKDIR /app
# nginx جلوی همهٔ دامنه‌ها روی پورت روتر لیارا (PORT، پیش‌فرض ۳۰۰۰) می‌ایستد
# و فروشگاه Next را روی ۱۲۷.۰.۰.۱:۳۰۰۱ پشت پرده سرو می‌کند.
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 STORE_PORT=3001
# پوشهٔ فایل‌ها روی دیسک پایدار؛ لیارا دیسک را روی /data سوار می‌کند
ENV UPLOAD_DIR=/data/media
# پشتیبان‌های روزانهٔ پایگاه‌داده روی همان دیسک (gzip، ۳۰ روز)
ENV BACKUP_DIR=/data/backups
# nginx و supervisor و pg_dump و psql نسخهٔ ۱۸ برای Postgres سرور
# کلید مخزن PGDG از خود مخزن کپی می‌شود تا ساخت ایمیج به دانلود از postgresql.org وابسته نباشد
COPY deploy/pgdg.asc /usr/share/postgresql-common/pgdg/apt.postgresql.org.asc
RUN apt-get -o Acquire::Retries=5 update \
  && apt-get -o Acquire::Retries=5 install -y --no-install-recommends nginx supervisor ca-certificates gnupg \
  && echo "deb [signed-by=/usr/share/postgresql-common/pgdg/apt.postgresql.org.asc] https://apt.postgresql.org/pub/repos/apt bookworm-pgdg main" > /etc/apt/sources.list.d/pgdg.list \
  && apt-get -o Acquire::Retries=5 update \
  && apt-get -o Acquire::Retries=5 install -y --no-install-recommends postgresql-client-18 \
  && rm -rf /var/lib/apt/lists/* \
  && rm -f /etc/nginx/sites-enabled/default /etc/nginx/nginx.conf
RUN mkdir -p /data/media/products /data/media/payment-receipts /data/backups /var/log/supervisor
# سایت‌های استاتیک خانواده (هر کدام دامنهٔ خودش را دارد)
COPY store-sites /usr/share/nginx/html
# پیکربندی پلتفرم: nginx جلو، supervisor دو برنامه (nginx + فروشگاه Next)
COPY nginx-platform.conf /etc/nginx/nginx.conf
COPY supervisord.conf /etc/supervisor/conf.d/supervisord.conf
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public
COPY --from=builder /app/data ./data
COPY --from=builder /app/scripts ./scripts
EXPOSE 3000
# نقطهٔ ورود مشروط: بدون PLATFORM_NGINX=1 فقط فروشگاه Next روی $PORT بالا می‌آید
# (پیش‌نمایش و حالت قدیم)؛ روی اپ لیارا با PLATFORM_NGINX=1، nginx جلو می‌ایستد.
CMD ["node", "scripts/entrypoint.mjs"]