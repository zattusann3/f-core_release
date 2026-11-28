import type { SayBackground, SliceInsets } from "../say_background.ts";
import type { PluginArgs, PluginContext, TextSegment } from "../types.ts";

/**
 * Command / コマンド: say
 * Args / 引数: text: string; optional segments, style, position, intervalMs, box: none|fit|main,
 * effect: none|fade, effectDurationMs: 1..2000 (default 200, fade only).
 * boxBackground: image or nineSlice descriptor; safe relative PNG/JPEG/WebP asset ID.
 * Box / 枠: per-node fc-say-box-fit/main CSS; never a box identifier.
 * Renderer contract / 描画契約: One message span with validated structured text / 検証済みの構造化本文。
 * Flow / 進行: next. Saves plain text and optional ruby segments for restoration.
 */

export function execute(context: PluginContext, args: PluginArgs): void {
  const text = args["text"];
  if (typeof text !== "string") {
    throw new Error("say.text must be a string");
  }

  const previousSeq = context.vars.get("say_seq");
  const nextSeq = typeof previousSeq === "number" ? previousSeq + 1 : 1;
  const segments = args["segments"];
  const intervalMs = args["intervalMs"];
  if (
    intervalMs !== undefined && (
      typeof intervalMs !== "number" || !Number.isInteger(intervalMs) || intervalMs < 0 ||
      intervalMs > 1000
    )
  ) throw new Error("invalid say intervalMs");
  const effect = args["effect"];
  const effectDurationMs = args["effectDurationMs"];
  if (effect !== undefined && effect !== "none" && effect !== "fade") {
    throw new Error("invalid say effect");
  }
  if (effectDurationMs !== undefined && effect !== "fade") {
    throw new Error("effect duration requires fade");
  }
  if (
    effect === "fade" && (typeof intervalMs !== "number" || intervalMs <= 0 ||
      (effectDurationMs !== undefined &&
        (typeof effectDurationMs !== "number" || !Number.isInteger(effectDurationMs) ||
          effectDurationMs < 1 || effectDurationMs > 2000)))
  ) throw new Error("invalid say fade");
  const rawStyle = args["style"];
  if (
    rawStyle !== undefined && rawStyle !== "normal" && rawStyle !== "whisper" &&
    rawStyle !== "shout"
  ) throw new Error("invalid say style");
  const style = rawStyle === undefined ? null : rawStyle;
  // Worker plugins may import types only; keep this small enum check aligned with say_box.ts.
  const box = args["box"] === undefined ? "none" : args["box"];
  if (box !== "none" && box !== "fit" && box !== "main") throw new Error("invalid say box");
  const rawBackground = args["boxBackground"];
  let boxBackground: SayBackground | null = null;
  if (rawBackground !== undefined) {
    if (
      box === "none" || typeof rawBackground !== "object" || rawBackground === null ||
      Array.isArray(rawBackground)
    ) throw new Error("invalid say background");
    boxBackground = validatePluginBackground(rawBackground);
  }

  const rawPosition = args["position"];
  if (box === "main" && rawPosition !== undefined) throw new Error("main box forbids position");
  let position: { x: number; y: number } | null = null;
  if (rawPosition !== undefined) {
    if (style === null) throw new Error("say position requires style");
    if (typeof rawPosition !== "object" || rawPosition === null || Array.isArray(rawPosition)) {
      throw new Error("invalid say position");
    }
    const fields = Object.keys(rawPosition);
    const { x, y } = rawPosition as Record<string, unknown>;
    if (
      fields.length !== 2 || !fields.includes("x") || !fields.includes("y") ||
      typeof x !== "number" || typeof y !== "number" || !Number.isFinite(x) ||
      !Number.isFinite(y) || x < 0 || x > 100 || y < 0 || y > 100
    ) throw new Error("invalid say position");
    position = { x, y };
  }
  const classes = [
    ...(style === null ? [] : ["fc-say", `fc-say-style-${style}`]),
    ...(position === null ? [] : ["fc-say-positioned"]),
    ...(box === "none" ? [] : [`fc-say-box-${box}`]),
  ].join(" ");
  if (text.trim().length > 0 || segments !== undefined) {
    // Context validates the full structure before buffering; plugins cannot import runtime helpers.
    context.ui.dispatch({
      type: "AppendNode",
      parentId: "fc-layer-message",
      nodeId: `fc-say-${nextSeq}`,
      tag: "span",
      text,
      ...(intervalMs === undefined ? {} : {
        textReveal: {
          intervalMs,
          ...(effect === "fade"
            ? { effect: { kind: "fade" as const, durationMs: (effectDurationMs ?? 200) as number } }
            : {}),
        },
      }),
      ...(boxBackground === null ? {} : { boxBackground }),
      ...(classes === "" ? {} : { className: classes }),
      ...(position === null
        ? {}
        : { cssVars: { "--fc-say-x": `${position.x}%`, "--fc-say-y": `${position.y}%` } }),
      ...(segments === undefined ? {} : { textSegments: segments as TextSegment[] }),
    });
  }
  context.vars.set("last_say", text);
  context.vars.set("last_say_segments", segments === undefined ? null : JSON.stringify(segments));
  context.vars.set("last_say_style", style);
  context.vars.set("last_say_box", box);
  context.vars.set(
    "last_say_box_background",
    boxBackground === null ? null : JSON.stringify(boxBackground),
  );
  context.vars.set("last_say_position", position === null ? null : JSON.stringify(position));
  context.vars.set("say_seq", nextSeq);
  context.next();
}

// Kept aligned with say_background.ts: Worker plugins permit type imports only.
function validatePluginBackground(value: unknown, resolved = false): SayBackground {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error("invalid say background");
  }
  const record = value as Record<string, unknown>;
  if (
    (record.kind !== "image" && record.kind !== "nineSlice") || typeof record.src !== "string" ||
    Object.keys(record).some((key) =>
      !(record.kind === "image" ? ["kind", "src"] : ["kind", "src", "slice", "scale"]).includes(key)
    )
  ) {
    throw new Error("invalid say background");
  }
  const src = record.src;
  if (resolved) {
    if (src.length > 2048 || !/^blob:[A-Za-z0-9:/._-]+$/.test(src)) {
      throw new Error("invalid background URL");
    }
  } else if (
    src.length > 256 || src.includes("..") ||
    !/^[A-Za-z0-9_-][A-Za-z0-9._-]*(?:\/[A-Za-z0-9_-][A-Za-z0-9._-]*)*\.(png|jpe?g|webp)$/i.test(
      src,
    )
  ) {
    throw new Error("invalid background asset");
  }
  if (record.kind === "image") return { kind: "image", src };
  let slice: SliceInsets | undefined;
  if ("slice" in record) {
    const v = record.slice as Record<string, unknown>;
    if (
      !v || typeof v !== "object" || Array.isArray(v) || Object.keys(v).length !== 4 ||
      !["top", "right", "bottom", "left"].every((k) =>
        Number.isInteger(v[k]) && Number(v[k]) >= 1 && Number(v[k]) <= 4095
      )
    ) {
      throw new Error("invalid background slice");
    }
    slice = {
      top: Number(v.top),
      right: Number(v.right),
      bottom: Number(v.bottom),
      left: Number(v.left),
    };
  }
  if (
    "scale" in record &&
    (typeof record.scale !== "number" || !Number.isFinite(record.scale) || record.scale < 0.5 ||
      record.scale > 4)
  ) {
    throw new Error("invalid background scale");
  }
  return {
    kind: "nineSlice",
    src,
    ...(slice ? { slice } : {}),
    ...("scale" in record ? { scale: record.scale as number } : {}),
  };
}
