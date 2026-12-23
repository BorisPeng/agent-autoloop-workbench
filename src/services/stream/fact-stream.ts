export interface StreamHandlers {
  onFact: (id: number) => void;
  onStatus: (status: 'connecting' | 'live' | 'offline') => void;
}

export class FactStream {
  private controller: AbortController | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private stopped = false;
  private after: number;

  constructor(after: number, private token: string, private handlers: StreamHandlers) {
    this.after = after;
  }

  start() {
    this.stopped = false;
    void this.loop();
    return () => this.stop();
  }

  stop() {
    this.stopped = true;
    this.controller?.abort();
    if (this.timer) clearTimeout(this.timer);
  }

  private async loop() {
    let failures = 0;
    while (!this.stopped) {
      this.controller = new AbortController();
      this.handlers.onStatus('connecting');
      try {
        const response = await fetch(`/api/stream?after=${this.after}`, {
          headers: { 'x-workbench-token': this.token },
          signal: this.controller.signal,
        });
        if (!response.ok || !response.body) throw new Error(`事件流返回 ${response.status}`);
        failures = 0;
        this.handlers.onStatus('live');
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        while (!this.stopped) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          let end: number;
          while ((end = buffer.indexOf('\n\n')) !== -1) {
            const frame = buffer.slice(0, end);
            buffer = buffer.slice(end + 2);
            const match = frame.match(/^id: (\d+)$/m);
            if (match) {
              this.after = Math.max(this.after, Number(match[1]));
              this.handlers.onFact(this.after);
            }
          }
        }
      } catch {
        if (this.stopped) return;
      }
      if (this.stopped) return;
      failures += 1;
      this.handlers.onStatus('offline');
      await new Promise<void>((resolve) => {
        this.timer = setTimeout(resolve, Math.min(1000 * 2 ** failures, 15000));
      });
    }
  }
}
