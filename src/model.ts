export type Comment = {
  createdAt: string
  authorIsBot: boolean
}

export type PullRequestReview = {
  submittedAt: string
  state: string
  authorLogin: string | null
  authorIsBot: boolean
}

export type PullRequest = {
  number: number
  createdAt: string
  updatedAt?: string
  closedAt: string | null
  mergedAt: string | null
  authorIsBot: boolean
  authorLogin?: string | null
  comments: Comment[]
  reviews?: PullRequestReview[]
}

export type PullRequestMetadata = Omit<PullRequest, "comments">

export type TelemetryCheckpoint = {
  repository: string
  start: string
  end: string
  relevant: PullRequestMetadata[]
  completed: PullRequest[]
  updatedAt: string
}

export type DatePoint = {
  date: string
  created: number
  createdByBots: number
  open: number
  comments: number
  botComments: number
  newComments: number
  newBotComments: number
}

export type ReportData = {
  repository: string
  start: string
  end: string
  generatedAt: string
  points: DatePoint[]
}

export type TelemetryCache = {
  schemaVersion: 1
  repository: string
  fetchedAt: string
  complete: boolean
  pullRequests: PullRequest[]
}
