---
name: figma-generate
description: Generate the Angular code from a Figma plan in docs/context/figma with the figma-design-coder skill, then review it with figma-design-reviewer.
argument-hint: Plan folder or file, e.g. docs/context/figma/BIA/BiaDetail
agent: agent
---
Generate the code for the Figma plan ${input:planPath}.

1. Follow the `figma-design-coder` skill (read its SKILL.md first) with `INPUT_DIR=${input:planPath}`.
   - If no plan exists there, stop and tell the user to run `/figma-import` first.
   - Stop and ask when an open question in the plan blocks the implementation.
   - Implement one artifact at a time (leaf controls, then dialogs, then pages and routes), with its spec, and check the build and specs of the touched files before moving on.
2. When all artifacts are done, follow the `figma-design-reviewer` skill (read its SKILL.md first) with the same `INPUT_DIR` and the `OUTPUT_DIR` of the generated code.
3. If the verdict is FAIL, fix the Blocker and Major findings that come from your own changes, then review again. Stop after two review rounds and report what remains.

Rules:
- Do not modify the plan files under `docs/context/figma/`.
- Stay within the plan scope; note out-of-scope problems instead of fixing them.

End with: files created or changed per plan row, the final review report (verdict, findings, build and test status), and the open questions.
