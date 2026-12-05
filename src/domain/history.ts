export type CommitRecord = {
  sha: string
  parents: string[]
  authorName: string
  authorEmail: string
  authoredAt: string
  committedAt: string
  subject: string
  body: string
}

export type FileChangeStatus = "added" | "modified" | "deleted" | "renamed" | "copied"

export type DiffHunk = {
  oldStart: number
  oldCount: number
  newStart: number
  newCount: number
  addedLines: string[]
}

export type FileChange = {
  commitSha: string
  path: string
  previousPath: string | null
  status: FileChangeStatus
  additions: number
  deletions: number
  hunks: DiffHunk[]
  oldContent?: string | null
  newContent?: string | null
}

export type LineLifetime = {
  path: string
  content: string
  introducedIn: string
  introducedAt: string
  firstChangedIn: string | null
  firstChangedAt: string | null
  changeCount: number
  deletedIn: string | null
  deletedAt: string | null
}

export type FunctionLifetime = {
  path: string
  name: string
  kind: "function" | "method" | "arrow"
  introducedIn: string
  introducedAt: string
  firstChangedIn: string | null
  firstChangedAt: string | null
  changeCount: number
  deletedIn: string | null
  deletedAt: string | null
}

export type DiscussionComment = {
  createdAt: string
  authorIsBot: boolean
}

export type PullRequestReview = {
  submittedAt: string
  state: string
  authorLogin: string | null
  authorIsBot: boolean
}

export type PullRequestRecord = {
  number: number
  createdAt: string
  updatedAt?: string
  closedAt: string | null
  mergedAt: string | null
  authorIsBot: boolean
  authorLogin?: string | null
  comments: DiscussionComment[]
  reviews?: PullRequestReview[]
}

export type Dataset = {
  addCommit(commit: CommitRecord): Promise<void>
  addChanges(changes: FileChange[]): Promise<void>
  addCommitAndChanges?(commit: CommitRecord, changes: FileChange[]): Promise<void>
  commits(): Promise<CommitRecord[]>
  changes(): Promise<FileChange[]>
  addPullRequests(repository: string, pullRequests: PullRequestRecord[]): Promise<void>
  pullRequests(repository: string): Promise<PullRequestRecord[]>
  pullRequestsComplete?(repository: string): Promise<boolean | undefined>
  savePullRequestProgress?(repository: string, pullRequests: PullRequestRecord[]): Promise<void>
}
