/**
 * @fileoverview Zod schemas for the DNS delegation check payloads.
 *
 * External action inputs, payload JSON, and Azure CLI JSON are modeled here so
 * each boundary validates unknown data before the domain logic consumes it.
 */

import { z } from "zod";

export const NameServerListSchema = z.array(z.string());

export const ParentPayloadSchema = z.object({
  delegations: z.record(z.string(), NameServerListSchema),
  zone: z.string(),
});

export type ParentPayload = z.infer<typeof ParentPayloadSchema>;

export const ChildEntrySchema = z.object({
  exists: z.boolean(),
  nameServers: NameServerListSchema.optional(),
  zone: z.string().optional(),
});

export type ChildEntry = z.infer<typeof ChildEntrySchema>;

export const ChildPayloadSchema = z.object({
  children: z.record(z.string(), ChildEntrySchema),
  zone: z.string(),
});

export type ChildPayload = z.infer<typeof ChildPayloadSchema>;
