import type { ActionResult, SessionActions } from "./session_actions.ts";
export class SystemMenuController {
  opened = false;
  preparing = false;
  result = "";
  private disposed = false;
  private generation = 0;
  private listeners = new Set<() => void>();
  private unsubscribe: () => void;
  constructor(
    readonly actions: SessionActions,
    private hooks: {
      block(value: boolean): void;
      idle(): Promise<void>;
    },
  ) {
    this.unsubscribe = actions.subscribe(() => this.emit());
  }
  get busy(): boolean {
    return this.preparing || this.actions.busy;
  }
  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    listener();
    return () => {
      this.listeners.delete(listener);
    };
  }
  async open(): Promise<void> {
    if (this.disposed || this.opened || this.actions.busy) return;
    this.opened = true;
    this.preparing = true;
    this.result = "";
    const generation = ++this.generation;
    this.hooks.block(true);
    this.emit();
    await this.hooks.idle();
    if (this.disposed || generation !== this.generation) return;
    this.preparing = false;
    this.emit();
  }
  close(): void {
    if (this.disposed || !this.opened || this.busy) return;
    this.opened = false;
    ++this.generation;
    this.hooks.block(false);
    this.emit();
  }
  toggle(): void {
    if (this.opened) this.close();
    else void this.open();
  }
  async execute(kind: "save" | "load"): Promise<void> {
    if (this.disposed || !this.opened || this.busy) return;
    this.result = "";
    const result = await this.actions[kind]();
    if (this.disposed) return;
    this.result = actionMessage(kind, result);
    this.emit();
  }
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    ++this.generation;
    this.unsubscribe();
    this.listeners.clear();
    this.opened = false;
    this.hooks.block(false);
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
export function actionMessage(kind: "save" | "load", result: ActionResult): string {
  switch (result.status) {
    case "ok":
      return kind === "save" ? "保存しました" : "ロードしました";
    case "busy":
      return "処理中です";
    case "notStarted":
      return "ゲーム開始後に保存できます";
    case "notFound":
      return "セーブデータがありません";
    case "failed":
      return kind === "save" ? "保存に失敗しました" : "ロードに失敗しました";
  }
}
