# SigapBalita — satu image Bun: build SolidJS, lalu serve API + SPA dari proses yang sama.
# Build:   podman build --format docker -t localhost/sigapbalita:latest .
#          (--format docker mempertahankan HEALTHCHECK; format OCI membuangnya)
# Jalan:   podman run -d --name sigapbalita -p 3000:3000 -v sigap-data:/data:U localhost/sigapbalita:latest
# Lihat bagian "Deployment (Podman)" di README.md sebelum menjalankan di server sungguhan.

# ── Stage build: frontend SolidJS (butuh devDependencies: vite) ──
FROM docker.io/oven/bun:1-slim AS build
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile
COPY . .
RUN bun run build:web

# ── Stage runtime: hanya yang dibutuhkan server ──
FROM docker.io/oven/bun:1-slim AS runtime
WORKDIR /app
COPY package.json bun.lock ./
# Prune paket tipe/kompiler yang ikut terbawa dependensi produksi
# (peer opsional elysia menarik typescript; @types/bun-types hanya tipe).
# Runtime Bun mengeksekusi .ts langsung dan tidak membutuhkan ketiganya —
# diverifikasi dengan smoke container sesudah pemangkasan ini.
RUN bun install --frozen-lockfile --production \
  && rm -rf node_modules/typescript node_modules/bun-types node_modules/@types /root/.bun/install/cache
COPY --from=build /app/dist ./dist
# tsconfig membawa alias @server/@shared yang dipakai import server;
# tanpa file ini Bun runtime tidak bisa menyelesaikan modul alias.
COPY tsconfig.json ./
COPY src/server ./src/server
COPY src/shared ./src/shared
COPY sample-data ./sample-data

# Default aman: provider simulasi (tidak ada WA sungguhan) sampai operator
# secara eksplisit menyetel WHATSAPP_PROVIDER=baileys.
ENV NODE_ENV=production \
    PORT=3000 \
    DATABASE_PATH=/data/app.db \
    BAILEYS_AUTH_DIR=/data/baileys-auth \
    WHATSAPP_PROVIDER=simulated

RUN mkdir -p /data && chown -R bun:bun /data
USER bun
VOLUME ["/data"]
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD bun -e "const r = await fetch('http://localhost:3000/health'); process.exit(r.ok ? 0 : 1)"

CMD ["bun", "src/server/index.ts"]
