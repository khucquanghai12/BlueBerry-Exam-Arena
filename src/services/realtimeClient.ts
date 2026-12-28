export type ServerMessage = Record<string, unknown> & { type: string };

type MessageHandler = (msg: ServerMessage) => void;
type StatusHandler = (status: 'connecting' | 'open' | 'closed') => void;

class RealtimeClient {
  private ws: WebSocket | null = null;
  private handlers = new Set<MessageHandler>();
  private statusHandlers = new Set<StatusHandler>();
  private queue: string[] = [];
  private reconnectTimer: number | null = null;
  private intentionalClose = false;

  public status: 'connecting' | 'open' | 'closed' = 'closed';

  public connect() {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    this.intentionalClose = false;
    this.setStatus('connecting');

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${protocol}//${window.location.host}/ws`;

    try {
      const ws = new WebSocket(url);
      this.ws = ws;

      ws.onopen = () => {
        this.setStatus('open');
        while (this.queue.length > 0 && ws.readyState === WebSocket.OPEN) {
          const item = this.queue.shift();
          if (item) ws.send(item);
        }
      };

      ws.onmessage = (ev) => {
        try {
          const parsed = JSON.parse(String(ev.data)) as ServerMessage;
          this.handlers.forEach((h) => h(parsed));
        } catch {
          // ignore malformed packets
        }
      };

      ws.onclose = () => {
        this.setStatus('closed');
        this.ws = null;
        if (!this.intentionalClose) {
          if (this.reconnectTimer) window.clearTimeout(this.reconnectTimer);
          this.reconnectTimer = window.setTimeout(() => this.connect(), 2000);
        }
      };

      ws.onerror = () => {
        // close event will handle reconnect
      };
    } catch {
      this.setStatus('closed');
    }
  }

  public disconnect() {
    this.intentionalClose = true;
    if (this.reconnectTimer) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.setStatus('closed');
  }

  public send(payload: Record<string, unknown>) {
    const serialized = JSON.stringify(payload);
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(serialized);
    } else {
      this.queue.push(serialized);
      this.connect();
    }
  }

  public subscribe(handler: MessageHandler): () => void {
    this.handlers.add(handler);
    return () => this.handlers.delete(handler);
  }

  public onStatus(handler: StatusHandler): () => void {
    this.statusHandlers.add(handler);
    handler(this.status);
    return () => this.statusHandlers.delete(handler);
  }

  private setStatus(status: 'connecting' | 'open' | 'closed') {
    this.status = status;
    this.statusHandlers.forEach((h) => h(status));
  }
}

export const realtimeClient = new RealtimeClient();
