import type { DatePoint, PullRequest } from "./model.js"

const DAY_MS = 86_400_000

export function validateDate(value: string): string {
  const timestamp = /^\d{4}-\d{2}-\d{2}$/.test(value) ? Date.parse(`${value}T00:00:00Z`) : Number.NaN
  if (Number.isNaN(timestamp) || new Date(timestamp).toISOString().slice(0, 10) !== value) {
    throw new Error(`Invalid date "${value}". Use YYYY-MM-DD.`)
  }
  return value
}

export function datesBetween(start: string, end: string): string[] {
  const first = Date.parse(`${validateDate(start)}T00:00:00Z`)
  const last = Date.parse(`${validateDate(end)}T00:00:00Z`)
  if (first > last) throw new Error("The start date must not be after the end date.")
  return Array.from({ length: Math.floor((last - first) / DAY_MS) + 1 }, (_, index) =>
    new Date(first + index * DAY_MS).toISOString().slice(0, 10)
  )
}

function cutoff(date: string, now: Date): number {
  const dayStart = Date.parse(`${date}T00:00:00Z`)
  const tomorrow = dayStart + DAY_MS
  return tomorrow > now.getTime() ? now.getTime() : tomorrow - 1
}

function createdOn(date: string, timestamp: string): boolean {
  return timestamp.slice(0, 10) === date
}

function isOpenAt(pr: PullRequest, timestamp: number): boolean {
  const created = Date.parse(pr.createdAt)
  const closed = pr.closedAt ? Date.parse(pr.closedAt) : Infinity
  const merged = pr.mergedAt ? Date.parse(pr.mergedAt) : Infinity
  return created <= timestamp && closed > timestamp && merged > timestamp
}

export function aggregate(
  pullRequests: PullRequest[],
  start: string,
  end: string,
  now = new Date()
): DatePoint[] {
  return datesBetween(start, end).map((date) => {
    const endOfDay = cutoff(date, now)
    const openPrs = pullRequests.filter((pr) => isOpenAt(pr, endOfDay))
    const createdPrs = pullRequests.filter((pr) => createdOn(date, pr.createdAt))
    const comments = openPrs.flatMap((pr) => pr.comments.filter((comment) => Date.parse(comment.createdAt) <= endOfDay))
    const newComments = pullRequests.flatMap((pr) =>
      pr.comments.filter(
        (comment) => createdOn(date, comment.createdAt) && isOpenAt(pr, Date.parse(comment.createdAt))
      )
    )
    return {
      date,
      created: createdPrs.length,
      createdByBots: createdPrs.filter((pr) => pr.authorIsBot).length,
      open: openPrs.length,
      comments: comments.length,
      botComments: comments.filter((comment) => comment.authorIsBot).length,
      newComments: newComments.length,
      newBotComments: newComments.filter((comment) => comment.authorIsBot).length
    }
  })
}
