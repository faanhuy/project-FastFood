export interface SseEvent {
  event: string;
  data: string;
}

/**
 * Tách buffer thành các event SSE hoàn chỉnh. Một chunk mạng có thể cắt ngang
 * một event, nên phần chưa đủ được trả về trong `rest` để ghép với chunk sau.
 */
export function parseSseBuffer(buffer: string): { events: SseEvent[]; rest: string } {
  const blocks = buffer.split('\n\n');
  const rest = blocks.pop() ?? '';
  const events: SseEvent[] = [];

  for (const block of blocks) {
    let event = 'message';
    let raw = '';

    for (const line of block.split('\n')) {
      if (line.startsWith('event: ')) event = line.slice('event: '.length);
      else if (line.startsWith('data: ')) raw += line.slice('data: '.length);
    }

    // Backend JSON-serialize data để token chứa xuống dòng không làm vỡ khung SSE
    if (raw) events.push({ event, data: JSON.parse(raw) as string });
  }

  return { events, rest };
}
