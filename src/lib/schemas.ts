import { z } from 'zod';

export const passwordSchema = z
  .string()
  .min(10, 'Sandi minimal 10 karakter');

// Satu-satunya tempat nama peran ditulis. Samakan dengan ROLE di server/store.js.
export const ROLE = { OWNER: 'owner', PEGAWAI: 'pegawai' } as const;
export const roleSchema = z.enum([ROLE.OWNER, ROLE.PEGAWAI]);
export type Role = z.infer<typeof roleSchema>;
export const ROLES: readonly Role[] = roleSchema.options;
export const ROLE_LABEL: Record<Role, string> = { owner: 'Owner', pegawai: 'Pegawai' };

export const modeSchema = z.enum(['auto', 'manual', 'timer']);
export type BlowerMode = z.infer<typeof modeSchema>;

export const manualFanSchema = z.object({
  fan: z.boolean(),
  mode: z.literal('manual'),
});

// Bebas selama bisa diukur sensor SHT30. Samakan dengan server/thresholds.js.
const thresholdTemp = z.number().min(-40, 'Ambang minimal -40°C').max(125, 'Ambang maksimal 125°C');

export const thresholdSchema = z
  .object({ upper: thresholdTemp, lower: thresholdTemp })
  .refine((data) => data.upper > data.lower, {
    message: 'Ambang atas harus lebih tinggi dari ambang bawah',
    path: ['upper'],
  });

export const timerSchema = z.object({
  type: z.enum(['once', 'cycle']),
  onDuration: z
    .number()
    .min(0.5, 'Durasi nyala minimal 0.5 jam')
    .max(12, 'Durasi nyala maksimal 12 jam')
    .refine((v) => (v * 2) % 1 === 0, 'Harus kelipatan 0.5 jam'),
  offDuration: z
    .number()
    .min(0.5, 'Durasi mati minimal 0.5 jam')
    .max(24, 'Durasi mati maksimal 24 jam')
    .refine((v) => (v * 2) % 1 === 0, 'Harus kelipatan 0.5 jam')
    .optional(),
  safe: z.boolean().default(true),
});

export const inviteTokenSchema = z
  .string()
  .min(16, 'Token tidak valid')
  .regex(/^[a-zA-Z0-9_-]+$/, 'Format token tidak valid');

export const telegramCodeSchema = z
  .string()
  .length(6, 'Kode harus 6 karakter')
  .regex(/^[0-9]+$/, 'Kode harus berupa angka');

export const telemetryReadingSchema = z.object({
  t: z.number().min(-10).max(60),
  h: z.number().min(0).max(100),
});
