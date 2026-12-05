import { describe, expect, test } from "vitest"

import { repositoryIdentity } from "../src/domain/repository.js"

describe("repositoryIdentity", () => {
  test("normalizes equivalent GitHub locators", () => {
    const expected = repositoryIdentity("owner/repo")
    expect(repositoryIdentity("https://GitHub.com/OWNER/REPO.git/").identity).toBe(expected.identity)
    expect(repositoryIdentity("git@github.com:Owner/Repo.git").identity).toBe(expected.identity)
    expect(repositoryIdentity(expected.identity).identity).toBe(expected.identity)
  })

  test("preserves non-default host ports in identity", () => {
    expect(repositoryIdentity("https://git.example.test:8443/team/repo").identity)
      .toBe("git.example.test:8443/team/repo")
  })
})
