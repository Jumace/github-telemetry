import { readFile } from "node:fs/promises"
import path from "node:path"

import { parse, printParseErrorCode, type ParseError } from "jsonc-parser"

import { parseInsightConfig } from "./insights/registry.js"
import type { ReportInsight } from "./insights/types.js"

export type {
  CodeHotspotsInsight,
  CodeLifecycleInsight,
  PullRequestActivityInsight,
  PullRequestFlowInsight,
  ReviewFeedbackInsight,
  ReportInsight
} from "./insights/types.js"

export type RepoCrumbsConfig = {
  configPath: string
  repositories: string[]
  dataset: string
  insights: ReportInsight[]
  jsonOutput?: string
  htmlOutput?: string
}

function parseInsights(value: unknown): ReportInsight[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw new Error("report.insights must be a non-empty array.")
  }
  const insights = value.map((item, index) => parseInsightConfig(item, `report.insights[${index}]`))
  const types = insights.map((insight) => insight.type)
  if (new Set(types).size !== types.length) {
    throw new Error("report.insights cannot contain duplicate insight types.")
  }
  return insights
}

function parseJsonc(source: string, configPath: string): unknown {
  const errors: ParseError[] = []
  const parsed = parse(source, errors, { allowTrailingComma: true })
  if (errors.length) {
    const first = errors[0]
    throw new Error(`Invalid JSONC in ${configPath}: ${printParseErrorCode(first.error)} at offset ${first.offset}.`)
  }
  return parsed
}

export async function loadConfig(configArgument?: string, cwd = process.cwd()): Promise<RepoCrumbsConfig> {
  const discovered = configArgument ? path.resolve(cwd, configArgument) : path.join(cwd, ".repocrumbs.jsonc")
  let source: string
  try {
    source = await readFile(discovered, "utf8")
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error)
    throw new Error(`Could not read RepoCrumbs config at ${discovered}: ${detail}`)
  }

  const root = parseJsonc(source, discovered)
  if (!root || typeof root !== "object" || Array.isArray(root)) throw new Error("Config must be an object.")
  const rootObject = root as Record<string, unknown>
  const unknownRootKeys = Object.keys(rootObject).filter((key) => !["repositories", "dataset", "report"].includes(key))
  if (unknownRootKeys.length) throw new Error(`Unknown config key${unknownRootKeys.length === 1 ? "" : "s"}: ${unknownRootKeys.join(", ")}.`)
  if (!Array.isArray(rootObject.repositories) || rootObject.repositories.length === 0) {
    throw new Error("repositories must be a non-empty array of repository strings.")
  }
  const repositories = rootObject.repositories.map((repo, index) => {
    if (typeof repo !== "string" || repo.trim() === "") throw new Error(`repositories[${index}] must be a non-empty string.`)
    return repo
  })

  const report = rootObject.report
  if (!report || typeof report !== "object" || Array.isArray(report)) throw new Error("report must be an object.")
  const reportObject = report as Record<string, unknown>
  const unknownReportKeys = Object.keys(reportObject).filter((key) => !["insights", "outputs"].includes(key))
  if (unknownReportKeys.length) throw new Error(`Unknown report key${unknownReportKeys.length === 1 ? "" : "s"}: ${unknownReportKeys.join(", ")}.`)
  const insights = parseInsights(reportObject.insights)
  const outputs = reportObject.outputs === undefined ? {} : reportObject.outputs
  if (!outputs || typeof outputs !== "object" || Array.isArray(outputs)) throw new Error("report.outputs must be an object.")
  const outputObject = outputs as Record<string, unknown>
  const unknownOutputKeys = Object.keys(outputObject).filter((key) => !["json", "html"].includes(key))
  if (unknownOutputKeys.length) throw new Error(`Unknown report.outputs key${unknownOutputKeys.length === 1 ? "" : "s"}: ${unknownOutputKeys.join(", ")}.`)

  const base = path.dirname(discovered)
  const resolveOptionalPath = (value: unknown, label: string): string | undefined =>
    value === undefined
      ? undefined
      : typeof value === "string" && value.trim() !== ""
        ? path.resolve(base, value)
        : (() => { throw new Error(`${label} must be a non-empty string.`) })()

  return {
    configPath: discovered,
    repositories,
    dataset: path.resolve(
      base,
      typeof rootObject.dataset === "string" && rootObject.dataset.trim() !== ""
        ? rootObject.dataset
        : rootObject.dataset === undefined
          ? ".repocrumbs/dataset.sqlite"
          : (() => { throw new Error("dataset must be a non-empty string.") })()
    ),
    insights,
    jsonOutput: resolveOptionalPath(outputObject.json, "report.outputs.json"),
    htmlOutput: resolveOptionalPath(outputObject.html, "report.outputs.html")
  }
}
