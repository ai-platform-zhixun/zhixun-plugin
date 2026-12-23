/**
 * Editor commands of an external agent driving the open document (KnowWork;
 * handled by renderer/mcp-agent-commands.ts). Their own union so the MCP
 * bridge routes them out before its exhaustive switch over its own commands.
 */
export const MCP_AGENT_COMMANDS = [
  'list_tools',
  'run_tool',
  'save_checkpoint',
  'restore_checkpoint',
] as const

export type McpAgentCommand = (typeof MCP_AGENT_COMMANDS)[number]

export function isAgentCommand(command: string): command is McpAgentCommand {
  return (MCP_AGENT_COMMANDS as readonly string[]).includes(command)
}
