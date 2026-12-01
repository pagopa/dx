// CLI entry point for the Confluence librarian Mermaid renderer.
import { run } from "./render-mermaid.ts";

process.exitCode = run(process.argv.slice(2));
