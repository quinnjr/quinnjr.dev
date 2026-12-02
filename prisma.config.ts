import { defineConfig } from 'prisma/config';

// Prisma 7 reads the connection URL from here instead of schema.prisma, and no
// longer loads .env files on its own: DATABASE_URL must be in the environment.
//
// `process.env` rather than prisma's `env()` helper on purpose: `env()` throws
// when the variable is unset, and `prisma generate` runs in Docker build stages
// and in CI where there is no database. Only migrate/introspect need the URL.
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
  datasource: {
    url: process.env['DATABASE_URL'],
  },
});
