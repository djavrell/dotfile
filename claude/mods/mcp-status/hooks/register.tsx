// The MCP servers' health: the engine's own `servers` state (read at session start and on /mcp-health, then
// heard on each change), moved by the session's own mcp__* calls; published as the `servers` and `notes` states.
// Drawing belongs to the consumers (the session pane's MCP section). The atoms stay in this file with their
// read/update calls (the validator wants them together); the status rules live in lib/servers.ts.
import { atom, read, update } from 'claude-code';
import type { EngineInterface, Register } from 'claude-code';

import {
  callOutcome,
  failedCall,
  formatHealth,
  listedServers,
  mergeHealth,
  recordCall,
  serverKeyOfTool,
} from './lib/servers';
import type { CallOutcome, EngineServer } from './lib/servers';

const servers = atom({ plugin: 'mcp-status', key: 'servers' } as const, []);
const notes = atom({ plugin: 'mcp-status', key: 'notes' } as const, []);

// the engine serves no list where its servers are kept on another machine or past the size of a value
const NO_LIST_NOTE = 'the engine gives no MCP server list in this session';

async function applyEngineServers(
  $: EngineInterface,
  engineServers: readonly EngineServer[] | undefined,
) {
  if (!engineServers) {
    await update($, notes, () => [NO_LIST_NOTE]);
    return;
  }
  const listed = listedServers(engineServers);
  await update($, servers, (previous) => mergeHealth(previous, listed));
  await update($, notes, () => []);
}

async function checkHealth($: EngineInterface) {
  const { value } = await $.state.get({ plugin: 'engine', key: 'servers' });
  await applyEngineServers($, value);
}

async function recordOutcome(
  $: EngineInterface,
  key: string,
  outcome: CallOutcome,
) {
  if (!outcome) return;
  await update($, servers, (previous) => recordCall(previous, key, outcome));
}

export const register: Register = (on) => {
  on('session.start', async ($, event, next) => {
    await $.command.register({
      name: 'mcp-health',
      description:
        'List the MCP servers\' state with the errors seen this session',
    });
    void checkHealth($).catch(() => {});

    return next(event);
  });

  // the engine tells each change of its servers (connected, failed, signed in)
  on(
    'state.set',
    { plugin: 'engine', key: 'servers' },
    async ($, event, next) => {
      void applyEngineServers($, event.value).catch(() => {});

      return next(event);
    },
  );

  on('command.run', { command: 'mcp-health' }, async ($) => {
    await checkHealth($);

    return { text: formatHealth(await read($, servers), await read($, notes)) };
  });

  // subagents' calls count too: the server is the same
  on('tool.call', async ($, event, next) => {
    const key = serverKeyOfTool(event.tool);
    if (!key) return next(event);
    try {
      const result = await next(event);
      void recordOutcome($, key, callOutcome(event.tool, result)).catch(
        () => {},
      );

      return result;
    } catch (error) {
      void recordOutcome($, key, failedCall(event.tool, String(error))).catch(
        () => {},
      );
      throw error;
    }
  });
};
