import { z } from 'zod';

export const decideApprovalSchema = z
  .object({
    decision: z.enum(['APPROVED', 'REJECTED']),
    comment: z.string().trim().max(500).optional(),
  })
  .strict();

export type DecideApprovalBody = z.infer<typeof decideApprovalSchema>;
