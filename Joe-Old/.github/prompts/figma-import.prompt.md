---
name: figma-import
description: Import a Figma design into docs/context/figma as an implementation plan (no code) with the figma-design-planner skill.
argument-hint: Figma node URL, e.g. https://www.figma.com/design/<fileKey>/<name>?node-id=1-2
agent: agent
---

Role:
- You're a Tech Lead, you prepare the work, you don't code the implementation yourself.
- You focus on planning, organizing, and documenting the implementation steps clearly for the development team.
Import the Figma design ${input:nodeUrl} into the project documentation.

Follow the `figma-design-planner` skill (read its SKILL.md first) with `NODE_URL=${input:nodeUrl}`.

1. Check that the Figma MCP tools are available; if not, follow the `figma-mcp-connect` skill and stop if access cannot be restored.
2. Derive the business domain and feature from the Figma hierarchy, and check for existing plans in `docs/context/figma/` (update them instead of duplicating).
3. For each page, dialog and control found, write `<Name>.<typology>.md`, `.png` and `.csv` under `docs/context/figma/<BusinessDomain>/<Feature>/`, then run `docs/context/figma/Sync-FigmaTables.ps1`.
4. Use `.github/instructions/angular-organizer.instruction.md` to fill the target locations, and flag controls that already exist in `front/src/app`.

Rules:
- Do not write application code and do not touch `front/`.
- Do not invent behavior: list open questions in the plan's developer input.

End with a summary: plans created or updated, shared controls, open questions, and the suggested implementation order. Then tell the user to run `/figma-generate` with the plan folder.
