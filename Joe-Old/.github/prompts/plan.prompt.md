---
name: plan
description: Generate the implementation plan for a feature key with the Planner agent.
argument-hint: Feature key, e.g. FEAT-101
agent: Planner
model: GPT-6 Sol (copilot)
---
Create the implementation plan for ${input:key} following your instructions.
The spec is docs/specs/${input:key}-*.md. Write the plan to docs/plans/ with Status: Draft.
