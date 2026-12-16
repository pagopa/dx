import path from "node:path";

const getActions = (templatesPath: string) => [
  {
    abortOnFail: true,
    base: templatesPath,
    destination: "{{repoName}}",
    globOptions: { cwd: templatesPath, dot: true },
    templateFiles: path.join(templatesPath),
    type: "addMany",
  },
  {
    type: "setupWorkspaceTools",
  },
  {
    type: "formatGeneratedCode",
  },
];

export default getActions;
