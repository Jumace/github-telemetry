#!/usr/bin/env node
import { mkdir, readFile, writeFile } from "node:fs/promises"
import path from "node:path"

import { Command } from "commander"

import { analyzeCodeLifecycle } from "./analysis/code-lifecycle.js"
import type { CodeLifecycleReport } from "./analysis/code-lifecycle.js"
import { analyzePullRequestActivity } from "./analysis/pr-activity.js"
import { fetchPullRequestsGraphql, validateRepository } from "./github.js"
import { registerGithubPrActivityReportCommand } from "./github-report-command.js"
import { renderReport } from "./report.js"
import { renderCodeLifecycleReport } from "./render/code-lifecycle.js"
import type { ReportData } from "./model.js"
import { validateDate } from "./aggregate.js"
import { collectGitRepository } from "./collection/git.js"
import { SqliteDataset } from "./dataset/sqlite.js"

const program = new Command()
program.name("repocrumbs").description("Collect repository history and run local analyses")

registerGithubPrActivityReportCommand(program)

function isCodeLifecycleReport(value: unknown): value is CodeLifecycleReport {
  if (!value || typeof value !== "object") return false
  const report = value as Partial<CodeLifecycleReport>
  const isSection = (section: unknown): boolean => {
    if (!section || typeof section !== "object") return false
    const candidate = section as CodeLifecycleReport["lines"]
    return Boolean(
      candidate.overall && typeof candidate.overall === "object" &&
      Array.isArray(candidate.byIntroductionMonth) && Array.isArray(candidate.byDirectory)
    )
  }
  return Array.isArray(report.windowsDays) && isSection(report.lines) && isSection(report.functions)
}

const collect = program.command("collect").description("Collect source data into a reusable local dataset")

collect
  .command("git")
  .description("Collect local Git history")
  .requiredOption("--repo <path>", "Path to a local Git repository")
  .requiredOption("--dataset <path>", "SQLite dataset path")
  .action(async ({ repo, dataset }: { repo: string; dataset: string }) => {
    const database = await SqliteDataset.open(dataset)
    try {
      const result = await collectGitRepository(repo, database)
      console.log(JSON.stringify(result, null, 2))
    } finally {
      database.close()
    }
  })

collect
  .command("github")
  .description("Collect GitHub pull requests and discussion comments into the local dataset")
  .requiredOption("--repo <owner/name>", "GitHub repository in OWNER/REPO format")
  .requiredOption("--dataset <path>", "SQLite dataset path")
  .option("--refresh", "Replace previously collected GitHub data")
  .action(async ({ repo, dataset, refresh }: { repo: string; dataset: string; refresh?: boolean }) => {
    const repository = validateRepository(repo)
    const database = await SqliteDataset.open(dataset)
    try {
      const existing = refresh ? [] : await database.pullRequests(repository)
      const pullRequests = await fetchPullRequestsGraphql(repository, undefined, existing)
      await database.addPullRequests(repository, pullRequests)
      console.log(JSON.stringify({ repository, pullRequests: pullRequests.length }, null, 2))
    } finally {
      database.close()
    }
  })

program
  .command("analyze")
  .description("Run a local analysis against a collected dataset")
  .argument("<analysis>", "Analysis name: code-lifecycle or pr-activity")
  .requiredOption("--dataset <path>", "SQLite dataset path")
  .option("--repo <owner/name>", "Repository for pr-activity")
  .option("--start <date>", "Inclusive start date for pr-activity (YYYY-MM-DD)")
  .option("--end <date>", "Inclusive end date for pr-activity (YYYY-MM-DD)")
  .option("-o, --output <path>", "Write JSON to a file instead of stdout")
  .action(async (analysis: string, options: { dataset: string; repo?: string; start?: string; end?: string; output?: string }) => {
    const { dataset, output } = options
    const database = await SqliteDataset.open(dataset)
    try {
      let result: unknown
      if (analysis === "code-lifecycle") result = await analyzeCodeLifecycle(database)
      else if (analysis === "pr-activity") {
        if (!options.repo || !options.start || !options.end) throw new Error("pr-activity requires --repo, --start, and --end.")
        validateDate(options.start)
        validateDate(options.end)
        result = await analyzePullRequestActivity(database, validateRepository(options.repo), options.start, options.end)
      } else throw new Error(`Unknown analysis "${analysis}".`)
      const serialized = `${JSON.stringify(result, null, 2)}\n`
      if (output) {
        await mkdir(path.dirname(path.resolve(output)), { recursive: true })
        await writeFile(output, serialized, "utf8")
      }
      else process.stdout.write(serialized)
    } finally {
      database.close()
    }
  })

program
  .command("render")
  .description("Render an analysis JSON file as standalone HTML")
  .argument("<analysis>", "Analysis type: pr-activity or code-lifecycle")
  .requiredOption("--input <path>", "Analysis JSON file")
  .option("-o, --output <path>", "HTML output path")
  .action(async (analysis: string, { input, output }: { input: string; output?: string }) => {
    const parsed = JSON.parse(await readFile(input, "utf8")) as unknown
    let html: string
    if (analysis === "pr-activity") {
      const data = parsed as ReportData
      if (!data.repository || !data.start || !data.end || !Array.isArray(data.points)) {
        throw new Error("Input JSON is not a PR activity analysis result.")
      }
      html = renderReport(data)
    } else if (analysis === "code-lifecycle") {
      if (!isCodeLifecycleReport(parsed)) throw new Error("Input JSON is not a code-lifecycle analysis result.")
      html = renderCodeLifecycleReport(parsed)
    } else {
      throw new Error(`HTML rendering is not yet supported for "${analysis}".`)
    }
    const destination = output ?? path.resolve(`${path.basename(input, path.extname(input))}.html`)
    await mkdir(path.dirname(destination), { recursive: true })
    await writeFile(destination, html, "utf8")
    console.log(`Report written to ${destination}`)
  })

await program.parseAsync()
