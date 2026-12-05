import { mkdir } from "node:fs/promises"
import path from "node:path"

import { DatabaseSync } from "node:sqlite"

import type { CommitRecord, Dataset, FileChange, PullRequestRecord } from "../domain/history.js"
import { repositoryIdentity, type RepositoryIdentity } from "../domain/repository.js"

const SCHEMA_VERSION = 1

function createSchema(database: DatabaseSync): void {
  database.exec(`
    CREATE TABLE repositories (
      identity TEXT PRIMARY KEY,
      host TEXT NOT NULL,
      namespace TEXT NOT NULL,
      name TEXT NOT NULL,
      display_name TEXT NOT NULL
    );
    CREATE TABLE commits (
      repository_id TEXT NOT NULL REFERENCES repositories(identity),
      sha TEXT NOT NULL,
      parents TEXT NOT NULL,
      author_name TEXT NOT NULL,
      author_email TEXT NOT NULL,
      authored_at TEXT NOT NULL,
      committed_at TEXT NOT NULL,
      subject TEXT NOT NULL,
      body TEXT NOT NULL,
      PRIMARY KEY(repository_id, sha)
    );
    CREATE TABLE file_changes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      repository_id TEXT NOT NULL,
      commit_sha TEXT NOT NULL,
      path TEXT NOT NULL,
      previous_path TEXT,
      status TEXT NOT NULL,
      additions INTEGER NOT NULL,
      deletions INTEGER NOT NULL,
      hunks TEXT NOT NULL,
      old_content TEXT,
      new_content TEXT,
      UNIQUE(repository_id, commit_sha, path),
      FOREIGN KEY(repository_id, commit_sha) REFERENCES commits(repository_id, sha)
    );
    CREATE INDEX file_changes_repo_commit_idx ON file_changes(repository_id, commit_sha);
    CREATE INDEX file_changes_repo_path_idx ON file_changes(repository_id, path);
    CREATE TABLE pull_request_collections (
      repository_id TEXT PRIMARY KEY REFERENCES repositories(identity),
      pull_requests TEXT NOT NULL,
      complete INTEGER NOT NULL,
      updated_at TEXT NOT NULL
    );
    PRAGMA user_version = ${SCHEMA_VERSION};
  `)
}

function tableExists(database: DatabaseSync, name: string): boolean {
  return Boolean(database.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(name))
}

function register(database: DatabaseSync, identity: RepositoryIdentity): void {
  database.prepare(`
    INSERT INTO repositories (identity, host, namespace, name, display_name)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(identity) DO UPDATE SET display_name = excluded.display_name
  `).run(identity.identity, identity.host, identity.namespace, identity.name, identity.displayName)
}

function migrateLegacy(database: DatabaseSync, explicitIdentity?: RepositoryIdentity): void {
  const hasCommits = tableExists(database, "commits")
    && Number(database.prepare("SELECT COUNT(*) AS count FROM commits").get()?.count ?? 0) > 0
  const hasChanges = tableExists(database, "file_changes")
    && Number(database.prepare("SELECT COUNT(*) AS count FROM file_changes").get()?.count ?? 0) > 0
  if ((hasCommits || hasChanges) && !explicitIdentity) {
    throw new Error("This legacy dataset contains Git history but has no repository identity. Reopen it with an explicit repository in config or --repo.")
  }

  const hasCommitsTable = tableExists(database, "commits")
  const hasChangesTable = tableExists(database, "file_changes")
  const hasPullRequestsTable = tableExists(database, "pull_request_collections")

  database.exec("BEGIN IMMEDIATE")
  try {
    if (hasCommitsTable) database.exec("ALTER TABLE commits RENAME TO commits_legacy")
    if (hasChangesTable) database.exec("ALTER TABLE file_changes RENAME TO file_changes_legacy")
    if (hasPullRequestsTable) database.exec("ALTER TABLE pull_request_collections RENAME TO pull_request_collections_legacy")
    createSchema(database)

    if (explicitIdentity) register(database, explicitIdentity)
    if (hasCommitsTable) {
      const rows = database.prepare("SELECT sha, parents, author_name, author_email, authored_at, committed_at, subject, body FROM commits_legacy").all()
      const insert = database.prepare(`
        INSERT INTO commits (repository_id, sha, parents, author_name, author_email, authored_at, committed_at, subject, body)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      for (const row of rows) {
        insert.run(explicitIdentity!.identity, row.sha, row.parents, row.author_name, row.author_email, row.authored_at, row.committed_at, row.subject, row.body)
      }
    }
    if (hasChangesTable) {
      const legacyColumns = new Set(database.prepare("PRAGMA table_info(file_changes_legacy)").all().map((row) => String(row.name)))
      const oldContent = legacyColumns.has("old_content") ? "old_content" : "NULL AS old_content"
      const newContent = legacyColumns.has("new_content") ? "new_content" : "NULL AS new_content"
      const rows = database.prepare(`
        SELECT commit_sha, path, previous_path, status, additions, deletions, hunks, ${oldContent}, ${newContent}
        FROM file_changes_legacy
      `).all()
      const insert = database.prepare(`
        INSERT INTO file_changes (repository_id, commit_sha, path, previous_path, status, additions, deletions, hunks, old_content, new_content)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      for (const row of rows) {
        insert.run(explicitIdentity!.identity, row.commit_sha, row.path, row.previous_path, row.status, row.additions, row.deletions, row.hunks, row.old_content, row.new_content)
      }
    }
    if (hasPullRequestsTable) {
      const rows = database.prepare("SELECT repository, pull_requests, updated_at FROM pull_request_collections_legacy").all()
      const insert = database.prepare(`
        INSERT INTO pull_request_collections (repository_id, pull_requests, complete, updated_at) VALUES (?, ?, 1, ?)
      `)
      for (const row of rows) {
        const identity = repositoryIdentity(String(row.repository))
        register(database, identity)
        insert.run(identity.identity, row.pull_requests, row.updated_at)
      }
    }

    if (hasChangesTable) database.exec("DROP TABLE file_changes_legacy")
    if (hasCommitsTable) database.exec("DROP TABLE commits_legacy")
    if (hasPullRequestsTable) database.exec("DROP TABLE pull_request_collections_legacy")
    database.exec("COMMIT")
  } catch (error) {
    database.exec("ROLLBACK")
    throw error
  }
}

export class SqliteDataset implements Dataset {
  private constructor(
    private readonly database: DatabaseSync,
    private readonly defaultRepository?: RepositoryIdentity
  ) {}

  static async open(databasePath: string, repository?: RepositoryIdentity | string): Promise<SqliteDataset> {
    await mkdir(path.dirname(databasePath), { recursive: true })
    const database = new DatabaseSync(databasePath)
    try {
      database.exec("PRAGMA foreign_keys = ON")
      const identity = typeof repository === "string" ? repositoryIdentity(repository) : repository
      const version = Number(database.prepare("PRAGMA user_version").get()?.user_version ?? 0)
      if (version > SCHEMA_VERSION) {
        throw new Error(`Dataset schema version ${version} is newer than this RepoCrumbs version supports (${SCHEMA_VERSION}).`)
      }
      if (version === 0) {
        if (tableExists(database, "commits") || tableExists(database, "file_changes") || tableExists(database, "pull_request_collections")) {
          migrateLegacy(database, identity)
        } else {
          createSchema(database)
        }
      }
      if (identity) register(database, identity)
      return new SqliteDataset(database, identity)
    } catch (error) {
      database.close()
      throw error
    }
  }

  registerRepository(value: string | RepositoryIdentity): void {
    register(this.database, typeof value === "string" ? repositoryIdentity(value) : value)
  }

  repositoryIdentities(): string[] {
    return this.database.prepare("SELECT identity FROM repositories ORDER BY identity")
      .all()
      .map((row) => String(row.identity))
  }

  private repositoryId(): string {
    if (!this.defaultRepository) throw new Error("This dataset handle is not scoped to a repository.")
    return this.defaultRepository.identity
  }

  async addCommit(commit: CommitRecord): Promise<void> {
    this.database.prepare(`
      INSERT INTO commits (repository_id, sha, parents, author_name, author_email, authored_at, committed_at, subject, body)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(repository_id, sha) DO UPDATE SET
        parents = excluded.parents,
        author_name = excluded.author_name,
        author_email = excluded.author_email,
        authored_at = excluded.authored_at,
        committed_at = excluded.committed_at,
        subject = excluded.subject,
        body = excluded.body
    `).run(
      this.repositoryId(),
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
      INSERT INTO file_changes (repository_id, commit_sha, path, previous_path, status, additions, deletions, hunks, old_content, new_content)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(repository_id, commit_sha, path) DO UPDATE SET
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
        this.repositoryId(),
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

  async addCommitAndChanges(commit: CommitRecord, changes: FileChange[]): Promise<void> {
    this.database.exec("BEGIN IMMEDIATE")
    try {
      await this.addCommit(commit)
      await this.addChanges(changes)
      this.database.exec("COMMIT")
    } catch (error) {
      this.database.exec("ROLLBACK")
      throw error
    }
  }

  async commits(): Promise<CommitRecord[]> {
    const repositoryId = this.defaultRepository?.identity
    const rows = repositoryId
      ? this.database.prepare(`
          SELECT sha, parents, author_name, author_email, authored_at, committed_at, subject, body
          FROM commits WHERE repository_id = ? ORDER BY committed_at, sha
        `).all(repositoryId)
      : this.database.prepare(`
          SELECT sha, parents, author_name, author_email, authored_at, committed_at, subject, body
          FROM commits ORDER BY committed_at, sha
        `).all()
    return rows.map((row) => ({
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
    const repositoryId = this.defaultRepository?.identity
    const rows = repositoryId
      ? this.database.prepare(`
          SELECT commit_sha, path, previous_path, status, additions, deletions, hunks, old_content, new_content
          FROM file_changes WHERE repository_id = ? ORDER BY id
        `).all(repositoryId)
      : this.database.prepare(`
          SELECT commit_sha, path, previous_path, status, additions, deletions, hunks, old_content, new_content
          FROM file_changes ORDER BY id
        `).all()
    return rows.map((row) => ({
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
    this.writePullRequests(repository, pullRequests, true)
  }

  async savePullRequestProgress(repository: string, pullRequests: PullRequestRecord[]): Promise<void> {
    this.writePullRequests(repository, pullRequests, false)
  }

  private writePullRequests(repository: string, pullRequests: PullRequestRecord[], complete: boolean): void {
    const identity = repositoryIdentity(repository)
    register(this.database, identity)
    this.database.prepare(`
      INSERT INTO pull_request_collections (repository_id, pull_requests, complete, updated_at)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(repository_id) DO UPDATE SET
        pull_requests = excluded.pull_requests,
        complete = excluded.complete,
        updated_at = excluded.updated_at
    `).run(identity.identity, JSON.stringify(pullRequests), complete ? 1 : 0, new Date().toISOString())
  }

  async pullRequests(repository: string): Promise<PullRequestRecord[]> {
    const identity = repositoryIdentity(repository)
    const row = this.database.prepare("SELECT pull_requests FROM pull_request_collections WHERE repository_id = ?").get(identity.identity)
    return row ? JSON.parse(String(row.pull_requests)) as PullRequestRecord[] : []
  }

  async pullRequestsComplete(repository: string): Promise<boolean | undefined> {
    const identity = repositoryIdentity(repository)
    const row = this.database.prepare("SELECT complete FROM pull_request_collections WHERE repository_id = ?").get(identity.identity)
    return row ? row.complete === 1 : undefined
  }

  close(): void {
    this.database.close()
  }
}
