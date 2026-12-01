import type { CommitRecord, Dataset, FileChange, PullRequestRecord } from "../domain/history.js"

export class MemoryDataset implements Dataset {
  private readonly commitRecords = new Map<string, CommitRecord>()
  private readonly changeRecords: FileChange[] = []
  private readonly pullRequestRecords = new Map<string, PullRequestRecord[]>()

  async addCommit(commit: CommitRecord): Promise<void> {
    this.commitRecords.set(commit.sha, commit)
  }

  async addChanges(changes: FileChange[]): Promise<void> {
    this.changeRecords.push(...changes)
  }

  async commits(): Promise<CommitRecord[]> {
    return [...this.commitRecords.values()]
  }

  async changes(): Promise<FileChange[]> {
    return [...this.changeRecords]
  }

  async addPullRequests(repository: string, pullRequests: PullRequestRecord[]): Promise<void> {
    this.pullRequestRecords.set(repository, pullRequests)
  }

  async pullRequests(repository: string): Promise<PullRequestRecord[]> {
    return this.pullRequestRecords.get(repository) ?? []
  }
}
