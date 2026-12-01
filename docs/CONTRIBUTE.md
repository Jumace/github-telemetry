# Contribute

## Development setup

1. Install Node.js 22.5 or newer.
2. Clone the repository and run `npm install`.
3. Run `npm test`, `npm run build`, and `npm run lint`.

## Design guidelines

- Keep collection, persistence, analysis, and rendering separate.
- Prefer a small interface with substantial behavior behind it.
- Add seams where implementations actually vary; avoid speculative abstractions.
- Persist source facts, and make derived results reproducible.
- Keep analysis output JSON-serializable.
- Document assumptions, identity rules, and confidence limits.
- Do not describe a change as a fix unless the analysis has evidence of intent.

## Change workflow

- Add or update behavior tests for the public interface.
- Keep each change focused and preserve the existing compatibility command.
- Update the relevant documentation chapter when CLI behavior, data shape, or metric semantics change.
- Run `npm test`, `npm run build`, and `npm run lint` before submitting.

## Reporting issues

Include the command run, Node.js version, relevant sanitized input/context, expected behavior, and actual behavior. Do not attach credentials, tokens, or private repository data.
