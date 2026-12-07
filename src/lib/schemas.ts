import { z } from 'zod';

export const emailSchema = z
  .string()
  .email('Format email tidak valid')
  .max(254, 'Email maksimal 254 karakter')
  .transform((val) => val.toLowerCase().trim());

export const passwordSchema = z
  .string()
  .min(10, 'Sandi minimal 10 karakter');

export const roleSchema = z.enum(['owner', 'operator', 'pengamat']);
export type Role = z.infer<typeof roleSchema>;

export const modeSchema = z.enum(['auto', 'manual', 'timer']);
export type BlowerMode = z.infer<typeof modeSchema>;

export const manualFanSchema = z.object({
  fan: z.boolean(),
  mode: z.literal('manual'),
});

export const thresholdSchema = z
  .object({
    upper: z.number().int().min(18, 'Ambang atas minimal 18°C').max(40, 'Ambang atas maksimal 40°C'),
    lower: z.number().int().min(15, 'Ambang bawah minimal 15°C').max(37, 'Ambang bawah maksimal 37°C'),
  })
  .refine((data) => data.upper - data.lower >= 3, {
    message: 'Ambang atas harus lebih tinggi dari ambang bawah minimal 3°C',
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
