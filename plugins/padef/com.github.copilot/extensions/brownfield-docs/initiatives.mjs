// Renders imported PADEF initiatives as a pipeline and a traceability tree.
import {
  brownfieldLinks,
  documentTree,
  locationHref,
  stageSummaries,
  stages,
  statusTone,
} from "./initiative-view.mjs";

const picker = document.querySelector("#initiative-picker");
const pickerLabel = document.querySelector("#initiative-picker-label");
const importButton = document.querySelector("#import-initiative");
const importForm = document.querySelector("#initiative-import-form");
const importSources = document.querySelector("#initiative-import-sources");
const importSubmit = document.querySelector("#initiative-import-submit");
const importCancel = document.querySelector("#initiative-import-cancel");
const refreshButton = document.querySelector("#refresh-initiative");
const status = document.querySelector("#initiative-status");
const view = document.querySelector("#initiative-view");
const path = document.querySelector("#initiative-path");
let snapshot;
let brownfield;
let selectedId;
let submitting = false;

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function statusChip(value) {
  const chip = element("span", "status-chip", value);
  chip.dataset.tone = statusTone(value);
  return chip;
}

function link(location, text) {
  const href = locationHref(location);
  if (!href) return element("span", "", text);
  const anchor = element("a", "", text);
  anchor.href = href;
  anchor.target = "_blank";
  anchor.rel = "noreferrer noopener";
  return anchor;
}

function controls() {
  const unavailable = submitting || status.dataset.kind === "error";
  importButton.disabled = unavailable || !snapshot?.actions.import;
  importSubmit.disabled = importButton.disabled;
  importCancel.disabled = submitting;
  importSources.readOnly = submitting;
  refreshButton.hidden = !selected();
  refreshButton.disabled = unavailable || !snapshot?.actions.refresh;
}

function showImportForm(visible) {
  importForm.hidden = !visible;
  importButton.setAttribute("aria-expanded", String(visible));
  (visible ? importSources : importButton).focus();
}

function selected() {
  return snapshot?.state.initiatives.find((item) => item.id === selectedId);
}

function render() {
  const initiatives = snapshot.state.initiatives;
  if (!initiatives.some((item) => item.id === selectedId))
    selectedId = initiatives.reduce(
      (latest, item) =>
        !latest || Date.parse(item.importedAt) > Date.parse(latest.importedAt)
          ? item
          : latest,
      undefined,
    )?.id;
  picker.replaceChildren(
    ...initiatives.map((item) => {
      const option = element("option", "", item.title);
      option.value = item.id;
      option.selected = item.id === selectedId;
      return option;
    }),
  );
  pickerLabel.hidden = initiatives.length < 2;
  path.textContent = snapshot.path;
  const initiative = selected();
  controls();
  if (!initiative) {
    const empty = element("div", "workspace initiative-empty");
    empty.append(
      element("h3", "", "No initiatives yet"),
      element(
        "p",
        "section-description",
        "Import one from a Confluence page, repository document, or Jira issue.",
      ),
    );
    view.replaceChildren(empty);
    return;
  }
  view.replaceChildren(
    renderSummary(initiative),
    renderPipeline(initiative),
    renderTrace(initiative),
  );
}

function renderSummary(initiative) {
  const summary = element("article", "workspace initiative-summary");
  summary.append(element("h3", "", initiative.title));
  if (initiative.summary)
    summary.append(element("p", "section-description", initiative.summary));
  const meta = element(
    "p",
    "initiative-meta",
    `Snapshot imported ${new Date(initiative.importedAt).toLocaleString()}. It changes only when you refresh it.`,
  );
  const sources = element("ul", "initiative-sources");
  for (const source of initiative.sources) {
    const item = element("li");
    item.append(link(source.location, source.label));
    if (!locationHref(source.location))
      item.append(" ", element("code", "", source.location));
    sources.append(item);
  }
  summary.append(meta, sources);
  return summary;
}

function renderPipeline(initiative) {
  const pipeline = element("ol", "initiative-pipeline");
  pipeline.setAttribute("aria-label", "Initiative stages");
  for (const stage of stageSummaries(initiative)) {
    const card = element("li", "stage-card");
    card.dataset.kind = stage.kind;
    card.dataset.empty = String(stage.count === 0);
    card.append(
      element("span", "stage-label", stage.label),
      element("strong", "stage-count", String(stage.count)),
    );
    const statuses = element("div", "stage-statuses");
    if (stage.count === 0)
      statuses.append(element("span", "stage-missing", "Not found"));
    for (const [value, count] of stage.statuses) {
      const chip = statusChip(value);
      if (count > 1) chip.textContent = `${count} ${value}`;
      statuses.append(chip);
    }
    card.append(statuses);
    const attention = [
      stage.openQuestions &&
        `${stage.openQuestions} open question${stage.openQuestions === 1 ? "" : "s"}`,
      stage.gaps && `${stage.gaps} gap${stage.gaps === 1 ? "" : "s"}`,
    ].filter(Boolean);
    if (attention.length)
      card.append(element("span", "stage-attention", attention.join(" · ")));
    pipeline.append(card);
  }
  return pipeline;
}

function renderTrace(initiative) {
  const section = element("section", "workspace initiative-trace");
  section.setAttribute("aria-labelledby", "initiative-trace-heading");
  const heading = element("h3", "", "Traceability");
  heading.id = "initiative-trace-heading";
  section.append(
    heading,
    element(
      "p",
      "section-description",
      "Each document under the one it refines, as recorded in the documents.",
    ),
  );
  const tree = documentTree(initiative);
  section.append(
    tree.length
      ? renderNodes(tree)
      : element("p", "section-description", "The snapshot has no documents."),
  );
  return section;
}

function renderNodes(nodes) {
  const list = element("ul", "initiative-tree");
  for (const { document: item, children } of nodes) {
    const entry = element("li");
    const row = element("div", "initiative-node");
    row.dataset.kind = item.kind;
    const short = stages.find((stage) => stage.kind === item.kind).short;
    const heading = element("div", "node-heading");
    heading.append(
      element("span", "kind-badge", short),
      element("span", "node-ref", item.ref),
      link(item.location, item.title),
      statusChip(item.status),
    );
    row.append(heading);
    if (item.openQuestions)
      row.append(
        element(
          "p",
          "node-meta",
          `${item.openQuestions} open question${item.openQuestions === 1 ? "" : "s"}`,
        ),
      );
    const links = brownfieldLinks(item, brownfield);
    if (links.length) {
      const line = element("p", "node-brownfield");
      line.append(element("span", "node-meta", "Domain model: "));
      for (const linked of links) {
        const chip = element(
          "span",
          "brownfield-chip",
          linked.title ?? "Use case not found",
        );
        chip.dataset.state = linked.state;
        chip.title =
          linked.state === "missing"
            ? `No brownfield use case has ID ${linked.id}.`
            : `Brownfield use case (${linked.state})`;
        line.append(chip);
      }
      row.append(line);
    }
    if (item.gaps?.length) {
      const details = element("details", "node-gaps");
      details.append(
        element(
          "summary",
          "",
          `${item.gaps.length} gap${item.gaps.length === 1 ? "" : "s"}`,
        ),
      );
      const gaps = element("ul");
      for (const gap of item.gaps) gaps.append(element("li", "", gap));
      details.append(gaps);
      row.append(details);
    }
    entry.append(row);
    if (children.length) entry.append(renderNodes(children));
    list.append(entry);
  }
  return list;
}

async function request(endpoint, input) {
  const response = await fetch(
    `./${endpoint}`,
    input === undefined
      ? {}
      : {
          body: JSON.stringify(input),
          headers: {
            "Content-Type": "application/json",
            "X-Canvas-Request": "1",
          },
          method: "POST",
        },
  );
  const result = await response.json();
  if (!response.ok)
    throw new Error(result.error || `Request failed (${response.status}).`);
  return result;
}

async function load(initial) {
  try {
    const [initiatives, actors] = await Promise.all([
      request("initiatives"),
      request("actors").catch(() => undefined),
    ]);
    const initiativesChanged =
      initial || initiatives.revision !== snapshot?.revision;
    const brownfieldChanged = actors?.revision !== brownfield?.revision;
    snapshot = initiatives;
    brownfield = actors && { ...actors.state, revision: actors.revision };
    if (
      !initiativesChanged &&
      !brownfieldChanged &&
      status.dataset.kind !== "error"
    )
      return;
    render();
    if (initial || status.dataset.kind === "error") {
      status.dataset.kind = "";
      if (!snapshot.actions.import && !snapshot.actions.refresh) {
        status.textContent =
          "Read-only preview. Import and refresh require a Copilot session.";
      } else {
        status.textContent = snapshot.state.initiatives.length
          ? "Initiatives loaded."
          : "";
      }
    } else if (initiativesChanged)
      status.textContent = "Initiative snapshot updated.";
  } catch (error) {
    status.dataset.kind = "error";
    status.textContent = `Could not load initiatives: ${error.message}`;
  } finally {
    controls();
  }
}

async function submit(endpoint, input, label) {
  submitting = true;
  controls();
  status.textContent = `Submitting ${label} request...`;
  try {
    await request(endpoint, input);
    status.textContent = `${label[0].toUpperCase()}${label.slice(1)} request submitted. Follow its progress in the conversation.`;
    return true;
  } catch (error) {
    status.textContent = `Could not submit ${label}: ${error.message}`;
    return false;
  } finally {
    submitting = false;
    controls();
  }
}

picker.addEventListener("change", () => {
  selectedId = picker.value;
  render();
});
importButton.addEventListener("click", () => showImportForm(importForm.hidden));
importCancel.addEventListener("click", () => showImportForm(false));
importForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (importSubmit.disabled) return;
  const sources = importSources.value
    .split("\n")
    .map((source) => source.trim())
    .filter(Boolean);
  if (
    await submit(
      "import-initiative",
      { revision: snapshot.revision, sources },
      "import",
    )
  ) {
    importForm.reset();
    showImportForm(false);
  }
});
refreshButton.addEventListener("click", () =>
  submit(
    "refresh-initiative",
    { id: selectedId, revision: snapshot.revision },
    "refresh",
  ),
);
void load(true);
setInterval(() => void load(false), 3000);
