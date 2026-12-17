import * as z from 'zod';

export const agyUsageSchema = z.object({
  command: z.object({
    data: z.object({
      groups: z.array(
        z.object({
          name: z.string(),
          description: z.string().optional(),
          buckets: z.array(
            z.object({
              id: z.string(),
              name: z.string().optional(),
              window: z.string().optional(),
              remaining_fraction: z.number(),
              reset_time: z.string().optional(),
            }),
          ),
        }),
      ),
    }),
  }),
});
