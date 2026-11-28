import type { RenderCommand } from "../types.ts";
import { resolveNineSlice, validateBackgroundNode } from "../say_background.ts";

type ResolveImage = (
  id: string,
) => Promise<string | { url: string; width: number; height: number }>;
export interface BackgroundBatch {
  commands: RenderCommand[];
  commit(): void;
  discard(): void;
}

/** Per-node owners and temporary leases. Only a published batch may replace active ownership. */
export class BoxBackgroundAssets {
  private active = new Map<string, string>();
  private pending = new Map<string, number>();
  constructor(
    private readonly resolve: ResolveImage,
    private readonly changed: () => void,
    private readonly report: (id: string) => void,
  ) {}

  protectedIds(): string[] {
    return [...new Set([...this.active.values(), ...this.pending.keys()])];
  }
  release(ids: readonly string[]): void {
    const released = new Set(ids);
    for (const [nodeId, id] of this.active) if (released.has(id)) this.active.delete(nodeId);
    this.changed();
  }

  reset(): void {
    this.active.clear();
    this.changed();
  }

  async prepare(input: readonly RenderCommand[]): Promise<BackgroundBatch> {
    const commands: RenderCommand[] = [];
    const leases: string[] = [];
    const acquire = (id: string) => {
      leases.push(id);
      this.pending.set(id, (this.pending.get(id) ?? 0) + 1);
      this.changed();
    };
    let finished = false;
    const release = () => {
      for (const id of leases) {
        const count = (this.pending.get(id) ?? 1) - 1;
        if (count) this.pending.set(id, count);
        else this.pending.delete(id);
      }
      this.changed();
    };
    try {
      for (const command of input) {
        if (
          (command.type === "AppendNode" || command.type === "UpsertNode") &&
          command.boxBackground !== undefined
        ) {
          const background = validateBackgroundNode(command);
          acquire(background.src);
          try {
            const result = await this.resolve(background.src);
            const url = typeof result === "string" ? result : result.url;
            if (background.kind === "nineSlice") {
              if (typeof result === "string") throw new Error("image dimensions required");
              resolveNineSlice(background, result.width, result.height);
            }
            const prepared = { ...command, boxBackground: { ...background, src: url } };
            validateBackgroundNode(prepared, true);
            commands.push(prepared);
          } catch {
            // Preserve the original descriptor in Session/save, but keep this frame readable.
            const copy = { ...command };
            delete copy.boxBackground;
            commands.push(copy);
            this.report(background.src);
          }
        } else commands.push(command);
      }
    } catch (error) {
      release();
      throw error;
    }
    return {
      commands,
      discard: () => {
        if (!finished) {
          finished = true;
          release();
        }
      },
      commit: () => {
        if (finished) return;
        finished = true;
        for (let i = 0; i < input.length; i++) {
          const command = input[i];
          if (
            command.type === "ClearSubtree" &&
            (command.targetId === "fc-layer-message" || command.targetId === "fc-stage")
          ) this.active.clear();
          if (command.type === "RemoveNode") {
            if (command.nodeId === "fc-stage" || command.nodeId === "fc-layer-message") {
              this.active.clear();
            } else this.active.delete(command.nodeId);
          }
          if (command.type === "AppendNode" || command.type === "UpsertNode") {
            // Mirror the existing single-say replacement semantics, not a new global box model.
            if (
              command.type === "AppendNode" && command.parentId === "fc-layer-message" &&
              command.tag === "span"
            ) this.active.clear();
            this.active.delete(command.nodeId);
            const prepared = commands[i];
            if (
              command.boxBackground &&
              (prepared.type === "AppendNode" || prepared.type === "UpsertNode") &&
              prepared.boxBackground
            ) {
              this.active.set(command.nodeId, command.boxBackground.src);
            }
          }
        }
        release();
      },
    };
  }
}
