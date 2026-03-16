# Repository Guidelines

## Project Structure & Module Organization
This repository is currently being bootstrapped. Keep the initial layout predictable:

- `src/orchestrator/`: main agent coordination, routing, and task graph logic
- `src/agents/`: specialist agents such as `frontend`, `backend`, `research`, `review`, `computer-use`, and `explore`
- `src/integrations/`: external adapters such as WhatsApp, model providers, and tool bridges
- `src/tools/`: LSP, AST, browser, and filesystem tool wrappers
- `src/shared/`: common types, config parsing, logging, and utilities
- `tests/`: integration and end-to-end coverage
- `docs/`: architecture notes, protocol docs, and operator runbooks

Use small modules and keep agent prompts, schemas, and transport code separate.

## Build, Test, and Development Commands
Standardize on Bun from day one. Add or preserve these scripts in `package.json`:

- `bun install`: install dependencies
- `bun run dev`: run the local development entrypoint
- `bun run build`: produce a distributable build
- `bun run typecheck`: run TypeScript without emitting files
- `bun run test`: run the automated test suite

Do not introduce parallel command names for the same task.

## Coding Style & Naming Conventions
Use TypeScript with ESM, 2-space indentation, and explicit types on exported APIs. Prefer named exports over default exports. Use `kebab-case` for directories, `camelCase` for functions and variables, `PascalCase` for types/classes, and `SCREAMING_SNAKE_CASE` for constants. Name agent modules by role, for example `src/agents/computer-use/`.

## Testing Guidelines
Write tests beside logic as `*.test.ts` for unit coverage and use `tests/` for cross-agent workflows. Cover orchestration rules, inter-agent messaging, model selection, and failure recovery. Any change touching WhatsApp or computer-use flows should include an integration test or a documented manual verification path.

## Commit & Pull Request Guidelines
This repo has no commit history yet; start with Conventional Commits such as `feat: add task router` or `fix: harden whatsapp retry logic`. Keep PRs focused. Include:

- a short problem statement and solution summary
- linked issue or design note when available
- screenshots or logs for UI, browser, or messaging changes
- test evidence (`bun run test`, `bun run typecheck`, manual flow notes)

## Security & Configuration Tips
Never commit API keys, session tokens, or WhatsApp credentials. Keep secrets in local env files, provide sanitized `.env.example`, and document required variables in `docs/`.
