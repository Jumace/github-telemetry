import { describe, expect, test } from "vitest"

import { isBot, selectRelevantPullRequests, validateRepository } from "../src/github.js"

describe("isBot", () => {
  test("recognizes REST and GraphQL bot users", () => {
    expect(isBot({ type: "Bot" })).toBe(true)
    expect(isBot({ __typename: "Bot" })).toBe(true)
    expect(isBot({ login: "dependabot[bot]" })).toBe(true)
    expect(isBot({ __typename: "User", login: "human" })).toBe(false)
    expect(isBot(null)).toBe(false)
  })
})

describe("validateRepository", () => {
  test("accepts an owner and repository", () => {
    expect(validateRepository("owner/repo")).toBe("owner/repo")
  })

  test("rejects values that are not OWNER/REPO", () => {
    expect(() => validateRepository("falcon-renderer")).toThrow("Use OWNER/REPO")
    expect(() => validateRepository("owner/repo/extra")).toThrow("Use OWNER/REPO")
    expect(() => validateRepository("owner /repo")).toThrow("Use OWNER/REPO")
  })
})

describe("selectRelevantPullRequests", () => {
  test("excludes PRs that cannot contribute to the requested range", () => {
    const relevant = selectRelevantPullRequests(
      [
        { number: 1, createdAt: "2026-01-01T00:00:00Z", closedAt: "2026-01-02T00:00:00Z", mergedAt: null, authorIsBot: false },
        { number: 2, createdAt: "2026-01-03T00:00:00Z", closedAt: null, mergedAt: null, authorIsBot: false },
        { number: 3, createdAt: "2026-01-03T00:00:00Z", closedAt: "2026-01-04T00:00:00Z", mergedAt: null, authorIsBot: false },
        { number: 4, createdAt: "2025-01-01T00:00:00Z", closedAt: "2025-12-31T00:00:00Z", mergedAt: null, authorIsBot: false }
      ],
      "2026-01-03",
      "2026-01-03",
      new Date("2026-01-04T00:00:00Z")
    )

    expect(relevant.map((pr) => pr.number)).toEqual([2, 3])
  })
})

describe("GraphQL query sizing", () => {
  test("keeps nested comment retrieval out of the PR metadata query", async () => {
    const source = await import("node:fs/promises").then(({ readFile }) => readFile(new URL("../src/github.ts", import.meta.url), "utf8"))
    const metadataQueryStart = source.indexOf("const pullRequestQuery")
    const metadataQueryEnd = source.indexOf("const pullRequestCommentsQuery")
    const metadataQuery = source.slice(metadataQueryStart, metadataQueryEnd)
    expect(metadataQuery).not.toContain("comments(first:")
    expect(metadataQuery).not.toContain("reviewThreads(first:")
    expect(metadataQuery).not.toContain("reviews(first:")
    expect(source).toContain("reviews(first: 100)")
    expect(source).toContain("submittedAt state author { __typename login }")
    expect(source).toContain("reviewThreads(first: 50)")
    expect(source).toContain("comments(first: 50)")
  })
})
