/**
 * Server-Sent Events broker.
 * Clients subscribe to /api/v1/events/stream.
 * Incentive ledger entries are broadcast in real-time.
 */
import { Response } from 'express';

interface SseClient {
  id: string;
  res: Response;
  userId?: string;
}

class SseBroker {
  private clients: Map<string, SseClient> = new Map();

  addClient(id: string, res: Response, userId?: string): void {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    res.write('retry: 3000\n\n');

    const client: SseClient = { id, res, userId };
    this.clients.set(id, client);

    // Heartbeat every 25s
    const heartbeat = setInterval(() => {
      if (!res.writableEnded) {
        res.write(': heartbeat\n\n');
      }
    }, 25_000);

    res.on('close', () => {
      clearInterval(heartbeat);
      this.clients.delete(id);
    });
  }

  broadcast(event: string, data: unknown): void {
    const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const client of this.clients.values()) {
      if (!client.res.writableEnded) {
        client.res.write(payload);
      }
    }
  }

  sendToUser(userId: string, event: string, data: unknown): void {
    const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const client of this.clients.values()) {
      if (client.userId === userId && !client.res.writableEnded) {
        client.res.write(payload);
      }
    }
  }

  get clientCount(): number {
    return this.clients.size;
  }
}

export const sseBroker = new SseBroker();
