#!/usr/bin/env node
import { mkdir, unlink, writeFile } from "node:fs/promises"
import path from "node:path"

import type { Command } from "commander"

import { aggregate, validateDate } from "./aggregate.js"
import { defaultCachePath, readCache, writeCache } from "./cache.js"
import { defaultCheckpointPath, GitHubRateLimitError, writeCheckpoint } from "./checkpoint.js"
import { fetchPullRequestsGraphql, validateRepository } from "./github.js"
import { renderReport } from "./report.js"

export function registerGithubPrActivityReportCommand(program: Command): void {
  program
  .command("report")
  .description("Generate standalone reports from GitHub")
  .command("github-pr-activity")
  .description("Generate a historical GitHub pull request activity report")
  .requiredOption("--repo <owner/name>", "GitHub repository in OWNER/REPO format")
  .requiredOption("--start <date>", "Inclusive UTC start date (YYYY-MM-DD)")
  .requiredOption("--end <date>", "Inclusive UTC end date (YYYY-MM-DD)")
  .option("-o, --output <path>", "HTML output path")
  .option("--checkpoint <path>", "Checkpoint path")
  .option("--no-resume", "Ignore an existing checkpoint")
  .option("--cache <path>", "Raw data cache path")
  .option("--refresh", "Manually replace the raw data cache")
  .action(async ({ repo, start, end, output, checkpoint, resume, cache, refresh }: { repo: string; start: string; end: string; output?: string; checkpoint?: string; resume: boolean; cache?: string; refresh?: boolean }) => {
    validateRepository(repo)
    validateDate(start)
    validateDate(end)
    const repository = repo
    const checkpointPath = checkpoint ?? defaultCheckpointPath(repository, start, end)
    const cachePath = cache ?? defaultCachePath(repository)
    const cached = refresh || !resume ? null : await readCache(cachePath, repository, true)
    console.error(`Fetching pull requests and comments for ${repository}...`)
    try {
      let pullRequests
      if (cached?.complete) {
        pullRequests = cached.pullRequests
        console.error(`Using cached GitHub data from ${cached.fetchedAt}: ${pullRequests.length} PRs.`)
      } else {
        console.error(refresh ? `Refreshing raw GitHub data into ${cachePath}.` : cached ? `Resuming incomplete cached data from ${cached.fetchedAt}.` : `No complete cache found; fetching raw GitHub data with GraphQL.`)
        pullRequests = await fetchPullRequestsGraphql(repository, async (progress) => writeCache(cachePath, repository, progress, false), cached?.pullRequests)
        await writeCache(cachePath, repository, pullRequests, true)
      }
      const report = {
        repository,
        start,
        end,
        generatedAt: new Date().toISOString(),
        points: aggregate(pullRequests, start, end)
      }
      const destination = output ?? path.join(process.cwd(), "reports", `repocrumbs_${repository.replace("/", "_")}_${start}_${end}.html`)
      await mkdir(path.dirname(destination), { recursive: true })
      await writeFile(destination, renderReport(report), "utf8")
      await unlink(checkpointPath).catch(() => undefined)
      console.log(`Report written to ${destination}`)
    } catch (error) {
      if (error instanceof GitHubRateLimitError) {
        const metadata = (cached?.pullRequests ?? []).map((pr) => ({
          number: pr.number,
          createdAt: pr.createdAt,
          closedAt: pr.closedAt,
          mergedAt: pr.mergedAt,
          authorIsBot: pr.authorIsBot
        }))
        await writeCheckpoint(checkpointPath, repository, start, end, metadata, cached?.pullRequests ?? [])
        console.error(`Rate-limit checkpoint saved at ${checkpointPath}. Re-run the same command to resume.`)
      }
      throw error
    }
  })
}
