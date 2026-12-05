import { describe, expect, test } from "vitest"

import { aggregate, validateDate } from "../src/aggregate.js"
import type { PullRequest } from "../src/model.js"

describe("aggregate", () => {
  test("rejects calendar dates that roll over", () => {
    expect(() => validateDate("2026-02-30")).toThrow('Invalid date "2026-02-30"')
    expect(validateDate("2024-02-29")).toBe("2024-02-29")
  })

  test("calculates created, open, accumulated, and new comment metrics", () => {
    const pullRequests: PullRequest[] = [
      {
        number: 1,
        createdAt: "2026-01-01T10:00:00Z",
        closedAt: null,
        mergedAt: null,
        authorIsBot: false,
        comments: [
          { createdAt: "2026-01-01T11:00:00Z", authorIsBot: true },
          { createdAt: "2026-01-02T11:00:00Z", authorIsBot: false }
        ]
      },
      {
        number: 2,
        createdAt: "2026-01-02T10:00:00Z",
        closedAt: "2026-01-02T12:00:00Z",
        mergedAt: null,
        authorIsBot: true,
        comments: [{ createdAt: "2026-01-02T11:30:00Z", authorIsBot: true }]
      }
    ]
    const points = aggregate(pullRequests, "2026-01-01", "2026-01-02", new Date("2026-01-03T00:00:00Z"))
    expect(points).toEqual([
      { date: "2026-01-01", created: 1, createdByBots: 0, open: 1, comments: 1, botComments: 1, newComments: 1, newBotComments: 1 },
      { date: "2026-01-02", created: 1, createdByBots: 1, open: 1, comments: 2, botComments: 1, newComments: 2, newBotComments: 1 }
    ])
  })

  test("uses the current time for today's partial cutoff", () => {
    const pullRequests: PullRequest[] = [{ number: 1, createdAt: "2026-01-02T10:00:00Z", closedAt: null, mergedAt: null, authorIsBot: false, comments: [] }]
    expect(aggregate(pullRequests, "2026-01-02", "2026-01-02", new Date("2026-01-02T09:00:00Z"))[0].open).toBe(0)
    expect(aggregate(pullRequests, "2026-01-02", "2026-01-02", new Date("2026-01-02T11:00:00Z"))[0].open).toBe(1)
  })
})
