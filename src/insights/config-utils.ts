export type InsightConfigObject = Record<string, unknown>

export function insightConfigObject(value: unknown, label: string): InsightConfigObject {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`${label} must be an object.`)
  }
  return value as InsightConfigObject
}

export function checkInsightKeys(value: InsightConfigObject, allowed: string[], label: string): void {
  const unknown = Object.keys(value).filter((key) => !allowed.includes(key))
  if (unknown.length) {
    throw new Error(`Unknown ${label} key${unknown.length === 1 ? "" : "s"}: ${unknown.join(", ")}.`)
  }
}

export function insightString(value: unknown, label: string): string {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(`${label} must be a non-empty string.`)
  }
  return value
}
