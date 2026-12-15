import { type NodePlopAPI } from "node-plop";
import fs from "node:fs/promises";
import path from "node:path";
import { parse } from "smol-toml";
import { z } from "zod";

const miseConfigSchema = z.object({
  tools: z.object({
    terraform: z.union([
      z.string(),
      z.object({ version: z.string() }),
      z.array(z.string()).nonempty(),
    ]),
  }),
});

const toVersion = (
  terraform: z.infer<typeof miseConfigSchema>["tools"]["terraform"],
): string =>
  (typeof terraform === "string"
    ? terraform
    : Array.isArray(terraform)
      ? terraform[0]
      : terraform.version
  ).trim();

export default function setGetTerraformVersion(plop: NodePlopAPI) {
  plop.setActionType("getTerraformVersion", async (data) => {
    const misePath = path.join(process.cwd(), "mise.toml");
    const miseConfig = await fs.readFile(misePath, "utf8").catch(
      (error: NodeJS.ErrnoException) => {
        if (error.code !== "ENOENT") throw error;
        return "";
      },
    );
    const parsed = miseConfigSchema.safeParse(
      parse(miseConfig),
    );
    const miseTerraformVersion = parsed.success
      ? toVersion(parsed.data.tools.terraform)
      : "";
    const terraformVersion =
      miseTerraformVersion ||
      (await fs
        .readFile(path.join(process.cwd(), ".terraform-version"), "utf8")
        .then((version) => version.trim())
        .catch((error: NodeJS.ErrnoException) => {
          if (error.code !== "ENOENT") throw error;
          return "";
        }));
    if (!terraformVersion) {
      throw new Error(
        `No terraform version found in "${misePath}" [tools] or ".terraform-version".`,
      );
    }

    data.terraformVersion = terraformVersion;
    return `Read Terraform version: ${terraformVersion}`;
  });
}
