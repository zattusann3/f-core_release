import type { RenderCommand } from "./types.ts";
export const DEFAULT_MESSAGE_COLOR = "#ffffff";
/** A fixed CSS color property, never a selector, URL, or executable style block. */
export function validateMessageColor(value: unknown): string {
  if (
    typeof value !== "string" || value.length === 0 || value.length > 4096 ||
    /[\u0000-\u001f\u007f]/.test(value)
  ) throw new Error("invalid message color");
  return value;
}
export function reduceMessageColor(previous: string, commands: readonly RenderCommand[]): string {
  let color = previous;
  for (const command of commands) {
    const vars = command.type === "UpdateCSSVar" && command.targetId === "fc-layer-message"
      ? command.vars
      : command.type === "UpdateCSSVars" && command.nodeId === "fc-layer-message"
      ? command.cssVars
      : null;
    if (vars && "--fc-text-color" in vars) {
      try {
        color = validateMessageColor(String(vars["--fc-text-color"]));
      } catch { /* Ignore unusable color annotations. */ }
    }
  }
  return color;
}
export function messageStyleCommands(color: string): RenderCommand[] {
  return [{
    type: "UpdateCSSVar",
    targetId: "fc-layer-message",
    vars: { "--fc-text-color": validateMessageColor(color) },
  }];
}
