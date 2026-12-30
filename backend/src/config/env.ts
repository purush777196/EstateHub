import 'dotenv/config';
import { z } from 'zod';

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  DATABASE_URL: z
    .string()
    .min(1, 'DATABASE_URL is required')
    .refine(
      (val) => val.startsWith('postgresql://') || val.startsWith('postgres://'),
      'DATABASE_URL must be a valid PostgreSQL connection string',
    ),
  FRONTEND_URL: z.string().min(1).default('http://localhost:5173'),
  API_PREFIX: z.string().startsWith('/').default('/api'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  AUTH_SECRET: z.string().min(16).optional(),
});

export type AppEnv = z.infer<typeof envSchema> & { AUTH_SECRET: string };

export function parseEnv(raw: Record<string, string | undefined>): AppEnv {
  const normalized: Record<string, string | undefined> = { ...raw };
  if (normalized.NODE_ENV === 'test' && !normalized.DATABASE_URL) {
    normalized.DATABASE_URL = 'postgresql://postgres:test@localhost:5432/estatehub_db';
  }
  const parsed = envSchema.safeParse(normalized);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }
  if (parsed.data.NODE_ENV === 'production' && !parsed.data.AUTH_SECRET) {
    throw new Error('Invalid environment configuration: AUTH_SECRET is required in production');
  }
  return {
    ...parsed.data,
    AUTH_SECRET: parsed.data.AUTH_SECRET ?? 'estatehub-dev-session-secret-change-in-prod',
  };
}

export const env: AppEnv = parseEnv(process.env);
