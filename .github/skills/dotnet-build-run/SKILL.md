---
name: dotnet-build-run
description: Build, test, and run the ORex API (api/ solution) with the correct .NET SDK, and reproduce Azure DevOps CI-only build failures locally (TreatWarningsAsErrors / analyzer errors that don't show up in a plain local `dotnet build`). 
  Also covers the local-only Arengi real-services tests (real import + `Cosmos_CanConnectAndReadContainer`) whose Okta/Cosmos secrets come from Azure Key Vault `kv-orex-noprod` (needs `az login` + `secrets get`; env `OREX_IMPORT_DATA_DIR`, `OREX_OKTA_CLIENT_SECRET`, `OREX_COSMOS_KEY`). 
  Use when a build/test/run fails with NETSDK1045 "does not support targeting .NET 10.0", when testing api/**/*.csproj, when the default `dotnet` on PATH is wrong, when a Key Vault 403 "secrets get" skips a test, or when the pipeline fails on CA analyzer errors that build clean locally. 
  If Machine-wide SDK doesn't satisfy projects target net10.0, try to check the SDK lives at C:\Users\<user>\.dotnet.
---

# ORex .NET Build & Run

The ORex API projects under `api/` target **`net10.0`** (see `api/Directory.Build.props`). The
machine-wide SDK in `C:\Program Files\dotnet` is **9.0.313**, which cannot build them and fails with:

```
error NETSDK1045: The current .NET SDK does not support targeting .NET 10.0.
```

The required **.NET 10 SDK (10.0.203)** is installed in the **user-local** location and is NOT on the
default PATH:

| Item | Value |
|------|-------|
| .NET 10 SDK version | `10.0.203` |
| Install root (`DOTNET_ROOT`) | `C:\Users\<user>\.dotnet` |
| Executable | `C:\Users\<user>\.dotnet\dotnet.exe` |
| Machine-wide SDK (wrong for api/) | `9.0.313` at `C:\Program Files\dotnet` |

> `<user>` is the current Windows user (e.g. resolve with `$HOME` in bash / `%USERPROFILE%` in cmd).
> On the machine this skill was recorded, the path was `C:\Users\JG6484\.dotnet`.

## When to Use This Skill

- A `dotnet build`, `dotnet test`, or `dotnet run` against any `api/**/*.csproj` fails with `NETSDK1045`.
- `dotnet --list-sdks` shows only `9.0.313` even though projects target `net10.0`.
- You need to run the Arengi import E2E tests (e.g. `ImportIncidents_WithRealOrgAndCmdb_...`) or the
  Cosmos connectivity smoke test (`Cosmos_CanConnectAndReadContainer`).

## Prerequisites

- The user-local .NET 10 SDK exists at `C:\Users\<user>\.dotnet\dotnet.exe`.
- Verify with: `"$HOME/.dotnet/dotnet.exe" --list-sdks` (should list `10.0.203`).

## Step-by-Step: Use the correct SDK (bash.exe)

1. Prepend the user-local .NET 10 SDK to PATH and set `DOTNET_ROOT` for the session:

   ```bash
   export PATH="$HOME/.dotnet:$PATH"
   export DOTNET_ROOT="$HOME/.dotnet"
   dotnet --version   # should print 10.0.x
   ```

2. Build / test / run from the `api` folder as usual, e.g.:

   ```bash
   cd /c/dev/ORex/api
   dotnet build src/Infra/ORex.Infra.Arengi/ORex.Infra.Arengi.csproj
   dotnet test  tests/ORex.Infra.Arengi.Tests/ORex.Infra.Arengi.Tests.csproj \
     --filter "FullyQualifiedName~ImportIncidents_WithRealOrgAndCmdb_ReportsMappedAndMissingFieldCounts" -v minimal
   ```

3. One-off invocation without changing PATH (call the SDK by absolute path):

   ```bash
   DOTNET_ROOT="$HOME/.dotnet" "$HOME/.dotnet/dotnet.exe" build /c/dev/ORex/api/ORex.sln
   ```

## Real-Services Tests (Key Vault secrets, local-only)

The Arengi real-import (`ImportIncidents_WithRealOrgAndCmdb_...`) and the Cosmos smoke test
(`Cosmos_CanConnectAndReadContainer`) run against live corporate/Azure resources. They **run by default
locally** and **auto-skip on CI** (guarded by `TF_BUILD` / `CI` / `GITHUB_ACTIONS` in `TestGates`).

- **Secrets come from Azure Key Vault `kv-orex-noprod`** at run time (via `DefaultAzureCredential`):
  `OktaConfig--ClientSecret` and `CosmosDbConfig--Key`. `appsettings.Development.json` is secret-free.
  Requires `az login` and **`secrets get`** permission on the vault (403 → the test skips cleanly).
  Override with `OREX_OKTA_CLIENT_SECRET` / `OREX_COSMOS_KEY`.
- **Fixtures dir**: Arengi import workbooks/master-data are version-controlled under
  `api/tests/ORex.Infra.Arengi.Tests/Fixtures`. `IncidentImportE2ETests` and the related import tests
  use that repository folder by default; set `OREX_IMPORT_DATA_DIR` (or the specific workbook variable)
  only to use another fixture copy.
- Paths are resolved without hardcoded absolutes (`TestPaths` locates the repo `appsettings` relative
  to the test source; `KeyVaultSecrets` reads the vault; `TestGates` gates CI).

```bash
export PATH="$HOME/.dotnet:$PATH"; export DOTNET_ROOT="$HOME/.dotnet"
cd /c/dev/ORex/api
dotnet test tests/ORex.Infra.Arengi.Tests/ORex.Infra.Arengi.Tests.csproj \
  --filter "FullyQualifiedName~Cosmos_CanConnectAndReadContainer|FullyQualifiedName~ImportIncidents_WithRealOrgAndCmdb_ReportsMappedAndMissingFieldCounts"
```

> Full data-import operations (purge/seed/migrate) are documented in
> `api/tests/ORex.Infra.Arengi.Tests/ArengiDataImport.md`.

## Troubleshooting

| Symptom | Cause | Fix |
|---------|-------|-----|
| `NETSDK1045 ... does not support targeting .NET 10.0` | Default `dotnet` resolves to `C:\Program Files\dotnet` (9.0.313) | Prepend `$HOME/.dotnet` to PATH and set `DOTNET_ROOT` (see steps above) |
| `dotnet --version` still 9.x after export | PATH not applied in the current shell | Re-run the `export PATH=...` line in the same terminal session |
| Runtime `You must install .NET` at test run | `DOTNET_ROOT` not set to the .NET 10 root | `export DOTNET_ROOT="$HOME/.dotnet"` before running |
| `Key Vault request failed ... (status 403) ... does not have secrets get permission` | Identity lacks `get` on `kv-orex-noprod` | Grant `Key Vault Secrets User` (RBAC) / a `get` access policy, or set `OREX_OKTA_CLIENT_SECRET` / `OREX_COSMOS_KEY` |
| Real-services/Cosmos test skips with "workbook/appsettings not found" | A custom fixture override points to a missing directory | Unset `OREX_IMPORT_DATA_DIR` to use the repository Fixtures, or set it to an existing fixture directory |

## References

- Target framework: `api/Directory.Build.props` (`<TargetFramework>net10.0</TargetFramework>`).
- Verify SDKs: `dotnet --list-sdks` (machine-wide) vs `"$HOME/.dotnet/dotnet.exe" --list-sdks` (user-local).

## Reproducing CI-Only Failures Locally (Analyzer Errors as Warnings Locally)

A plain local `dotnet build` can report **0 errors** while the Azure DevOps pipeline **fails** on
`CA####` / analyzer diagnostics. This is not a flaky pipeline — it's `api/Directory.Build.props`
deliberately being stricter in CI:

```xml
<PropertyGroup Condition="'$(TF_BUILD)' != ''">
    <TreatWarningsAsErrors>true</TreatWarningsAsErrors>
    <RestoreLockedMode>true</RestoreLockedMode>
</PropertyGroup>
```

`TF_BUILD` is an environment variable Azure Pipelines auto-injects into every agent (`TF_BUILD=True`);
it has **no special meaning to MSBuild/dotnet/NuGet themselves** — it's purely this repo's own
convention for "am I running in the Azure Pipelines agent?". Combined with `<AnalysisMode>All</AnalysisMode>`
(also in `Directory.Build.props`), the full .NET analyzer rule set is active everywhere, but only
promoted from warnings to build-breaking errors when `TF_BUILD` is present.

> The condition is a **non-empty string check**, not a boolean parse: `TF_BUILD=false` (literal
> string) still enables strict mode. Only an unset/empty variable disables it.

### Option A — spoof the pipeline variable (matches the condition exactly)

```bash
export PATH="$HOME/.dotnet:$PATH"
export DOTNET_ROOT="$HOME/.dotnet"
export TF_BUILD=true
cd /c/dev/ORex/api
dotnet build ORex.sln -p:NuGetAudit=false   # NuGetAudit=false only needed if offline from the private feed
```

### Option B — target the two properties directly (more precise, no env-var side effects)

```bash
cd /c/dev/ORex/api
dotnet build ORex.sln -p:TreatWarningsAsErrors=true -p:RestoreLockedMode=true -p:NuGetAudit=false
```

Either way, run this **before pushing** to catch CA/analyzer errors that a plain `dotnet build`
would miss. `NuGetAudit=false` suppresses `NU1900` vulnerability-feed lookup failures that occur
locally when you can't reach the private Azure Artifacts feed (the real CI agent authenticates via
the `NuGetAuthenticate@0` pipeline task and won't hit this).
