# Project: Static corporate website

## Workspace organization

- `docs/` contains project documentation, including architecture, specifications, and plans.

## Global instructions

- Before making project-specific decisions our reference documentation.
- Any task affecting more than 2 files requires a plan saved in `docs/plans/` using the prompt /plan and validated by the team..
- Public functions must have corresponding tests.
- Treat `docs/specs/` as the source for agreed feature behavior; keep plans, decisions, and backlog items in their matching `docs/` directories.

## Don'ts

- Never write down a secret. Never hardcode passwords or client data.
- Never add a dependency without explicitly signaling it.
- Never modify already applied migrations.

## Agent Workflow

- Use `/spec`, `/plan`, `/implement`, and `/review` for their respective stages; follow the matching custom agent guidance in `.github/agents/`.
- Use the PR skill at `.github/skills/pr/SKILL.md` when preparing or reviewing pull requests.

## Reference documentation

- Architecture : [docs/context/architecture.md](../docs/context/architecture.md)
- Domain glossary : [docs/context/glossaire.md](../docs/context/glossaire.md)
