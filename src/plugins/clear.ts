import type { PluginArgs, PluginContext } from "../types.ts";

/**
 * Command / コマンド: clear
 * Scenario / シナリオ: @clear mid
 * JSON: { "layer": "mid" }
 * Args / 引数: layer is required; accepts bg, mid, fg / layerは必須。bg・mid・fgを許可。
 * Renderer contract / 描画契約:
 * - Clear all contents of bg, mid, or fg, including character parts and decorations.
 * - bg・mid・fgの指定レイヤー内を、キャラクターパーツ・装飾も含めて全て消去します。
 * - Preserve the layer itself, other layers, dialogue, and audio. Empty layers are a no-op.
 * - レイヤー自体・他のレイヤー・台詞・音声は維持します。空のレイヤーでも進行します。
 * Flow / 進行: Calls context.next() / context.next()を呼びます。
 */
export function execute(context: PluginContext, args: PluginArgs): void {
  if (typeof args !== "object" || args === null || Array.isArray(args)) {
    throw new Error("clear.args must be an object");
  }
  const layer = args["layer"];
  if (layer !== "bg" && layer !== "mid" && layer !== "fg") {
    throw new Error("clear.layer must be 'bg', 'mid', or 'fg'");
  }
  if (Object.keys(args).some((key) => key !== "layer")) {
    throw new Error("clear.args only accepts layer");
  }
  context.ui.dispatch({ type: "ClearSubtree", targetId: `fc-layer-${layer}` });
  context.next();
}
