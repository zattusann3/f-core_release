export type AdvanceResult = "revealed" | "advance" | "stale";
export interface AdvanceRequest {
  type: "fcore.advanceRequest";
  requestId: string;
  viewId: string;
}
export interface AdvanceReply {
  type: "fcore.advanceResult";
  requestId: string;
  viewId: string;
  result: AdvanceResult;
}

export function isViewId(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{1,96}$/.test(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isAdvanceRequest(value: unknown): value is AdvanceRequest {
  return isRecord(value) && Object.keys(value).length === 3 &&
    value.type === "fcore.advanceRequest" && isViewId(value.requestId) && isViewId(value.viewId);
}

export function isAdvanceReply(value: unknown): value is AdvanceReply {
  return isRecord(value) && Object.keys(value).length === 4 &&
    value.type === "fcore.advanceResult" && isViewId(value.requestId) && isViewId(value.viewId) &&
    (value.result === "revealed" || value.result === "advance" || value.result === "stale");
}

/** Host-only latch: one operation, exact view matching, and explicit invalidation on lifecycle changes. */
export class AdvanceGate {
  private epoch = crypto.randomUUID();
  private serial = 0;
  viewId: string | null = null;
  private preparingView: string | null = null;
  private pending: {
    requestId: string;
    viewId: string;
    resolve: (result: AdvanceResult | null) => void;
    timer: ReturnType<typeof setTimeout>;
  } | null = null;

  reset(): void {
    this.cancel();
    this.viewId = null;
    this.preparingView = null;
    this.epoch = crypto.randomUUID();
    this.serial = 0;
  }

  beginView(): string {
    this.cancel();
    this.viewId = null;
    return this.preparingView = `view-${this.epoch}-${++this.serial}`;
  }

  commitView(viewId: string): void {
    if (viewId === this.preparingView) {
      this.viewId = viewId;
      this.preparingView = null;
    }
  }

  request(
    send: (request: AdvanceRequest) => void,
    timeoutMs = 2000,
  ): Promise<AdvanceResult | null> {
    if (this.pending || this.viewId === null) return Promise.resolve(null);
    const viewId = this.viewId;
    return new Promise((resolve) => {
      const requestId = `advance-${this.epoch}-${++this.serial}`;
      const timer = setTimeout(() => this.cancel(), timeoutMs);
      this.pending = { requestId, viewId, resolve, timer };
      try {
        send({ type: "fcore.advanceRequest", requestId, viewId });
      } catch {
        this.cancel();
      }
    });
  }

  accept(value: unknown): void {
    if (!isAdvanceReply(value)) return;
    const pending = this.pending;
    if (
      !pending || pending.requestId !== value.requestId || pending.viewId !== value.viewId ||
      this.viewId !== value.viewId
    ) return;
    clearTimeout(pending.timer);
    this.pending = null;
    pending.resolve(value.result);
  }

  private cancel(): void {
    if (!this.pending) return;
    clearTimeout(this.pending.timer);
    const resolve = this.pending.resolve;
    this.pending = null;
    resolve(null);
  }
}

/** Renderer remembers the consumed result so retransmission cannot become a second advance. */
export class RendererAdvanceGate {
  viewId: string | null = null;
  private results = new Map<string, AdvanceReply>();

  setView(viewId: string | null): void {
    this.viewId = viewId;
    this.results.clear();
  }

  reply(value: unknown, reveal: () => boolean): AdvanceReply | null {
    if (!isAdvanceRequest(value)) return null;
    if (value.viewId !== this.viewId) {
      return { ...value, type: "fcore.advanceResult", result: "stale" };
    }
    const cached = this.results.get(value.requestId);
    if (cached) return cached;
    // A bounded cache retains all requests for an ordinary line; overflow fails closed.
    if (this.results.size >= 256) return { ...value, type: "fcore.advanceResult", result: "stale" };
    const reply: AdvanceReply = {
      ...value,
      type: "fcore.advanceResult",
      result: reveal() ? "revealed" : "advance",
    };
    this.results.set(value.requestId, reply);
    return reply;
  }
}
