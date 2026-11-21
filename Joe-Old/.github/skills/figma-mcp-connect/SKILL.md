---
name: figma-mcp-connect
description: 'Diagnose and enable approved Figma MCP access in ORex. Use when Figma tools are missing, MCP seems globally disabled, enterprise registry restrictions prevent discovery, or Figma design definitions and screenshots cannot be read. Includes read-only automated configuration, enablement, policy, cache, and registry checks.'
license: Apache-2.0
---

# Figma MCP Connection

## Prerequisites

- Run from the ORex workspace with Node.js and installed frontend dependencies.
- Use VS Code's existing Figma OAuth authorization; never request or print tokens.
- Use MCP for Figma access, not a browser, unless the user explicitly requests it.

## Procedure

1. Run `node .github/skills/figma-mcp-connect/scripts/diagnose.cjs`. This reads JSONC configuration, relevant VS Code state, and the configured enterprise registry. It never modifies VS Code databases, credentials, policy, or configuration. Use `--help` for options and `--self-test` to check the diagnostic helpers.
2. Distinguish user disablement from enterprise policy. Enablement is stored outside `mcp.json`; an empty `mcp.enablement` array is not evidence of a global disable. `registry_only` is an organization restriction, not a user toggle. Verify the requested service in that registry before changing configuration. If it is absent or denied, ask the administrator for approval; do not bypass policy with a renamed server, localhost bridge, alternate account, or patched state.
3. Match the workspace configuration to the approved registry entry. ORex's approved Figma identifier is `com.figma.mcp/mcp`, with HTTP URL `https://mcp.figma.com/mcp`. Preserve unrelated servers, inputs, and authentication settings. Do not assume an alias is the cause: verify configuration matching and actual tool availability after any change.
4. Use **MCP: List Servers** to enable and start/restart the approved server, and **Configure Tools** in chat to enable its tools. Complete OAuth only through VS Code if prompted. If no authorized UI-control tool is available, ask the user to perform these actions. Do not edit the running editor's SQLite state or fabricate a successful start. Start a new chat or reload only if the tool set remains stale, after accounting for active work.
5. Rediscover the deferred MCP tools with `tool_search` after configuration or activation changes. Read `../figma-design-to-code/SKILL.md`, then call `create_session` with the real file key. Use its exact UUID on file tools. Call `get_design_context` for a real document node with `skillNames: "figma-design-to-code"` and `excludeScreenshot: false`; if no screenshot returns, call `get_screenshot`. Tool declarations, cached tools, and a successful session alone do not prove design access. Require both a high-fidelity definition and a rendered screenshot before proceeding.

## Verified ORex Recovery

On 2026-10-14, user and workspace Figma URLs were correct, and the stored enablement list was empty. Copilot enterprise policy used `registry_only` and the ENGIE registry returned the approved Figma server. The installed manifest and tool cache already contained Figma tools. The workspace identifier was aligned with the registry entry; after user-side activation, deferred discovery, `create_session`, and `get_design_context` all succeeded, including a screenshot. This observation does not establish that renaming alone enabled the server.

## Troubleshooting

| Observation | Action |
| --- | --- |
| Search returns unrelated tools | Treat Figma tools as unavailable; retry only after a concrete configuration/activation change or an explicit user retry. |
| Cached design tools exist but discovery fails | Check server activation, chat tool selection, and effective enterprise policy. Do not treat cache as a live connection. |
| Registry rejects or cannot validate the server | Preserve policy. Report the status and use the enterprise approval/network/authentication process. |
| OAuth is requested | Have the user authorize in VS Code. Never collect secrets through chat or diagnostic output. |
| Design context is sparse | Correlate child IDs with the screenshot and retrieve visible children in a parallel batch before implementation. |

## References

- [Read-only diagnostic](./scripts/diagnose.cjs)
- [VS Code MCP management](https://code.visualstudio.com/docs/copilot/customization/mcp-servers)
- [Enterprise MCP controls](https://docs.github.com/en/copilot/how-tos/administer-copilot/manage-mcp-usage/configure-enterprise-allowlist)