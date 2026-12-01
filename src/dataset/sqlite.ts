import { mkdir } from "node:fs/promises"
import path from "node:path"

import { DatabaseSync } from "node:sqlite"

import type { CommitRecord, Dataset, FileChange, PullRequestRecord } from "../domain/history.js"

export class SqliteDataset implements Dataset {
  private readonly database: DatabaseSync

  private constructor(database: DatabaseSync) {
    this.database = database
  }

  static async open(databasePath: string): Promise<SqliteDataset> {
    await mkdir(path.dirname(databasePath), { recursive: true })
    const database = new DatabaseSync(databasePath)
    database.exec(`
      CREATE TABLE IF NOT EXISTS commits (
        sha TEXT PRIMARY KEY,
        parents TEXT NOT NULL,
        author_name TEXT NOT NULL,
        author_email TEXT NOT NULL,
        authored_at TEXT NOT NULL,
        committed_at TEXT NOT NULL,
        subject TEXT NOT NULL,
        body TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS file_changes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        commit_sha TEXT NOT NULL REFERENCES commits(sha),
        path TEXT NOT NULL,
        previous_path TEXT,
        status TEXT NOT NULL,
        additions INTEGER NOT NULL,
        deletions INTEGER NOT NULL,
        hunks TEXT NOT NULL,
        old_content TEXT,
        new_content TEXT,
        UNIQUE(commit_sha, path)
      );
      CREATE INDEX IF NOT EXISTS file_changes_commit_idx ON file_changes(commit_sha);
      CREATE INDEX IF NOT EXISTS file_changes_path_idx ON file_changes(path);
      CREATE TABLE IF NOT EXISTS pull_request_collections (
        repository TEXT PRIMARY KEY,
        pull_requests TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `)
    const columns = database.prepare("PRAGMA table_info(file_changes)").all().map((row) => String(row.name))
    if (!columns.includes("old_content")) database.exec("ALTER TABLE file_changes ADD COLUMN old_content TEXT")
    if (!columns.includes("new_content")) database.exec("ALTER TABLE file_changes ADD COLUMN new_content TEXT")
    return new SqliteDataset(database)
  }

  async addCommit(commit: CommitRecord): Promise<void> {
    this.database.prepare(`
      INSERT INTO commits (sha, parents, author_name, author_email, authored_at, committed_at, subject, body)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(sha) DO UPDATE SET
        parents = excluded.parents,
        author_name = excluded.author_name,
        author_email = excluded.author_email,
        authored_at = excluded.authored_at,
        committed_at = excluded.committed_at,
        subject = excluded.subject,
        body = excluded.body
    `).run(
      commit.sha,
      JSON.stringify(commit.parents),
      commit.authorName,
      commit.authorEmail,
      commit.authoredAt,
      commit.committedAt,
      commit.subject,
      commit.body
    )
  }

  async addChanges(changes: FileChange[]): Promise<void> {
    const statement = this.database.prepare(`
      INSERT INTO file_changes (commit_sha, path, previous_path, status, additions, deletions, hunks, old_content, new_content)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(commit_sha, path) DO UPDATE SET
        previous_path = excluded.previous_path,
        status = excluded.status,
        additions = excluded.additions,
        deletions = excluded.deletions,
        hunks = excluded.hunks,
        old_content = excluded.old_content,
        new_content = excluded.new_content
    `)
    for (const change of changes) {
      statement.run(
        change.commitSha,
        change.path,
        change.previousPath,
        change.status,
        change.additions,
        change.deletions,
        JSON.stringify(change.hunks),
        change.oldContent ?? null,
        change.newContent ?? null
      )
    }
  }

  async commits(): Promise<CommitRecord[]> {
    return this.database.prepare(`
      SELECT sha, parents, author_name, author_email, authored_at, committed_at, subject, body
      FROM commits ORDER BY committed_at, sha
    `).all().map((row) => ({
      sha: String(row.sha),
      parents: JSON.parse(String(row.parents)) as string[],
      authorName: String(row.author_name),
      authorEmail: String(row.author_email),
      authoredAt: String(row.authored_at),
      committedAt: String(row.committed_at),
      subject: String(row.subject),
      body: String(row.body)
    }))
  }

  async changes(): Promise<FileChange[]> {
    return this.database.prepare(`
      SELECT commit_sha, path, previous_path, status, additions, deletions, hunks, old_content, new_content
      FROM file_changes ORDER BY id
    `).all().map((row) => ({
      commitSha: String(row.commit_sha),
      path: String(row.path),
      previousPath: row.previous_path === null ? null : String(row.previous_path),
      status: String(row.status) as FileChange["status"],
      additions: Number(row.additions),
      deletions: Number(row.deletions),
      hunks: JSON.parse(String(row.hunks)) as FileChange["hunks"],
      oldContent: row.old_content === null ? null : String(row.old_content),
      newContent: row.new_content === null ? null : String(row.new_content)
    }))
  }

  async addPullRequests(repository: string, pullRequests: PullRequestRecord[]): Promise<void> {
    this.database.prepare(`
      INSERT INTO pull_request_collections (repository, pull_requests, updated_at)
      VALUES (?, ?, ?)
      ON CONFLICT(repository) DO UPDATE SET
        pull_requests = excluded.pull_requests,
        updated_at = excluded.updated_at
    `).run(repository, JSON.stringify(pullRequests), new Date().toISOString())
  }

  async pullRequests(repository: string): Promise<PullRequestRecord[]> {
    const row = this.database.prepare("SELECT pull_requests FROM pull_request_collections WHERE repository = ?").get(repository)
    return row ? JSON.parse(String(row.pull_requests)) as PullRequestRecord[] : []
  }

  close(): void {
    this.database.close()
  }
}
