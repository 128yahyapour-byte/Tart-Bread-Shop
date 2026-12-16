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
# برنامه روی 0.0.0.0:3000 گوش می‌دهد (پورت پیش‌فرض لیارا)
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
# پوشهٔ فایل‌ها روی دیسک پایدار؛ لیارا دیسک را روی /data سوار می‌کند
ENV UPLOAD_DIR=/data/media
RUN mkdir -p /data/media/products /data/media/payment-receipts
RUN groupadd --system --gid 1001 nodejs && useradd --system --uid 1001 --gid nodejs nextjs \
  && chown -R nextjs:nodejs /data
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public
USER nextjs
EXPOSE 3000
CMD ["node", "server.js"]