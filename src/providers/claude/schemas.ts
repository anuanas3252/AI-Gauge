import * as z from 'zod';

const windowSchema = z.object({
  utilization: z.number(),
  resets_at: z.string().nullish(),
  locked_reason: z.string().nullish(),
});

const limitSchema = z.object({
  kind: z.string(),
  group: z.string().optional(),
  percent: z.number().optional(),
  percent_precise: z.number().optional(),
  severity: z.string().optional(),
  resets_at: z.string().nullish(),
  scope: z
    .object({
      model: z.object({ display_name: z.string() }).optional(),
    })
    .nullish(),
  scope_key: z.string().nullish(),
  is_active: z.boolean().optional(),
});

const utilizationSchema = z.object({
  five_hour: windowSchema.nullish(),
  seven_day: windowSchema.nullish(),
  seven_day_opus: windowSchema.nullish(),
  seven_day_sonnet: windowSchema.nullish(),
  limits: z.array(limitSchema).optional(),
  meter: z
    .object({
      show_from: z.number().optional(),
      warning: z.number().optional(),
      critical: z.number().optional(),
    })
    .optional(),
  extra_usage: z
    .object({
      is_enabled: z.boolean().nullish(),
      spend_limit_reached: z.boolean().nullish(),
      monthly_limit: z.number().nullish(),
      used_credits: z.number().nullish(),
      currency: z.string().nullish(),
    })
    .optional(),
  spend: z
    .object({
      used: z
        .object({
          amount_minor: z.number(),
          currency: z.string(),
          exponent: z.number(),
        })
        .optional(),
      enabled: z.boolean().optional(),
    })
    .optional(),
});

export const claudeAccountSchema = z.object({
  oauthAccount: z
    .object({
      planDisplayName: z.string().optional(),
      organizationType: z.string().optional(),
      organizationRateLimitTier: z.string().optional(),
      billingType: z.string().optional(),
      hasExtraUsageEnabled: z.boolean().optional(),
      displayName: z.string().optional(),
      emailAddress: z.string().optional(),
      organizationName: z.string().optional(),
    })
    .optional(),
});

export const claudeCacheSchema = z.object({
  cachedUsageUtilization: z
    .object({
      fetchedAtMs: z.number(),
      utilization: utilizationSchema,
    })
    .optional(),
});
