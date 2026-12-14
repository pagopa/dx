import { createCanvas, joinSession } from "@github/copilot-sdk/extension";
// Registers the brownfield documentation canvas with the current Copilot session.

import {
  importInitiativePrompt,
  refreshInitiativePrompt,
} from "./initiative-prompt.mjs";
import { documentKinds } from "./initiative-state.mjs";
import { startServer } from "./server.mjs";
import { findUseCasesPrompt, syncPrompt } from "./sync-prompt.mjs";
import { createWorkspaceContext } from "./workspace-context.mjs";

const instances = new Map();
await joinSession({
  canvases: [
    createCanvas({
      actions: [
        {
          description:
            "Read saved repositories, active and archived actors, use cases and entities, and storage path.",
          handler: async ({ instanceId }) => {
            const instance = await getInstance(instanceId);
            return {
              ...(await instance.actorState.read()),
              currentRepository: instance.currentRepository,
            };
          },
          name: "read_actors",
        },
        {
          description:
            "Append findings, classify existing actors, and reword active use cases using a state revision.",
          inputSchema: {
            type: "object",
            additionalProperties: false,
            required: ["revision", "actors", "useCases"],
            properties: {
              revision: { type: ["string", "null"], pattern: "^[0-9a-f]{64}$" },
              actors: {
                type: "array",
                items: {
                  type: "object",
                  additionalProperties: false,
                  required: ["name", "description"],
                  properties: {
                    name: { type: "string" },
                    description: { type: "string" },
                    role: { type: "string", enum: ["Primary", "Supporting"] },
                    sourceRevisions: {
                      type: "array",
                      minItems: 1,
                      items: {
                        type: "object",
                        additionalProperties: false,
                        required: ["fullName", "sha"],
                        properties: {
                          fullName: { type: "string" },
                          sha: { type: "string", pattern: "^[0-9a-f]{40}$" },
                        },
                      },
                    },
                  },
                },
              },
              actorRoleUpdates: {
                type: "array",
                items: {
                  type: "object",
                  additionalProperties: false,
                  required: ["actorName", "role"],
                  properties: {
                    actorId: { type: "string", minLength: 1 },
                    actorName: { type: "string", minLength: 1 },
                    role: { type: "string", enum: ["Primary", "Supporting"] },
                  },
                },
              },
              useCases: {
                type: "array",
                items: {
                  type: "object",
                  additionalProperties: false,
                  required: ["title", "description", "actorNames"],
                  properties: {
                    title: { type: "string" },
                    description: {
                      type: "string",
                      minLength: 1,
                      description:
                        "Functional flow in at most five sentences, without implementation details.",
                    },
                    actorNames: {
                      type: "array",
                      items: { type: "string" },
                      minItems: 1,
                      uniqueItems: true,
                    },
                    sourceRevisions: {
                      type: "array",
                      minItems: 1,
                      items: {
                        type: "object",
                        additionalProperties: false,
                        required: ["fullName", "sha"],
                        properties: {
                          fullName: { type: "string" },
                          sha: { type: "string", pattern: "^[0-9a-f]{40}$" },
                        },
                      },
                    },
                  },
                },
              },
              sourceUpdates: {
                type: "array",
                items: {
                  type: "object",
                  additionalProperties: false,
                  required: ["kind", "name", "sourceRevisions"],
                  properties: {
                    kind: { type: "string", enum: ["actor", "useCase"] },
                    id: { type: "string", minLength: 1 },
                    name: { type: "string", minLength: 1 },
                    sourceRevisions: {
                      type: "array",
                      minItems: 1,
                      items: {
                        type: "object",
                        additionalProperties: false,
                        required: ["fullName", "sha"],
                        properties: {
                          fullName: { type: "string" },
                          sha: { type: "string", pattern: "^[0-9a-f]{40}$" },
                        },
                      },
                    },
                  },
                },
              },
              useCaseUpdates: {
                type: "array",
                items: {
                  type: "object",
                  additionalProperties: false,
                  required: [
                    "originalTitle",
                    "title",
                    "description",
                    "renamedActorName",
                    "actorNames",
                  ],
                  properties: {
                    useCaseId: { type: "string", minLength: 1 },
                    originalTitle: { type: "string", minLength: 1 },
                    title: { type: "string", minLength: 1 },
                    description: { type: "string", minLength: 1 },
                    renamedActorName: { type: "string", minLength: 1 },
                    actorNames: {
                      type: "array",
                      items: { type: "string" },
                      minItems: 1,
                      uniqueItems: true,
                    },
                  },
                },
              },
            },
          },
          handler: async ({ input, instanceId }) => {
            const instance = await getInstance(instanceId);
            return instance.actorState.addFindings(input);
          },
          name: "add_findings",
        },
        {
          description:
            "Read stored PADEF initiative snapshots, their revision, and storage path.",
          handler: async ({ instanceId }) =>
            (await getInstance(instanceId)).initiativeState.read(),
          name: "read_initiatives",
        },
        {
          description:
            "Create or replace one PADEF initiative snapshot (PRD, DR/SRS, use cases, backlog) using a revision.",
          inputSchema: {
            type: "object",
            additionalProperties: false,
            required: ["revision", "initiative"],
            properties: {
              revision: { type: ["string", "null"], pattern: "^[0-9a-f]{64}$" },
              initiative: {
                type: "object",
                additionalProperties: false,
                required: ["id", "title", "sources", "documents"],
                properties: {
                  id: { type: "string", pattern: "^[a-z0-9][a-z0-9-]{0,63}$" },
                  title: { type: "string" },
                  summary: { type: "string" },
                  sources: {
                    type: "array",
                    minItems: 1,
                    items: {
                      type: "object",
                      additionalProperties: false,
                      required: ["label", "location"],
                      properties: {
                        label: { type: "string" },
                        location: {
                          type: "string",
                          description: "https URL or repository-relative path.",
                        },
                      },
                    },
                  },
                  documents: {
                    type: "array",
                    items: {
                      type: "object",
                      additionalProperties: false,
                      required: ["ref", "kind", "title", "status"],
                      properties: {
                        ref: { type: "string" },
                        kind: { type: "string", enum: documentKinds },
                        title: { type: "string" },
                        status: { type: "string" },
                        location: { type: "string" },
                        parentRef: { type: "string" },
                        openQuestions: { type: "integer", minimum: 0 },
                        gaps: { type: "array", items: { type: "string" } },
                        brownfieldUseCaseIds: {
                          type: "array",
                          items: { type: "string" },
                          uniqueItems: true,
                        },
                      },
                    },
                  },
                },
              },
            },
          },
          handler: async ({ input, instanceId }) => {
            const instance = await getInstance(instanceId);
            const { state } = await instance.actorState.read();
            const activeUseCaseIds = new Set(
              (state.useCases ?? []).flatMap((item) => item.id ?? []),
            );
            for (const document of input.initiative.documents) {
              const unknown = (document.brownfieldUseCaseIds ?? []).find(
                (id) => !activeUseCaseIds.has(id),
              );
              if (unknown) {
                throw new Error(
                  `Brownfield use case "${unknown}" is not an active use case. Read the actors again and link only existing IDs.`,
                );
              }
            }
            return instance.initiativeState.saveInitiative(input);
          },
          name: "save_initiative",
        },
      ],
      description:
        "Manage code repositories, actors and use cases in persistent repository JSON state, and view PADEF initiatives from PRD to backlog.",
      displayName: "Brownfield documentation",
      id: "brownfield-docs",
      inputSchema: {
        additionalProperties: false,
        properties: {},
        type: "object",
      },
      onClose: async (ctx) => {
        const pending = instances.get(ctx.instanceId);
        instances.delete(ctx.instanceId);
        if (pending) await (await pending).server.close();
      },
      open: async (ctx) => {
        if (!instances.has(ctx.instanceId)) {
          const pending = createWorkspaceContext(
            ctx.workingDirectory ?? ctx.session.workingDirectory,
          ).then(async (workspace) => ({
            ...workspace,
            server: await startServer(
              workspace.actorState,
              workspace.currentRepository,
              () => ctx.session.send({ prompt: syncPrompt(ctx.instanceId) }),
              () =>
                ctx.session.send({ prompt: findUseCasesPrompt(ctx.instanceId) }),
              {
                importInitiative: (sources) =>
                  ctx.session.send({
                    prompt: importInitiativePrompt(ctx.instanceId, sources),
                  }),
                refreshInitiative: (id) =>
                  ctx.session.send({
                    prompt: refreshInitiativePrompt(ctx.instanceId, id),
                  }),
                state: workspace.initiativeState,
              },
            ),
          }));
          instances.set(ctx.instanceId, pending);
          pending.catch(() => instances.delete(ctx.instanceId));
        }
        const entry = await instances.get(ctx.instanceId);
        return {
          title: "Brownfield documentation",
          url: entry.server.url,
        };
      },
    }),
  ],
});

async function getInstance(instanceId) {
  const instance = instances.get(instanceId);
  if (!instance) throw new Error("Open the canvas before using its actions.");
  return instance;
}
