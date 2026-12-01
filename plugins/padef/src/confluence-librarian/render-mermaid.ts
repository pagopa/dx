// Renders Mermaid fences to SVG for the Confluence librarian skill.
import { readFile, writeFile } from "node:fs/promises";
import { render, type RenderResult } from "pele";

export const usage = "usage: render-mermaid.mjs <fence-file|-> <output.svg>";

export function renderFence(source: string): RenderResult {
  return render(source);
}

export async function run(argv: string[]): Promise<number> {
  if (argv.length !== 2) {
    console.error(usage);
    return 2;
  }
  const [fenceArg, outPath] = argv;
  if (!fenceArg || !outPath) {
    console.error(usage);
    return 2;
  }

  let source: string;
  try {
    source =
      fenceArg === "-" ? await readStdin() : await readFile(fenceArg, "utf8");
  } catch (error) {
    console.error(`error ${(error as Error).message}`);
    return 1;
  }

  let diagram: RenderResult;
  try {
    diagram = renderFence(source);
  } catch (error) {
    // The stack trace carries the whole bundle; the message is the signal.
    console.error(`error ${(error as Error).message}`);
    return 1;
  }

  try {
    await writeFile(outPath, diagram.svg, "utf8");
  } catch (error) {
    console.error(`error ${(error as Error).message}`);
    return 1;
  }
  console.log(
    `rendered ${diagram.type} ${diagram.width}x${diagram.height} -> ${outPath}`,
  );
  return 0;
}

// A blocking read of fd 0 fails with EAGAIN when stdin is a non-blocking pipe.
async function readStdin(): Promise<string> {
  process.stdin.setEncoding("utf8");
  let text = "";
  for await (const chunk of process.stdin) {
    text += chunk;
  }
  return text;
}
