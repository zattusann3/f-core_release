import { validateSayBackground } from "./say_background.ts";
import { type SayBox, sayBoxClass, validateSayBox } from "./say_box.ts";
import { validateTextSegments } from "./text_segments.ts";
import { sayStyleClass, validateSayStyle } from "./say_style.ts";
import { validateSayPosition } from "./say_position.ts";
import type { RenderCommand, VarValue } from "./types.ts";

/** Rebuild the last line from old or current saves; invalid annotations fall back to plain text. */
export function restoreSayCommand(
  vars: Readonly<Record<string, VarValue>>,
): Extract<RenderCommand, { type: "AppendNode" }> | null {
  const text = vars["last_say"];
  if (typeof text !== "string" || text.length === 0) return null;
  const command: Extract<RenderCommand, { type: "AppendNode" }> = {
    type: "AppendNode",
    parentId: "fc-layer-message",
    nodeId: "fc-say-restored",
    tag: "span",
    text,
  };
  const savedSegments = vars["last_say_segments"];
  if (vars["last_say_style"] !== undefined && vars["last_say_style"] !== null) {
    try {
      command.className = sayStyleClass(validateSayStyle(vars["last_say_style"]));
    } catch {
      // Ignore unknown styles in old or edited saves.
    }
  }
  let box: SayBox = "none";
  try {
    box = validateSayBox(vars["last_say_box"] ?? "none");
  } catch {
    // Old or edited saves fall back to no box.
  }
  const boxClass = sayBoxClass(box);
  const hasStyle = command.className !== undefined;
  const savedPosition = vars["last_say_position"];
  if (
    box !== "main" && hasStyle && typeof savedPosition === "string" &&
    savedPosition.length <= 128
  ) {
    try {
      const position = validateSayPosition(JSON.parse(savedPosition));
      command.className += " fc-say-positioned";
      command.cssVars = { "--fc-say-x": `${position.x}%`, "--fc-say-y": `${position.y}%` };
    } catch {
      // Ignore invalid placement in old or edited saves.
    }
  }
  if (boxClass) command.className = [command.className, boxClass].filter(Boolean).join(" ");
  const savedBackground = vars["last_say_box_background"];
  if (box !== "none" && typeof savedBackground === "string" && savedBackground.length <= 1024) {
    try {
      command.boxBackground = validateSayBackground(JSON.parse(savedBackground));
    } catch { /* Invalid saved decoration falls back to the CSS box. */ }
  }
  if (typeof savedSegments === "string" && savedSegments.length <= 32768) {
    try {
      command.textSegments = validateTextSegments(JSON.parse(savedSegments), text);
    } catch {
      // Do not interpret malformed or stale saved annotations as markup.
    }
  }
  return text.trim().length > 0 || command.textSegments !== undefined ? command : null;
}
