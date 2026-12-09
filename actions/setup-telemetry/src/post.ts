/**
 * Setup Telemetry Action - Post-Execution Handler
 *
 * Processes and exports telemetry data collected during the workflow run.
 * Reads NDJSON event lines, reconstructs child spans from markers, emits custom
 * events and exceptions, then flushes all telemetry to Azure Application Insights.
 */

import {
  AzureMonitorLogExporter,
  AzureMonitorTraceExporter,
} from "@azure/monitor-opentelemetry-exporter";
import {
  context as otelContext,
  SpanKind,
  SpanStatusCode,
  trace,
} from "@opentelemetry/api";
import { logs } from "@opentelemetry/api-logs";
import { resourceFromAttributes } from "@opentelemetry/resources";
import {
  LoggerProvider,
  SimpleLogRecordProcessor,
} from "@opentelemetry/sdk-logs";
import {
  BasicTracerProvider,
  SimpleSpanProcessor,
} from "@opentelemetry/sdk-trace-base";
import { existsSync, readFileSync } from "node:fs";
import { z } from "zod";

import { OperationIdGenerator } from "./operation-id-generator.js";

// Debug logging helper
const DEBUG = process.env.DEBUG === "true";
function debug(message: string): void {
  if (DEBUG) {
    console.debug(message);
  }
}

const pipelineResultSchema = z.enum([
  "cancellation",
  "error",
  "failure",
  "skip",
  "success",
  "timeout",
]);
const jobStatusSchema = z.enum(["cancelled", "failure", "success"]);

// Zod schemas for environment variables
const postEnvSchema = z.object({
  APPLICATIONINSIGHTS_CONNECTION_STRING: z.string().min(1),
  CSP_LIST: z.string().default(""),
  GITHUB_ACTION_PATH: z.string().default(""),
  GITHUB_ACTOR: z.string().default(""),
  GITHUB_EVENT_NAME: z.string().default(""),
  GITHUB_JOB: z.string().default(""),
  GITHUB_REPOSITORY: z.string().default(""),
  GITHUB_RUN_ATTEMPT: z.string().default(""),
  GITHUB_RUN_ID: z.string().default(""),
  GITHUB_SERVER_URL: z.string().default(""),
  GITHUB_WORKFLOW: z.string().default("github-workflow"),
  GITHUB_WORKFLOW_REF: z.string().default(""),
  INPUT_JOB_STATUS: jobStatusSchema.optional(),
  NODE_PACKAGE_MANAGER: z.string().default(""),
  OTEL_EVENT_FILE: z.string().optional(),
  OTEL_OPERATION_ID: z.string().default(""),
  OTEL_SESSION_START: z.string().default("0"),
  OTEL_SPAN_NAME: z.string().default(""),
  PIPELINE_RESULT: pipelineResultSchema.optional(),
  TERRAFORM_VERSION: z.string().default(""),
});

function getPipelineResult(
  jobStatus: undefined | z.infer<typeof jobStatusSchema>,
  explicitResult: undefined | z.infer<typeof pipelineResultSchema>,
): z.infer<typeof pipelineResultSchema> {
  if (explicitResult) return explicitResult;

  switch (jobStatus) {
    case "cancelled":
      return "cancellation";
    case "failure":
      return "failure";
    case "success":
    default:
      return "success";
  }
}

// Zod schemas for NDJSON telemetry lines using discriminated unions
const spanStartLineSchema = z.object({
  span: z.string(),
  startSpan: z.string(),
  type: z.literal("spanStart"),
});

const spanEndLineSchema = z.object({
  endSpan: z.string(),
  span: z.string(),
  type: z.literal("spanEnd"),
});

const eventLineSchema = z.object({
  attributes: z.record(z.string(), z.string()).optional(),
  body: z.string().optional().default(""),
  exception: z.boolean().default(false),
  name: z.string(),
  type: z.literal("event"),
});

// Union of all telemetry line types
const telemetryLineSchema = z.discriminatedUnion("type", [
  spanStartLineSchema,
  spanEndLineSchema,
  eventLineSchema,
]);

type EventLine = z.infer<typeof eventLineSchema>;
type SpanEndLine = z.infer<typeof spanEndLineSchema>;
interface SpanMarker {
  end?: Date;
  start?: Date;
}

type SpanStartLine = z.infer<typeof spanStartLineSchema>;

type TelemetryLine = z.infer<typeof telemetryLineSchema>;

// Create child spans from processed markers
function createChildSpans(
  spanMarkers: Record<string, SpanMarker[]>,
  parentSpan: ReturnType<ReturnType<typeof trace.getTracer>["startSpan"]>,
): void {
  const tracer = trace.getTracer("workflow-tracer");

  for (const [spanName, occurrences] of Object.entries(spanMarkers)) {
    for (const marker of occurrences) {
      if (!marker.start || !marker.end) {
        debug(`Skipping incomplete span marker for "${spanName}"`);
        continue;
      }

      if (marker.end < marker.start) {
        console.warn(
          `Skipping span "${spanName}" due to end time (${marker.end.toISOString()}) before start time (${marker.start.toISOString()})`,
        );
        continue;
      }

      const child = tracer.startSpan(
        spanName,
        {
          kind: SpanKind.INTERNAL,
          startTime: marker.start,
        },
        trace.setSpan(otelContext.active(), parentSpan),
      );
      child.end(marker.end);
    }
  }
}

function isEventLine(line: TelemetryLine): line is EventLine {
  return line.type === "event";
}

function isSpanEndLine(line: TelemetryLine): line is SpanEndLine {
  return line.type === "spanEnd";
}

// Type guards
function isSpanStartLine(line: TelemetryLine): line is SpanStartLine {
  return line.type === "spanStart";
}

// Parse and validate a single NDJSON line
function parseTelemetryLine(rawLine: string): null | TelemetryLine {
  let parsed: unknown;

  try {
    parsed = JSON.parse(rawLine);
  } catch {
    console.warn("Skipping malformed JSON telemetry line");
    return null;
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    console.warn("Invalid telemetry line format");
    return null;
  }

  const telemetryLine = { ...parsed } as Record<string, unknown>;

  // Infer type based on fields for backward compatibility with older producers.
  if (!telemetryLine.type) {
    if (telemetryLine.span && telemetryLine.startSpan) {
      telemetryLine.type = "spanStart";
    } else if (telemetryLine.span && telemetryLine.endSpan) {
      telemetryLine.type = "spanEnd";
    } else {
      telemetryLine.type = "event";
    }
  }

  const result = telemetryLineSchema.safeParse(telemetryLine);
  if (!result.success) {
    console.warn("Invalid telemetry line format");
    debug(`Validation error: ${z.prettifyError(result.error)}`);
    return null;
  }
  return result.data;
}

async function post(): Promise<void> {
  // Validate environment variables
  const envResult = postEnvSchema.safeParse(process.env);
  if (!envResult.success) {
    console.error(
      "Missing or invalid environment variables:",
      z.prettifyError(envResult.error),
    );
    throw new Error("Environment validation failed");
  }

  const env = envResult.data;
  const pipelineResult = getPipelineResult(
    env.INPUT_JOB_STATUS,
    env.PIPELINE_RESULT,
  );
  const startMs = parseInt(env.OTEL_SESSION_START, 10);
  const eventsFile = env.OTEL_EVENT_FILE;

  debug("Post telemetry: exporting session spans");

  const workflowURL = `${env.GITHUB_SERVER_URL}/${env.GITHUB_REPOSITORY}/actions/runs/${env.GITHUB_RUN_ID}`;

  const resource = resourceFromAttributes({
    "enduser.id": env.GITHUB_ACTOR,
    "service.instance.id": env.GITHUB_RUN_ID,
    "service.name": env.GITHUB_WORKFLOW_REF,
    "service.namespace": "dx",
  });

  const exporterOptions = {
    connectionString: env.APPLICATIONINSIGHTS_CONNECTION_STRING,
    disableOfflineStorage: true,
  };
  const tracerProvider = new BasicTracerProvider({
    idGenerator: new OperationIdGenerator(env.OTEL_OPERATION_ID),
    resource,
    spanProcessors: [
      new SimpleSpanProcessor(new AzureMonitorTraceExporter(exporterOptions)),
    ],
  });
  const loggerProvider = new LoggerProvider({
    processors: [
      new SimpleLogRecordProcessor({
        exporter: new AzureMonitorLogExporter(exporterOptions),
      }),
    ],
    resource,
  });

  trace.setGlobalTracerProvider(tracerProvider);
  logs.setGlobalLoggerProvider(loggerProvider);

  const logger = logs.getLoggerProvider().getLogger("workflow-logger", "1.0.0");
  const tracer = trace.getTracer("workflow-tracer");

  const span = tracer.startSpan(env.OTEL_SPAN_NAME || env.GITHUB_WORKFLOW, {
    attributes: {
      ...(env.GITHUB_JOB ? { "cicd.pipeline.task.name": env.GITHUB_JOB } : {}),
      "cicd.pipeline.action.name": env.GITHUB_WORKFLOW,
      "cicd.pipeline.attempt": env.GITHUB_RUN_ATTEMPT,
      "cicd.pipeline.author": env.GITHUB_ACTOR,
      "cicd.pipeline.path": env.GITHUB_ACTION_PATH,
      "cicd.pipeline.repository": env.GITHUB_REPOSITORY,
      "cicd.pipeline.result": pipelineResult,
      "cicd.pipeline.run.id": env.GITHUB_RUN_ID,
      "cicd.pipeline.run.url.full": workflowURL,
      "cicd.pipeline.trigger": env.GITHUB_EVENT_NAME,
      ...(env.NODE_PACKAGE_MANAGER
        ? { "node.package_manager": env.NODE_PACKAGE_MANAGER }
        : {}),
      ...(env.TERRAFORM_VERSION
        ? { "terraform.version": env.TERRAFORM_VERSION }
        : {}),
      ...(env.CSP_LIST ? { "cloud_provider.enabled": env.CSP_LIST } : {}),
    },
    kind: SpanKind.SERVER,
    startTime: new Date(startMs),
  });

  if (
    ["cancellation", "error", "failure", "timeout"].includes(pipelineResult)
  ) {
    span.setStatus({
      code: SpanStatusCode.ERROR,
      message: pipelineResult,
    });
  }

  if (eventsFile && existsSync(eventsFile)) {
    const lines = readFileSync(eventsFile, "utf-8")
      .split(/\n/)
      .filter((l) => l.trim().length);

    otelContext.with(trace.setSpan(otelContext.active(), span), () => {
      const spanMarkers = processLinesAndGetMarkers(lines, span, logger, env);
      createChildSpans(spanMarkers, span);
    });
  } else {
    console.log("No events file found or empty");
  }

  span.end();

  // Simple processors export on end/emit; shutdown waits for pending HTTP sends.
  try {
    await Promise.all([tracerProvider.shutdown(), loggerProvider.shutdown()]);
  } catch (flushErr) {
    console.warn(
      "Telemetry flush error (some data may be lost):",
      flushErr instanceof Error ? flushErr.message : String(flushErr),
    );
  }

  console.log("Telemetry flushed");
}

// Process an individual event line
function processEventLine(
  line: EventLine,
  span: ReturnType<ReturnType<typeof trace.getTracer>["startSpan"]>,
  logger: ReturnType<ReturnType<typeof logs.getLoggerProvider>["getLogger"]>,
  env: z.infer<typeof postEnvSchema>,
): void {
  // Fix: Standard attributes should override custom ones (not vice versa)
  const attrs = {
    ...line.attributes,
    "cicd.pipeline.repo": env.GITHUB_REPOSITORY,
    "cicd.pipeline.run.id": env.GITHUB_RUN_ID,
    "enduser.id": env.GITHUB_ACTOR,
  };

  if (line.exception) {
    span.recordException({
      message: line.body || line.name,
      name: line.name || "Exception",
    });
    span.setStatus({
      code: SpanStatusCode.ERROR,
      message: line.body || line.name,
    });
    span.setAttribute("cicd.pipeline.result", "error");
  } else {
    logger.emit({
      attributes: {
        "microsoft.custom_event.name": line.name || "CustomEvent",
        ...attrs,
      },
      body: line.body || line.name,
    });
  }
}

// Process telemetry lines and return span markers
function processLinesAndGetMarkers(
  lines: string[],
  span: ReturnType<ReturnType<typeof trace.getTracer>["startSpan"]>,
  logger: ReturnType<ReturnType<typeof logs.getLoggerProvider>["getLogger"]>,
  env: z.infer<typeof postEnvSchema>,
): Record<string, SpanMarker[]> {
  const spanMarkers: Record<string, SpanMarker[]> = {};

  for (const rawLine of lines) {
    const line = parseTelemetryLine(rawLine);
    if (!line) continue;

    // Handle span markers
    if (isSpanStartLine(line) || isSpanEndLine(line)) {
      const spanName = line.span;
      const arr = (spanMarkers[spanName] = spanMarkers[spanName] || []);

      let current = arr[arr.length - 1];
      if (!current || (current.start && current.end)) {
        current = {};
        arr.push(current);
      }

      if (isSpanStartLine(line)) {
        current.start = new Date(line.startSpan);
      } else if (isSpanEndLine(line)) {
        if (!current.start) {
          console.warn(
            `Orphaned endSpan for '${spanName}' at ${line.endSpan}: no matching startSpan.`,
          );
          current = { end: new Date(line.endSpan) };
          arr.push(current);
        } else {
          current.end = new Date(line.endSpan);
        }
      }
      continue;
    }

    // Handle event lines
    if (isEventLine(line)) {
      processEventLine(line, span, logger, env);
    }
  }

  return spanMarkers;
}

post();
