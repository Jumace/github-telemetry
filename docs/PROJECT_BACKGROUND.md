# Project Background

## Purpose

Repository Telemetry helps answer questions about what happened in a code repository. The initial implementation produces GitHub pull request and discussion activity reports. The broader direction is to collect repository facts once and make them available for multiple local analyses.

Examples of questions include:

- How long do lines or functions typically remain unchanged?
- How soon is newly introduced code changed again?
- How does code churn vary over time or across directories?
- How long does review or merge activity take?
- What activity is visible in pull requests and their discussions?

## Goals

- Keep a reusable local record of collected facts.
- Let analyses run repeatedly without repeatedly fetching the same source data.
- Keep collection, analysis, and presentation separate.
- Make results portable and easy to process by emitting JSON.
- Allow additional collectors, analyses, and output formats to be added independently.
- State assumptions and limitations so that metrics are not mistaken for certainty.

## Non-goals and cautions

The tool does not claim to infer intent from a diff alone. A line or function changing does not prove that it was fixed, defective, or improved. “Fix” classification needs additional evidence such as linked issues, labels, or explicit user rules.

Git history is not a perfect record of the development process. Squashes, rebases, force pushes, shallow clones, missing refs, deleted comments, and API limitations affect what can be reconstructed.

## Product direction

The current workflow includes local Git and GitHub collection, a SQLite dataset, an aggregate code-lifecycle analysis for lines and TypeScript/JavaScript functions, and PR/discussion activity analysis. Analyses return JSON. Both code-lifecycle and PR-activity results can be rendered into standalone HTML reports.

Potential future work includes richer symbol identity, confidence-aware line tracking, review latency, file churn, and additional views over the collected facts. The project intentionally reports when code changed and how often; it does not guess whether a change was a fix.
