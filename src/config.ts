import { readFile } from "node:fs/promises"
import path from "node:path"

import { parse, printParseErrorCode, type ParseError } from "jsonc-parser"

import { validateDate } from "./aggregate.js"

export type CodeLifecycleInsight = {
  type: "code-lifecycle"
  branches?: "default" | "all" | string[]
  limit?: number
}
export type PullRequestActivityInsight = {
  type: "pr-activity"
  start: string
  end: string
  combine?: boolean
}
export type ReportInsight = CodeLifecycleInsight | PullRequestActivityInsight

export type RepoCrumbsConfig = {
  configPath: string
  repositories: string[]
  dataset: string
  insights: ReportInsight[]
  jsonOutput?: string
  htmlOutput?: string
}

type JsonObject = Record<string, unknown>

function object(value: unknown, label: string): JsonObject {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`${label} must be an object.`)
  }
  return value as JsonObject
}

function checkKeys(value: JsonObject, allowed: string[], label: string): void {
  const unknown = Object.keys(value).filter((key) => !allowed.includes(key))
  if (unknown.length) throw new Error(`Unknown ${label} key${unknown.length === 1 ? "" : "s"}: ${unknown.join(", ")}.`)
}

function nonEmptyString(value: unknown, label: string): string {
  if (typeof value !== "string" || value.trim() === "") throw new Error(`${label} must be a non-empty string.`)
  return value
}

function parseInsights(value: unknown): ReportInsight[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw new Error("report.insights must be a non-empty array.")
  }
  const insights = value.map((item, index): ReportInsight => {
    const label = `report.insights[${index}]`
    const insight = object(item, label)
    const type = insight.type
    if (type === "code-lifecycle") {
      checkKeys(insight, ["type", "branches", "limit"], label)
      let branches: CodeLifecycleInsight["branches"]
      if (insight.branches !== undefined) {
        if (insight.branches === "default" || insight.branches === "all") {
          branches = insight.branches
        } else if (Array.isArray(insight.branches) && insight.branches.length > 0) {
          branches = insight.branches.map((branch, branchIndex) =>
            nonEmptyString(branch, `${label}.branches[${branchIndex}]`)
          )
          if (new Set(branches).size !== branches.length) throw new Error(`${label}.branches cannot contain duplicate names.`)
        } else {
          throw new Error(`${label}.branches must be "default", "all", or a non-empty list of branch names.`)
        }
      }
      if (insight.limit !== undefined && (!Number.isSafeInteger(insight.limit) || Number(insight.limit) < 1)) {
        throw new Error(`${label}.limit must be a positive integer.`)
      }
      return {
        type,
        ...(branches === undefined ? {} : { branches }),
        ...(insight.limit === undefined ? {} : { limit: insight.limit as number })
      }
    }
    if (type === "pr-activity") {
      checkKeys(insight, ["type", "start", "end", "combine"], label)
      const start = nonEmptyString(insight.start, `${label}.start`)
      const end = nonEmptyString(insight.end, `${label}.end`)
      validateDate(start)
      validateDate(end)
      if (start > end) throw new Error(`${label}.start must not be after ${label}.end.`)
      if (insight.combine !== undefined && typeof insight.combine !== "boolean") {
        throw new Error(`${label}.combine must be a boolean.`)
      }
      return {
        type,
        start,
        end,
        ...(insight.combine === undefined ? {} : { combine: insight.combine })
      }
    }
    throw new Error(`${label}.type must be "code-lifecycle" or "pr-activity".`)
  })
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

  const root = object(parseJsonc(source, discovered), "Config")
  checkKeys(root, ["repositories", "dataset", "report"], "config")
  if (!Array.isArray(root.repositories) || root.repositories.length === 0) {
    throw new Error("repositories must be a non-empty array of repository strings.")
  }
  const repositories = root.repositories.map((repo, index) =>
    nonEmptyString(repo, `repositories[${index}]`)
  )

  const report = object(root.report, "report")
  checkKeys(report, ["insights", "outputs"], "report")
  const insights = parseInsights(report.insights)
  const outputs = report.outputs === undefined ? {} : object(report.outputs, "report.outputs")
  checkKeys(outputs, ["json", "html"], "report.outputs")

  const base = path.dirname(discovered)
  const resolveOptionalPath = (value: unknown, label: string): string | undefined =>
    value === undefined ? undefined : path.resolve(base, nonEmptyString(value, label))

  return {
    configPath: discovered,
    repositories,
    dataset: path.resolve(base, nonEmptyString(root.dataset ?? ".repocrumbs/dataset.sqlite", "dataset")),
    insights,
    jsonOutput: resolveOptionalPath(outputs.json, "report.outputs.json"),
    htmlOutput: resolveOptionalPath(outputs.html, "report.outputs.html")
  }
}
