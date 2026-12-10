// CLI entry point for the Confluence librarian Mermaid renderer.
import { run } from "./render-mermaid.ts";

process.exitCode = await run(process.argv.slice(2));
