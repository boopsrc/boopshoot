import { wsUrl } from './api';

type MessageHandler = (type: string, payload: unknown) => void;

export class WebSocketManager {
  private ws: WebSocket | null = null;
  private handler: MessageHandler | null = null;
  private reconnectTimer: number | null = null;
  private path = '';

  connect(path: string, onMessage: MessageHandler) {
    this.disconnect();
    this.path = path;
    this.handler = onMessage;
    this.open();
  }

  private open() {
    const url = wsUrl(this.path);
    this.ws = new WebSocket(url);

    this.ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data as string);
        if (!this.handler) return;
        if (msg.type === 'pos' || msg.type === 'shoot') {
          this.handler(msg.type, msg);
        } else if (msg.payload !== undefined) {
          this.handler(msg.type, msg.payload);
        } else {
          this.handler(msg.type, msg);
        }
      } catch {
        /* ignore */
      }
    };

    this.ws.onclose = () => {
      if (this.handler && this.path) {
        this.reconnectTimer = window.setTimeout(() => this.open(), 2000);
      }
    };
  }

  send(data: object) {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(data));
    }
  }

  sendPosition(x: number, y: number, z: number, rotY: number) {
    this.send({ type: 'pos', x, y, z, rotY, ts: Date.now() });
  }

  sendShoot(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number) {
    this.send({ type: 'shoot', ox, oy, oz, dx, dy, dz, ts: Date.now() });
  }

  disconnect() {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.handler = null;
    this.path = '';
    if (this.ws) {
      this.ws.onclose = null;
      this.ws.close();
      this.ws = null;
    }
  }
}
