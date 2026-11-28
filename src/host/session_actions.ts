export type ActionResult = { status: "ok" | "busy" | "notStarted" | "notFound" | "failed" };
export interface SessionActionHooks {
  ready(): boolean;
  started(): boolean;
  save(): Promise<void>;
  load(): Promise<void>;
  notFound(error: unknown): boolean;
}
/** Shared by Inspector and any game UI. No DOM, save format, or storage paths. */
export class SessionActions {
  busy = false;
  private listeners = new Set<() => void>();
  constructor(private hooks: SessionActionHooks) {}
  get canSave(): boolean {
    return !this.busy && this.hooks.ready() && this.hooks.started();
  }
  get canLoad(): boolean {
    return !this.busy && this.hooks.ready();
  }
  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
  save(): Promise<ActionResult> {
    return this.run("save");
  }
  load(): Promise<ActionResult> {
    return this.run("load");
  }
  private async run(kind: "save" | "load"): Promise<ActionResult> {
    if (this.busy || !this.hooks.ready()) return { status: "busy" };
    if (kind === "save" && !this.hooks.started()) return { status: "notStarted" };
    this.busy = true;
    this.emit();
    try {
      await this.hooks[kind]();
      return { status: "ok" };
    } catch (error) {
      return { status: kind === "load" && this.hooks.notFound(error) ? "notFound" : "failed" };
    } finally {
      this.busy = false;
      this.emit();
    }
  }
  private emit(): void {
    for (const listener of this.listeners) {
      try {
        listener();
      } catch {
        console.warn("[f-core] UI subscriber failed");
      }
    }
  }
}
