# Two images from one file:
#   runner (default): the Next.js standalone server for Cloud Run.
#   migrate: applies Prisma migrations, run as a Cloud Run job before each release.
# No secrets at build time. The runtime settings in .env.example come from the environment.

FROM node:24-slim AS deps
WORKDIR /app
# Match the npm that wrote package-lock.json. npm 11.21 rejects it for missing optional platform packages.
RUN npm install -g npm@11.5.1
COPY package.json package-lock.json prisma.config.ts ./
COPY prisma ./prisma
# Prisma reads DATABASE_URL when it loads its config, even to generate the client.
RUN DATABASE_URL=postgresql://build:build@localhost:5432/build npm ci

FROM deps AS migrate
# Prisma's schema engine needs OpenSSL, which the slim image leaves out.
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
CMD ["npx", "prisma", "migrate", "deploy"]

FROM deps AS build
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

FROM node:24-slim AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    HOSTNAME=0.0.0.0 \
    PORT=8080
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
USER node
EXPOSE 8080
CMD ["node", "server.js"]
