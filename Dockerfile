# ╔══════════════════════════════════════════════════════════════════╗
# ║  SENSOR-GRID — Dockerfile multi-stage                           ║
# ║  Stage 1 : Build React con Vite (node:20-alpine)                ║
# ║  Stage 2 : Runtime Node.js + Python (node:20-alpine)            ║
# ╚══════════════════════════════════════════════════════════════════╝

# ── Stage 1: Build React con Vite ────────────────────────────────────────────
# Vite no tiene las incompatibilidades ajv/schema-utils de react-scripts@5.
FROM node:25-alpine AS react-builder

WORKDIR /build
COPY client/package*.json ./
RUN npm install
COPY client/ ./
RUN npm run build

# ── Stage 2: Imagen final de runtime ─────────────────────────────────────────
FROM node:25-alpine

LABEL org.opencontainers.image.title="sensor-grid"
LABEL org.opencontainers.image.description="IoT sensor monitoring node — Node.js + Python + SQLite"

# Instalar Python, supervisor, herramientas de compilación (para better-sqlite3)
RUN apk add --no-cache \
        python3 \
        py3-pip \
        py3-requests \
        sqlite \
        iputils \
        supervisor \
        build-base \
        python3-dev \
        linux-headers \
    && rm -rf /var/cache/apk/*

WORKDIR /app

# Instalar dependencias Node.js (mejor-sqlite3 requiere compilación nativa)
COPY server/package*.json ./
RUN npm install --omit=dev \
    && npm cache clean --force

# Copiar código fuente del servidor
COPY server/index.js ./

# Copiar agente Python
COPY agent/ ./agent/

# Copiar config de supervisor
COPY supervisord.conf /etc/supervisord.conf

# Copiar el build de React generado en Stage 1
COPY --from=react-builder /build/build ./public

# Directorio de datos SQLite
RUN mkdir -p /app/data /var/log/supervisor

EXPOSE 3000

CMD ["/usr/bin/supervisord", "-c", "/etc/supervisord.conf"]
