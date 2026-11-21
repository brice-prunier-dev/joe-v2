---
name: spec
description: Turn a raw user story into a testable functional spec in docs/specs/.
argument-hint: Feature key, e.g. FEAT-101
agent: agent
tools: ['read', 'search', 'edit']
---
Read docs/backlog/${input:key}.md and docs/context/domain-glossary.md.
Create docs/specs/${input:key}-<short-slug>.md with these sections:

1. Context (why, for whom)
2. Scope and out of scope
3. Business rules (numbered)
4. Acceptance criteria in Given / When / Then, each with an ID (AC-1, AC-2…)
5. Non-functional requirements (security, logging, time zones)
6. Open questions for the Product Owner

Do not write code. Do not invent rules that are not in the story; list them as open questions instead.
