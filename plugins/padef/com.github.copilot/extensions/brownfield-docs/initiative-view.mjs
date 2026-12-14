// Derives the initiative pipeline and traceability tree shown in the canvas.
export const stages = [
  { kind: "prd", label: "PRD", short: "PRD" },
  { kind: "dr", label: "DR/SRS", short: "DR" },
  { kind: "useCase", label: "Use cases", short: "UC" },
  { kind: "backlogItem", label: "Backlog", short: "Jira" },
];

const kindOrder = new Map(stages.map(({ kind }, index) => [kind, index]));
const compareRefs = new Intl.Collator(undefined, { numeric: true }).compare;

export function statusTone(status) {
  const value = status.trim().toLowerCase();
  if (value === "unknown") return "unknown";
  if (/block|reject|cancel|deprecat|supersed|obsolet/.test(value))
    return "blocked";
  if (
    /approved|ready|done|accepted|closed|released|resolved|complete/.test(value)
  )
    return "done";
  if (/review|progress|refin|waiting|validat/.test(value)) return "active";
  return "draft";
}

export function stageSummaries(initiative) {
  return stages.map((stage) => {
    const documents = initiative.documents.filter(
      (document) => document.kind === stage.kind,
    );
    const statuses = new Map();
    for (const { status } of documents)
      statuses.set(status, (statuses.get(status) ?? 0) + 1);
    return {
      ...stage,
      count: documents.length,
      gaps: documents.reduce((sum, item) => sum + (item.gaps?.length ?? 0), 0),
      openQuestions: documents.reduce(
        (sum, item) => sum + (item.openQuestions ?? 0),
        0,
      ),
      statuses: [...statuses].sort(
        ([first, firstCount], [second, secondCount]) =>
          secondCount - firstCount || compareRefs(first, second),
      ),
    };
  });
}

export function documentTree(initiative) {
  const children = new Map();
  const roots = [];
  for (const document of initiative.documents) {
    if (document.parentRef === undefined) roots.push(document);
    else {
      if (!children.has(document.parentRef))
        children.set(document.parentRef, []);
      children.get(document.parentRef).push(document);
    }
  }
  const order = (items) =>
    items.sort(
      (first, second) =>
        kindOrder.get(first.kind) - kindOrder.get(second.kind) ||
        compareRefs(first.ref, second.ref),
    );
  const build = (document) => ({
    document,
    children: order(children.get(document.ref) ?? []).map(build),
  });
  return order(roots).map(build);
}

export function brownfieldLinks(document, brownfieldState) {
  return (document.brownfieldUseCaseIds ?? []).map((id) => {
    const active = brownfieldState?.useCases?.find((item) => item.id === id);
    if (active)
      return {
        id,
        title: active.title,
        state: active.accepted ? "confirmed" : "unconfirmed",
      };
    const archived = brownfieldState?.archivedUseCases?.find(
      (item) => item.id === id,
    );
    if (archived) return { id, title: archived.title, state: "archived" };
    return { id, title: null, state: "missing" };
  });
}

export function locationHref(location) {
  if (!location) return null;
  try {
    const url = new URL(location);
    return url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}
