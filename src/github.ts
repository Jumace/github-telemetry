import { execFile } from "node:child_process"
import { promisify } from "node:util"

import { GitHubRateLimitError } from "./checkpoint.js"
import type { Comment, PullRequest, PullRequestMetadata, PullRequestReview } from "./model.js"

const execFileAsync = promisify(execFile)

type ApiPullRequest = {
  number: number
  created_at: string
  closed_at: string | null
  merged_at: string | null
  user: { type?: string; login?: string } | null
}

type ApiComment = {
  created_at: string
  user: { type?: string; login?: string } | null
}

type GraphqlUser = { __typename?: string; login?: string } | null

type GraphqlComment = { createdAt: string; author: GraphqlUser }
type GraphqlReview = { submittedAt: string | null; state: string; author: GraphqlUser }

type GraphqlPullRequest = {
  number: number
  createdAt: string
  updatedAt: string
  closedAt: string | null
  mergedAt: string | null
  author: GraphqlUser
  reviews?: { nodes: GraphqlReview[]; pageInfo: { hasNextPage: boolean } }
}

type GraphqlPullRequestComments = {
  comments: { nodes: GraphqlComment[]; pageInfo: { hasNextPage: boolean } }
  reviewThreads: { nodes: { comments: { nodes: GraphqlComment[]; pageInfo: { hasNextPage: boolean } } }[]; pageInfo: { hasNextPage: boolean } }
  reviews: { nodes: GraphqlReview[]; pageInfo: { hasNextPage: boolean } }
}

type GraphqlResponse = {
  data: {
    repository: {
      pullRequests: {
        nodes: GraphqlPullRequest[]
        pageInfo: { hasNextPage: boolean; endCursor: string | null }
      }
    }
  }
  errors?: { message: string }[]
}

export function isBot(user: { type?: string; __typename?: string; login?: string } | null): boolean {
  return user?.type === "Bot" || user?.__typename === "Bot" || user?.login?.endsWith("[bot]") === true
}

async function ghJson<T>(args: string[]): Promise<T> {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      const { stdout } = await execFileAsync("gh", ["api", ...args], { maxBuffer: 100 * 1024 * 1024 })
      return JSON.parse(stdout) as T
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      const rateLimited = message.includes("HTTP 429") || message.includes("abuse detection")
      if (!rateLimited || attempt === 3) {
        if (rateLimited) throw new GitHubRateLimitError(`GitHub API rate limit: ${message}`)
        throw new Error(`GitHub API request failed: ${message}`)
      }
      const delayMs = 2 ** attempt * 2_000
      console.error(`GitHub rate limit detected; retrying in ${delayMs / 1000}s...`)
      await new Promise((resolve) => setTimeout(resolve, delayMs))
    }
  }
  throw new GitHubRateLimitError("GitHub API rate limit persisted after retries")
}

async function paginated<T>(endpoint: string): Promise<T[]> {
  const pages = await ghJson<T[][]>([endpoint, "--paginate", "--slurp"])
  return pages.flat()
}

const pullRequestQuery = `query($owner: String!, $name: String!, $after: String) {
  repository(owner: $owner, name: $name) {
    pullRequests(first: 100, after: $after, states: [OPEN, CLOSED], orderBy: { field: CREATED_AT, direction: ASC }) {
      nodes {
        number
        createdAt
        updatedAt
        closedAt
        mergedAt
        author { __typename login }
      }
      pageInfo { hasNextPage endCursor }
    }
  }
}`

const pullRequestCommentsQuery = `query($owner: String!, $name: String!, $number: Int!) {
  repository(owner: $owner, name: $name) {
    pullRequest(number: $number) {
      reviews(first: 100) {
        nodes { submittedAt state author { __typename login } }
        pageInfo { hasNextPage }
      }
      comments(first: 100) {
        nodes { createdAt author { __typename login } }
        pageInfo { hasNextPage }
      }
      reviewThreads(first: 50) {
        nodes {
          comments(first: 50) {
            nodes { createdAt author { __typename login } }
            pageInfo { hasNextPage }
          }
        }
        pageInfo { hasNextPage }
      }
    }
  }
}`

async function graphql<T>(query: string, variables: Record<string, string | number>): Promise<T> {
  const args = ["graphql", "-f", `query=${query}`]
  for (const [key, value] of Object.entries(variables)) args.push(typeof value === "number" ? "-F" : "-f", `${key}=${value}`)
  const { stdout } = await execFileAsync("gh", ["api", ...args], { maxBuffer: 100 * 1024 * 1024 }).catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error)
    if (message.includes("HTTP 429") || message.includes("abuse detection")) throw new GitHubRateLimitError(message)
    throw new Error(`GitHub API request failed: ${message}`)
  })
  const result = JSON.parse(stdout) as T & { errors?: { message: string }[] }
  if (result.errors?.length) {
    const message = result.errors.map((error) => error.message).join("; ")
    if (message.includes("rate limit") || message.includes("abuse")) throw new GitHubRateLimitError(message)
    throw new Error(`GitHub GraphQL request failed: ${message}`)
  }
  return result
}

function graphqlComment(comment: GraphqlComment): Comment {
  return { createdAt: comment.createdAt, authorIsBot: isBot(comment.author) }
}

async function fetchPullRequestDiscussion(
  owner: string,
  name: string,
  number: number
): Promise<{ comments: Comment[]; reviews: PullRequestReview[] }> {
  const result = await graphql<{ data: { repository: { pullRequest: GraphqlPullRequestComments } } }>(pullRequestCommentsQuery, {
    owner,
    name,
    number
  })
  const pullRequest = result.data.repository.pullRequest
  if (
    pullRequest.comments.pageInfo.hasNextPage ||
    pullRequest.reviews.pageInfo.hasNextPage ||
    pullRequest.reviewThreads.pageInfo.hasNextPage ||
    pullRequest.reviewThreads.nodes.some((thread) => thread.comments.pageInfo.hasNextPage)
  ) {
    throw new Error(`Pull request #${number} has more reviews or comments than the current GraphQL batch can retrieve.`)
  }
  return {
    comments: [
      ...pullRequest.comments.nodes,
      ...pullRequest.reviewThreads.nodes.flatMap((thread) => thread.comments.nodes)
    ].map(graphqlComment),
    reviews: pullRequest.reviews.nodes.flatMap((review) => review.submittedAt ? [{
      submittedAt: review.submittedAt,
      state: review.state,
      authorLogin: review.author?.login ?? null,
      authorIsBot: isBot(review.author)
    }] : [])
  }
}

export async function fetchPullRequestsGraphql(
  repository: string,
  onProgress?: (pullRequests: PullRequest[]) => Promise<void>,
  existing: PullRequest[] = []
): Promise<PullRequest[]> {
  const [owner, name] = repository.split("/")
  const pullRequests: PullRequest[] = [...existing]
  const existingByNumber = new Map(existing.map((pr) => [pr.number, pr]))
  let after: string | undefined
  do {
    const variables: Record<string, string> = { owner, name }
    if (after) variables.after = after
    const result = await graphql<GraphqlResponse>(pullRequestQuery, variables)
    const page = result.data.repository.pullRequests
    for (const pr of page.nodes) {
      const prior = existingByNumber.get(pr.number)
      if (prior?.updatedAt === pr.updatedAt && prior.reviews !== undefined) continue
      const { comments, reviews } = await fetchPullRequestDiscussion(owner, name, pr.number)
      const refreshed: PullRequest = {
        number: pr.number,
        createdAt: pr.createdAt,
        updatedAt: pr.updatedAt,
        closedAt: pr.closedAt,
        mergedAt: pr.mergedAt,
        authorIsBot: isBot(pr.author),
        authorLogin: pr.author?.login ?? null,
        comments,
        reviews
      }
      const priorIndex = pullRequests.findIndex((candidate) => candidate.number === pr.number)
      if (priorIndex === -1) pullRequests.push(refreshed)
      else pullRequests[priorIndex] = refreshed
      existingByNumber.set(pr.number, refreshed)
      if (onProgress) await onProgress(pullRequests)
    }
    after = page.pageInfo.hasNextPage ? page.pageInfo.endCursor ?? undefined : undefined
  } while (after)
  return pullRequests
}

export function validateRepository(repository: string): string {
  if (!/^[^/\s]+\/[^/\s]+$/.test(repository)) {
    throw new Error(`Invalid repository "${repository}". Use OWNER/REPO.`)
  }
  return repository
}

export function selectRelevantPullRequests(
  pullRequests: PullRequestMetadata[],
  start: string,
  end: string,
  now = new Date()
): PullRequestMetadata[] {
  const startTime = Date.parse(`${start}T00:00:00Z`)
  const endStart = Date.parse(`${end}T00:00:00Z`)
  const endTime = Math.min(endStart + 86_400_000 - 1, now.getTime())
  return pullRequests.filter((pr) => {
    const createdTime = Date.parse(pr.createdAt)
    const closedTime = pr.closedAt ? Date.parse(pr.closedAt) : Infinity
    const mergedTime = pr.mergedAt ? Date.parse(pr.mergedAt) : Infinity
    return createdTime <= endTime && Math.min(closedTime, mergedTime) > startTime
  })
}

export async function fetchPullRequests(
  repository: string,
  start: string,
  end: string,
  onProgress?: (relevant: PullRequestMetadata[], completed: PullRequest[]) => Promise<void>,
  existing?: { relevant: PullRequestMetadata[]; completed: PullRequest[] }
): Promise<PullRequest[]> {
  const apiPrs = await paginated<ApiPullRequest>(`repos/${repository}/pulls?state=all&sort=created&direction=asc&per_page=100`)
  const metadata: PullRequestMetadata[] = apiPrs.map((pr) => ({
    number: pr.number,
    createdAt: pr.created_at,
    closedAt: pr.closed_at,
    mergedAt: pr.merged_at,
    authorIsBot: isBot(pr.user)
  }))
  const relevant = existing && existing.relevant.length > 0 ? existing.relevant : selectRelevantPullRequests(metadata, start, end)
  const completed = existing?.completed ?? []
  const completedNumbers = new Set(completed.map((pr) => pr.number))
  console.error(`Found ${metadata.length} PRs; fetching comments for ${relevant.length} relevant PRs.`)
  for (const pr of relevant) {
    if (completedNumbers.has(pr.number)) continue
    const rawComments = await paginated<ApiComment>(`repos/${repository}/issues/${pr.number}/comments?per_page=100`)
    const rawReviewComments = await paginated<ApiComment>(`repos/${repository}/pulls/${pr.number}/comments?per_page=100`)
    const comments: Comment[] = [...rawComments, ...rawReviewComments].map((comment) => ({
      createdAt: comment.created_at,
      authorIsBot: isBot(comment.user)
    }))
    const fetched: PullRequest = {
      number: pr.number,
      createdAt: pr.createdAt,
      closedAt: pr.closedAt,
      mergedAt: pr.mergedAt,
      authorIsBot: pr.authorIsBot,
      comments
    }
    completed.push(fetched)
    if (onProgress) await onProgress(relevant, completed)
  }
  return completed
}
