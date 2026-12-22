import { expect, it } from "vitest";

import { getTerraformTokenScope } from "../terraform-token-scope.js";

const node = (repository?: string, githubOwner?: string, app = true) => ({
  data: {
    targets: {
      "nx-release-publish": {
        executor: "@pagopa/nx-terraform:publish",
        metadata: { repository },
        options: { githubOwner, useGitHubAppAuthentication: app },
      },
    },
  },
});

const graph = {
  graph: {
    nodes: {
      bad: node("tf-bad\nowner=evil", "org"),
      core: node("tf-core", "org"),
      legacy: node("tf-legacy\nowner=evil", "other", false),
      noOwner: node("tf-no-owner"),
      noRepository: node(undefined, "org"),
      npm: {
        data: {
          targets: {
            "nx-release-publish": { executor: "@nx/js:release-publish" },
          },
        },
      },
      other: node("tf-other", "other"),
      web: node("tf-web", "org"),
    },
  },
};

it.each([
  [["npm"], undefined],
  [["core", "legacy"], { owner: "org", repositories: ["tf-core"] }],
  [
    ["core", "web", "npm", "core"],
    { owner: "org", repositories: ["tf-core", "tf-web"] },
  ],
])(
  "scopes the token to App-backed Terraform publishers in %j",
  (projects, scope) => {
    expect(getTerraformTokenScope(graph, projects)).toEqual(scope);
  },
);

it.each([
  [["core", "other"], "must share one GitHub owner"],
  [["noOwner"], "noOwner needs githubOwner"],
  [
    ["noRepository"],
    "noRepository needs githubOwner and @pagopa/nx-terraform repository metadata",
  ],
  [["bad"], "Invalid GitHub name"],
])("rejects %j", (projects, message) => {
  expect(() => getTerraformTokenScope(graph, projects)).toThrow(message);
});
