import axiosInstance from "./axiosinstance";

type Listener = (...args: any[]) => void;

/**
 * Socket.IO-compatible HTTP/MongoDB signaling fallback adapter.
 * Automatically activates when persistent WebSockets are unavailable (e.g. Vercel Serverless).
 */
export class RestCallSocket {
  public id: string;
  public connected = false;
  public io = { on: () => {} };

  private roomId: string;
  private peerId = "";
  private listeners = new Map<string, Set<Listener>>();
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private lastPollTime = Date.now() - 2000;
  private destroyed = false;

  constructor(roomId: string, peerId: string) {
    this.roomId = roomId;
    this.peerId = peerId;
    this.id = peerId;

    // Defer initial "connect" emission to next tick so .on("connect") registers first
    setTimeout(() => {
      if (this.destroyed) return;
      this.connected = true;
      this.dispatch("connect", undefined);
    }, 0);
  }

  public on(event: string, fn: Listener) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event)!.add(fn);
    return this;
  }

  public off(event: string, fn?: Listener) {
    if (!fn) {
      this.listeners.delete(event);
    } else {
      this.listeners.get(event)?.delete(fn);
    }
    return this;
  }

  private dispatch(event: string, payload: any) {
    const fns = this.listeners.get(event);
    if (!fns) return;
    for (const fn of fns) {
      try {
        fn(payload);
      } catch (e) {
        console.error(`RestCallSocket handler error [${event}]:`, e);
      }
    }
  }

  private startPolling() {
    if (this.pollTimer || this.destroyed) return;
    this.pollTimer = setInterval(async () => {
      if (this.destroyed || !this.peerId) return;
      try {
        const res = await axiosInstance.get(`/call/signal/${this.roomId}`, {
          params: { peerId: this.peerId, since: this.lastPollTime },
        });
        const data = res.data;
        if (data?.serverTime && data.serverTime > this.lastPollTime) {
          this.lastPollTime = data.serverTime;
        }
        if (Array.isArray(data?.events)) {
          for (const item of data.events) {
            if (item?.event) {
              this.dispatch(item.event, item.payload);
            }
          }
        }
      } catch {
        // Ignore transient poll errors; next tick retries cleanly
      }
    }, 750);
  }

  public emit(event: string, payload?: any, ack?: (res: any) => void) {
    if (this.destroyed) return this;
    const cb = typeof payload === "function" ? payload : ack;
    const data = typeof payload === "function" ? {} : payload || {};

    if (event === "join-room") {
      if (data.peerId) {
        this.peerId = data.peerId;
        this.id = data.peerId;
      }
      axiosInstance
        .post(`/call/signal/join/${this.roomId}`, data)
        .then((res) => {
          if (res.data?.serverTime) {
            this.lastPollTime = res.data.serverTime;
          }
          if (res.data?.ok) {
            this.startPolling();
          }
          if (typeof cb === "function") cb(res.data);
        })
        .catch((err) => {
          if (typeof cb === "function") {
            cb({
              ok: false,
              message: err?.response?.data?.message || "Failed to join room via REST relay.",
            });
          }
        });
      return this;
    }

    axiosInstance
      .post(`/call/signal/${this.roomId}`, {
        peerId: this.peerId,
        event,
        data,
      })
      .then((res) => {
        if (typeof cb === "function") cb(res.data);
      })
      .catch((err) => {
        if (typeof cb === "function") {
          cb({
            ok: false,
            message: err?.response?.data?.message || `Failed to relay ${event}.`,
          });
        }
      });

    return this;
  }

  public disconnect() {
    this.destroyed = true;
    this.connected = false;
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    this.listeners.clear();
  }
}
