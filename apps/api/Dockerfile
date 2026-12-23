# node:slim (Debian) rather than alpine: Prisma needs OpenSSL, which is simplest here.
FROM node:20-slim AS build
RUN apt-get update -y && apt-get install -y openssl && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npx prisma generate && npm run build
# Build the /admin React bundle once, here, instead of on every start.
RUN NODE_ENV=production node dist/admin/bundle.js

FROM node:20-slim
RUN apt-get update -y && apt-get install -y openssl && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NODE_ENV=production
COPY package*.json ./
RUN npm ci --omit=dev
COPY --from=build /app/dist ./dist
COPY --from=build /app/node_modules/.prisma ./node_modules/.prisma
COPY prisma ./prisma
COPY admin-ui ./admin-ui
COPY --from=build /app/.adminjs ./.adminjs
ENV ADMIN_JS_SKIP_BUNDLE=true
EXPOSE 3000
# Applies committed migrations (needs DIRECT_URL), then starts the API on $PORT.
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/main.js"]
