import { z } from "zod/v4";

import { dockerRunOptionsSchema } from "../../docker-run.ts";

export const dockerPushExecutorSchema = dockerRunOptionsSchema.extend({
  metadataFile: z.string().min(1).optional(),
});

export type DockerPushExecutorInput = Partial<DockerPushExecutorSchema>;

export type DockerPushExecutorSchema = z.infer<typeof dockerPushExecutorSchema>;
