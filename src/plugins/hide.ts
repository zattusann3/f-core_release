import type { PluginArgs, PluginContext } from "../types.ts";

/**
 * Command / コマンド: hide
 * Scenario / シナリオ: @hide kuu
 * JSON: { "characterId": "kuu" }
 * Args / 引数: characterId is a required safe token / characterIdは必須の安全トークン。
 * Renderer contract / 描画契約:
 * - Remove #fc-char-{characterId} and all its children, including base, eye, and lip parts.
 * - キャラクターの箱ごと削除し、立ち絵・瞬き・口パーツなど全ての子要素を取り除きます。
 * - A missing box is a no-op. Other characters and layers remain untouched.
 * - 対象が存在しなくても進行します。他のキャラクターやレイヤーは残します。
 * Flow / 進行: Calls context.next() / context.next()を呼びます。
 */
export function execute(context: PluginContext, args: PluginArgs): void {
  if (typeof args !== "object" || args === null || Array.isArray(args)) {
    throw new Error("hide.args must be an object");
  }
  const characterId = args["characterId"];
  if (typeof characterId !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(characterId)) {
    throw new Error("hide.characterId must be a safe token");
  }
  if (Object.keys(args).some((key) => key !== "characterId")) {
    throw new Error("hide.args only accepts characterId");
  }
  context.ui.dispatch({ type: "RemoveNode", nodeId: `fc-char-${characterId}` });
  context.next();
}
