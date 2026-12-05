import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const source = join(root, "docs");
const destination = join(root, "docs-site/src/content/docs");
const pageNames = new Map([
  ["ARCHITECTURE.md", "architecture.mdx"],
  ["CODE_OF_CONDUCT.md", "code-of-conduct.mdx"],
  ["CONTRIBUTE.md", "contribute.mdx"],
  ["DEPLOYMENT.md", "deployment.mdx"],
  ["GET_STARTED.md", "get-started.mdx"],
  ["GLOSSARY.md", "glossary.mdx"],
  ["PROJECT_BACKGROUND.md", "project-background.mdx"],
  ["TESTING.md", "testing.mdx"],
]);

await mkdir(destination, { recursive: true });

for (const [sourceName, destinationName] of pageNames) {
  await rm(join(destination, destinationName.replace(/\.mdx$/, ".md")), {
    force: true,
  });
  const markdown = await readFile(join(source, sourceName), "utf8");
  const title = markdown.match(/^#\s+(.+)$/m)?.[1];
  if (!title) {
    throw new Error(`Missing top-level heading in docs/${sourceName}`);
  }

  const body = markdown.replace(/^#\s+.+\n+/, "");
  const pageContent =
    sourceName === "ARCHITECTURE.md"
      ? body.replace(
          "<!-- architecture-walkthrough -->",
          '<ArchitectureWalkthrough client:load />',
        )
      : body;
  const imports =
    sourceName === "ARCHITECTURE.md"
      ? 'import ArchitectureWalkthrough from "../../components/ArchitectureWalkthrough.tsx";\n\n'
      : "";
  const output = [
    "---",
    `title: ${JSON.stringify(title)}`,
    "---",
    "",
    imports,
    pageContent,
  ].join("\n");
  await writeFile(join(destination, destinationName), output);
}
