# ---- Build stage ----
FROM node:20-slim AS builder
WORKDIR /app

# node:20-slim (Debian-based) ships a compatible OpenSSL, unlike
# node:20-alpine, which causes Prisma's "failed to detect libssl" warning.
RUN apt-get update -y && apt-get install -y openssl && rm -rf /var/lib/apt/lists/*

# Copy package files AND the prisma schema before `npm install`, because
# Prisma's postinstall hook runs `prisma generate` automatically as part
# of `npm install` — it needs prisma/schema.prisma to already be present,
# not copied in afterward.
COPY package*.json ./
COPY prisma ./prisma
RUN npm install

# Now copy the rest of the source and build.
COPY . .
RUN npx prisma generate
RUN npm run build

# ---- Runtime stage ----
FROM node:20-slim AS runner
WORKDIR /app
RUN apt-get update -y && apt-get install -y openssl && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production

COPY --from=builder /app/next.config.js ./
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package*.json ./
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/public ./public

EXPOSE 3000
CMD ["npm", "run", "start"]
