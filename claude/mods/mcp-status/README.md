# mcp-status

Publishes the MCP servers' health as state, for other mods to draw: the `session` pane shows them in its MCP section, a dot
colored by status. It reads the engine's own `servers` state (`$.state.get`, then each change), then follows the session's
own MCP calls (subagents' included). It draws nothing itself.

| Status    | Means                                                                  |
|-----------|------------------------------------------------------------------------|
| `idle`    | connected, not called yet this session                                 |
| `ok`      | its last call answered                                                 |
| `warning` | still connecting, needs sign-in, or a call returned an error           |
| `error`   | the session could not connect, or a call found the server down         |

The engine's state has no error text: the issues come from the calls. Disabled servers are left out.

## Example

```
/mcp-health    list the servers' state and the errors seen this session
```

A consumer lists `mcp-status` under `dependencies` in its `plugin.json`, then reads:

```tsx
const servers = await read($, atom({ plugin: "mcp-status", key: "servers" } as const, []));
```
