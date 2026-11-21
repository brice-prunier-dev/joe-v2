const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createRequire } = require('node:module');

const root = path.resolve(__dirname, '../../../..');
const frontendRequire = createRequire(path.join(root, 'front/package.json'));
const typescript = frontendRequire('typescript');

function readJson(file) {
  if (!fs.existsSync(file)) return undefined;
  const parsed = typescript.parseConfigFileTextToJson(file, fs.readFileSync(file, 'utf8'));
  if (parsed.error) throw new Error(`Invalid JSONC: ${file}`);
  return parsed.config;
}

function safeAddress(address) {
  if (!address) return undefined;
  try {
    const parsed = new URL(address);
    return `${parsed.origin}${parsed.pathname}`;
  } catch {
    return '[unresolved address]';
  }
}

function summarizeServers(config) {
  return Object.entries(config?.servers || {}).map(([name, server]) => ({
    name,
    type: server.type,
    address: safeAddress(server.url),
    hasHeaders: Boolean(server.headers),
  }));
}

function matchesApproval(name, server, approved) {
  return name === approved.name && server.type === 'http'
    && approved.remotes?.some(remote => remote.type === 'streamable-http' && remote.url === server.url);
}

function readState(file) {
  if (!fs.existsSync(file)) return {};
  let DatabaseSync;
  try {
    ({ DatabaseSync } = require('node:sqlite'));
  } catch {
    return { stateUnavailable: 'This Node.js version lacks node:sqlite.' };
  }
  const database = new DatabaseSync(file, { readOnly: true });
  try {
    const get = key => {
      const row = database.prepare('SELECT value FROM ItemTable WHERE key = ?').get(key);
      return row ? JSON.parse(row.value) : undefined;
    };
    const policy = get('defaultAccount.cachedPolicyData')?.accountPolicyData?.policyData;
    const cache = get('mcpToolCache');
    const cachedText = JSON.stringify(cache || {});
    return {
      enablement: get('mcp.enablement'),
      policy: policy && {
        mcp: policy.mcp,
        access: policy.mcpAccess,
        registry: safeAddress(policy.mcpRegistryUrl),
      },
      cache: {
        figma: cachedText.includes('figma'),
        designContext: cachedText.includes('get_design_context'),
        screenshot: cachedText.includes('get_screenshot'),
      },
    };
  } finally {
    database.close();
  }
}

function selfTest() {
  assert.equal(safeAddress('https://user:password@example.com/mcp?token=secret'), 'https://example.com/mcp');
  assert.equal(safeAddress('${input:url}'), '[unresolved address]');
  const approved = { name: 'figma-approved', remotes: [{ type: 'streamable-http', url: 'https://example.com/mcp' }] };
  const server = { type: 'http', url: 'https://example.com/mcp', headers: { Authorization: 'secret' } };
  assert.equal(matchesApproval('figma-approved', server, approved), true);
  assert.equal(matchesApproval('alias', server, approved), false);
  assert.equal(matchesApproval('figma-approved', { ...server, url: 'https://other.example/mcp' }, approved), false);
  const summary = JSON.stringify(summarizeServers({ servers: { figma: server } }));
  assert.equal(summary.includes('secret'), false);
  console.log('PASS: diagnostic helpers redact credentials and validate registry identity and endpoint.');
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes('--help')) {
    console.log('Usage: node .github/skills/figma-mcp-connect/scripts/diagnose.cjs [--self-test] [--skip-registry] [--user-dir PATH]');
    console.log('Read-only diagnostics; the registry check makes one HTTPS request without supplying credentials.');
    return;
  }
  if (args.includes('--self-test')) return selfTest();
  const userIndex = args.indexOf('--user-dir');
  if (userIndex !== -1 && !args[userIndex + 1]) throw new Error('--user-dir requires a path.');
  const unknown = args.filter((value, index) => !['--skip-registry', '--user-dir'].includes(value) && !(userIndex !== -1 && index === userIndex + 1));
  if (unknown.length) throw new Error(`Unknown option: ${unknown[0]}`);
  const userDirectory = userIndex === -1
    ? path.join(process.env.APPDATA || path.join(os.homedir(), '.config'), 'Code/User')
    : path.resolve(args[userIndex + 1]);
  const configurations = [path.join(userDirectory, 'mcp.json'), path.join(root, '.vscode/mcp.json')];
  const workspaceConfig = readJson(configurations[1]);
  for (const file of configurations) console.log(JSON.stringify({ file, servers: summarizeServers(readJson(file)) }));
  for (const file of [path.join(userDirectory, 'settings.json'), path.join(root, '.vscode/settings.json')]) {
    const config = readJson(file) || {};
    const settings = Object.fromEntries(['chat.mcp.access', 'chat.mcp.autostart'].filter(key => key in config).map(key => [key, config[key]]));
    console.log(JSON.stringify({ file, settings }));
  }
  const state = readState(path.join(userDirectory, 'globalStorage/state.vscdb'));
  console.log(JSON.stringify({ state }));
  if (args.includes('--skip-registry') || !state.policy?.registry) return;
  const registryUrl = new URL(state.policy.registry);
  registryUrl.pathname = `${registryUrl.pathname.replace(/\/$/, '')}/v0.1/servers`;
  registryUrl.searchParams.set('search', 'figma');
  const response = await fetch(registryUrl, { signal: AbortSignal.timeout(15000), redirect: 'error' });
  if (!response.ok) throw new Error(`Registry returned HTTP ${response.status}; use the approved authentication/network process.`);
  const registry = await response.json();
  const approved = (registry.servers || []).map(entry => entry.server || entry).filter(server => /figma/i.test(server.name));
  console.log(JSON.stringify({ approved: approved.map(server => ({ name: server.name, version: server.version, remotes: server.remotes?.map(remote => ({ type: remote.type, address: safeAddress(remote.url) })) })) }));
  const matches = Object.entries(workspaceConfig?.servers || {}).filter(([name, server]) => approved.some(entry => matchesApproval(name, server, entry))).map(([name]) => name);
  console.log(JSON.stringify({ workspaceApprovedMatches: matches, liveToolAccess: 'Verify using MCP create_session and get_design_context; configuration and cache are not proof.' }));
  if (state.policy?.access === 'registry_only' && !matches.length) process.exitCode = 1;
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});