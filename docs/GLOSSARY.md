# Glossary

## Collection
Retrieving facts from a source and storing normalized records in the local dataset.

## Dataset
The reusable local store of collected repository facts. The current implementation is SQLite.

## Collector
A module that reads a source such as Git or GitHub and writes its facts into the dataset.

## Analysis
A repeatable computation over dataset facts. Analyses produce JSON results and do not fetch external source data.

## Renderer
A module that consumes a saved analysis result and presents it in another format. Current renderers create standalone HTML for PR activity and code lifecycle.

## Commit
A Git revision identified by its SHA. Commits form a directed graph through parent SHAs; history is not necessarily linear.

## File change
A path/status/content change recorded for a commit, with associated diff hunks and available snapshots.

## Code lifecycle
An aggregate analysis of when introduced lines and functions are first changed, how many later revisions are observed, and whether they remain present at selected ages.

## Revision
A later commit that changes a tracked entity. A deletion counts as a change; no attempt is made to infer why it changed.

## PR activity
Daily metrics reconstructed from pull request and discussion timestamps available from GitHub.

## Changed
A later source change was observed for a tracked line/function. This does not imply the prior code was defective or that the edit was a fix.

## Fixed
An intent label that would require additional evidence, for example a linked issue or explicit classification rule. The current analyses do not attempt to infer this; they report changes and their frequency.

## Bot
A user classified by the GitHub response as a bot or by a login ending in `[bot]`.

## UTC day cutoff
The inclusive time boundary used to calculate daily PR activity. Dates are interpreted in UTC.

## Refresh
The explicit `collect github --refresh` action that replaces existing locally stored GitHub records for a repository.
