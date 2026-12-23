import { z } from 'zod'
import type { McpToolDefinition } from '../mcp-server'
import type { SheetsControl } from './sheets-tools'
import type { contentTarget } from './session-tools'
import { tellAgentEdited } from '../agent-edited'

/**
 * MCP tools for an external agent that works on an open spreadsheet the way
 * the in-app assistant does (KnowWork): the assistant's own workbook tools
 * (list_xlsx_tools / run_xlsx_tool). The renderer side is
 * mcp-agent-commands.ts in the sheets app. Kept in their own file so
 * sheets-tools.ts only carries one spread line.
 */
export function createXlsxAgentTools(
  target: ReturnType<typeof contentTarget>,
  sheets: SheetsControl,
  documentField: z.ZodOptional<z.ZodString>,
): McpToolDefinition[] {
  return [
    {
      name: 'list_xlsx_tools',
      description:
        "List the spreadsheet assistant's own workbook tools (name, description, JSON input " +
        'schema) that run_xlsx_tool can call — workbook context, range/cell/format readers, ' +
        'search, aggregates, formula audit, guides and propose_operations — plus `guide`, the ' +
        'workflow and op catalog they are written against.',
      inputSchema: { document: documentField },
      handler: async (args) => {
        const wc = await target(args.document)
        return sheets.runCommand(wc, 'list_tools', {})
      },
    },
    {
      name: 'run_xlsx_tool',
      description:
        "Run one of the spreadsheet assistant's own workbook tools (see list_xlsx_tools) on the " +
        'visible workbook, with the same executor as the in-app assistant: propose_operations ' +
        'applies its batch at once as one undo step. Worksheets may be named with `sheet` ' +
        '(`sourceSheet`/`targetSheet`) wherever a tool takes a sheetId.',
      inputSchema: {
        tool: z.string().describe('tool name from list_xlsx_tools'),
        input: z.record(z.string(), z.unknown()).optional().describe("the tool's input object"),
        document: documentField,
      },
      handler: async (args) => {
        const wc = await target(args.document)
        const result = await sheets.runCommand(wc, 'run_tool', {
          name: args.tool,
          input: args.input ?? {},
        })
        // the edit landed: an embedding host takes down its "AI at work" mark now (agent-edited.ts)
        if ((result as { mutated?: unknown } | null)?.mutated === true) tellAgentEdited(wc)
        return result
      },
    },
  ]
}
