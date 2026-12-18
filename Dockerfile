# مجتمع نان تارت — تصویر Docker برای اپ لیارا (۱۲۸۱۲۸)
# پایگاه‌داده: Postgres روی سرور خودمان (فقط DATABASE_URL)
# فایل‌ها: دیسک متصل به اپ در /data (UPLOAD_DIR=/data/media)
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
# برنامه روی 0.0.0.0 گوش می‌دهد؛ پورت از PORT محیطی می‌آید (پیش‌نمایش ۸۰۸۰) و
# بدون آن Next روی ۳۰۰۰ (پورت پیش‌فرض لیارا) گوش می‌دهد.
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0
# پوشهٔ فایل‌ها روی دیسک پایدار؛ لیارا دیسک را روی /data سوار می‌کند
ENV UPLOAD_DIR=/data/media
# پشتیبان‌های روزانهٔ پایگاه‌داده روی همان دیسک (gzip، ۳۰ روز)
ENV BACKUP_DIR=/data/backups
# pg_dump و psql نسخهٔ ۱۸ برای Postgres 18 سرور (پشتیبان روزانه و تست بازیابی)
RUN apt-get update \
  && apt-get install -y --no-install-recommends curl ca-certificates gnupg \
  && install -d /usr/share/postgresql-common/pgdg \
  && curl -fsSL -o /usr/share/postgresql-common/pgdg/apt.postgresql.org.asc https://www.postgresql.org/media/keys/ACCC4CF8.asc \
  && echo "deb [signed-by=/usr/share/postgresql-common/pgdg/apt.postgresql.org.asc] https://apt.postgresql.org/pub/repos/apt bookworm-pgdg main" > /etc/apt/sources.list.d/pgdg.list \
  && apt-get update \
  && apt-get install -y --no-install-recommends postgresql-client-18 \
  && rm -rf /var/lib/apt/lists/*
RUN mkdir -p /data/media/products /data/media/payment-receipts /data/backups
RUN groupadd --system --gid 1001 nodejs && useradd --system --uid 1001 --gid nodejs nextjs \
  && chown -R nextjs:nodejs /data
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public
COPY --from=builder /app/data ./data
COPY --from=builder /app/scripts ./scripts
USER nextjs
EXPOSE 3000
# زمان‌بند پشتیبان‌گیری روزانه در کنار سرور Next بالا می‌آید
CMD ["node", "scripts/start-with-backup.mjs"]