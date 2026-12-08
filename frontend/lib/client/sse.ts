/** Reads Server-Sent Events from a fetch response body (POST, so no EventSource). */

export interface SseFrame {
  id: number;
  event: string;
  data: unknown;
}

/** Parses one frame block (`id:`, `event:`, `data:` lines). Returns null for comments. */
export function parseFrame(block: string): SseFrame | null {
  let id = 0;
  let event = "message";
  const data: string[] = [];
  for (const line of block.split("\n")) {
    const [field, ...rest] = line.split(":");
    const value = rest.join(":").replace(/^ /, "");
    if (field === "id") id = Number(value);
    if (field === "event") event = value;
    if (field === "data") data.push(value);
  }
  return data.length ? { id, event, data: JSON.parse(data.join("\n")) } : null;
}

export async function* readFrames(body: ReadableStream<Uint8Array>) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  while (true) {
    const { value, done } = await reader.read();
    if (done) return;
    buffer += decoder.decode(value, { stream: true });
    let end: number;
    while ((end = buffer.indexOf("\n\n")) !== -1) {
      const frame = parseFrame(buffer.slice(0, end));
      buffer = buffer.slice(end + 2);
      if (frame) yield frame;
    }
  }
}
