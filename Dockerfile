# Build stage
FROM node:26-alpine AS builder
# Node 26 is the only runtime package.json's engines field allows.

# Set working directory
WORKDIR /app

# Copy only the dependency manifests first so the install layer is cached
# independently of application source changes.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY prisma ./prisma

# Install pnpm
RUN npm install -g pnpm@12.25.1

# Install dependencies (skip prepare script to avoid husky issues)
RUN pnpm install --frozen-lockfile --ignore-scripts

# Copy remaining source code
COPY . .

# Build the application. Prisma Client generation is not a separate step here:
# package.json's `prebuild` script runs `prisma generate`, so an explicit
# `RUN pnpm prisma:generate` before this generated the identical client twice,
# in two layers.
RUN pnpm build

# Production stage
FROM node:26-alpine AS production

# Set working directory
WORKDIR /app

# Copy package files and prisma schema. prisma.config.ts is where Prisma 7
# reads the datasource URL from, so `prisma migrate deploy` (run from this image
# by docker-compose) cannot work without it.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml prisma.config.ts ./
COPY prisma ./prisma

# Install pnpm
RUN npm install -g pnpm@12.25.1

# Install only production dependencies, then generate the Prisma client.
# `prisma generate` creates its own output directory (src/generated/prisma), so
# no application source needs to be present here — copying src would only bust
# this layer's cache on every source edit.
# Skip prepare script (husky is dev-only)
RUN pnpm install --prod --frozen-lockfile --ignore-scripts && \
    pnpm prisma:generate

# Copy built application from builder stage
COPY --from=builder /app/dist ./dist

# Expose port
EXPOSE 4000

# Set environment to production
ENV NODE_ENV=production
ENV PORT=4000

# Start the server
CMD ["node", "dist/quinnjr.dev/server/server.mjs"]

