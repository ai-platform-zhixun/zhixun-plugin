import { authorName } from '../author-name'

let override: string | null = null

/**
 * AI edits are attributed to the Settings user name, as Word does for add-in
 * edits, unless an external agent names its own author for the command it is
 * running (withAiRevisionAuthor).
 */
export function aiRevisionAuthor(): string {
  return override ?? authorName()
}

/** the author the running external command named, if any */
export function aiRevisionAuthorOverride(): string | null {
  return override
}

/**
 * Run `fn` with AI revisions and comments attributed to `name`: a host that
 * drives the editor over MCP shows its agent as an author of its own
 * ("Zhang San (AI)") next to the person ("Zhang San"). The bridge runs one
 * command at a time, so the scope cannot leak into another command.
 */
export async function withAiRevisionAuthor<T>(name: string, fn: () => Promise<T>): Promise<T> {
  const previous = override
  override = name
  try {
    return await fn()
  } finally {
    override = previous
  }
}
