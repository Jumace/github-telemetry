import type { CommitRecord, Dataset, FileChange, PullRequestRecord } from "../domain/history.js"

export class MemoryDataset implements Dataset {
  private readonly commitRecords = new Map<string, CommitRecord>()
  private readonly changeRecords: FileChange[] = []
  private readonly pullRequestRecords = new Map<string, PullRequestRecord[]>()
  private readonly incompletePullRequestRepositories = new Set<string>()

  async addCommit(commit: CommitRecord): Promise<void> {
    this.commitRecords.set(commit.sha, commit)
  }

  async addChanges(changes: FileChange[]): Promise<void> {
    this.changeRecords.push(...changes)
  }

  async addCommitAndChanges(commit: CommitRecord, changes: FileChange[]): Promise<void> {
    await this.addCommit(commit)
    await this.addChanges(changes)
  }

  async commits(): Promise<CommitRecord[]> {
    return [...this.commitRecords.values()]
  }

  async changes(): Promise<FileChange[]> {
    return [...this.changeRecords]
  }

  async addPullRequests(repository: string, pullRequests: PullRequestRecord[]): Promise<void> {
    this.pullRequestRecords.set(repository, pullRequests)
    this.incompletePullRequestRepositories.delete(repository)
  }

  async savePullRequestProgress(repository: string, pullRequests: PullRequestRecord[]): Promise<void> {
    this.pullRequestRecords.set(repository, pullRequests)
    this.incompletePullRequestRepositories.add(repository)
  }

  async pullRequestsComplete(repository: string): Promise<boolean | undefined> {
    if (!this.pullRequestRecords.has(repository)) return undefined
    return !this.incompletePullRequestRepositories.has(repository)
  }

  async pullRequests(repository: string): Promise<PullRequestRecord[]> {
    return this.pullRequestRecords.get(repository) ?? []
  }
}
