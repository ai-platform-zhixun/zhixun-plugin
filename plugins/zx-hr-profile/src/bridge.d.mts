export function query(request: Record<string, unknown>, signal: AbortSignal): Promise<unknown>

export function readGuide(id: string): Promise<string>
export function connectorSession(signal: AbortSignal): () => void
