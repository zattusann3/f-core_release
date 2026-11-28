import type { PluginArgs, PluginContext } from "../types.ts";

/**
 * Command / コマンド: blink
 *
 * Purpose / 目的:
 * - EN: Toggles the Renderer CSS blink animation on a previously placed character part.
 * - JA: 配置済みキャラクターパーツに対して、Renderer CSSの瞬きアニメーションを付け外しします。
 *
 * Scenario: current API / シナリオ: 現行API:
 * ```fcore:blink
 * {
 *   "characterId": "kuu",
 *   "part": "eye",
 *   "enabled": true
 * }
 * ```
 *
 * Deprecated compatibility / 非推奨互換:
 * - EN: The old baseAsset/blinkAsset form still works, but should be replaced by overlay + blink.
 * - JA: 古い baseAsset/blinkAsset 形式は互換維持されていますが、overlay + blink へ移行してください。
 *
 * Scenario: legacy initial render / シナリオ: 旧式の初期表示:
 * ```fcore:blink
 * {
 *   "baseAsset": "characters/Kuu/Kuu.png",
 *   "blinkAsset": "characters/Kuu/Kuu_mouth_e.png",
 *   "characterId": "kuu",
 *   "x": 200,
 *   "y": -20,
 *   "scale": 1.1,
 *   "rotate": 5,
 *   "hue": "-15deg",
 *   "duration": 250,
 *   "zBase": 10,
 *   "zBlink": 30,
 *   "mode": "show"
 * }
 * ```
 *
 * Scenario: base-only render / シナリオ: ベース画像のみ表示:
 * ```fcore:blink
 * {
 *   "baseAsset": "characters/Kuu/Kuu.png",
 *   "x": 120,
 *   "y": -20,
 *   "scale": 1.1,
 *   "mode": "show"
 * }
 * ```
 *
 * Scenario: transition update / シナリオ: トランジション更新:
 * ```fcore:blink
 * {
 *   "baseAsset": "characters/Kuu/Kuu.png",
 *   "blinkAsset": "characters/Kuu/Kuu_mouth_e.png",
 *   "x": 260,
 *   "y": -40,
 *   "scale": 1.2,
 *   "rotate": "8deg",
 *   "hue": 20,
 *   "duration": 300,
 *   "mode": "update"
 * }
 * ```
 *
 * Current args / 現行引数:
 * - characterId: string, required / 必須。Character id / キャラクターID。
 * - part: string, required / 必須。Part name / パーツ名。
 * - enabled: boolean, required / 必須。true adds fc-blink-anim; false removes it.
 *   trueで fc-blink-anim を付与し、falseで外します。
 *
 * Legacy args / 旧式引数:
 * - baseAsset: string, required / 必須。Base image asset id / ベース画像のアセットID。
 * - blinkAsset: string, optional / 任意。Overlay image asset id / 重ね合わせ画像のアセットID。
 *   When omitted, only the base image is rendered without blink animation.
 *   省略時はベース画像のみを、瞬きアニメーションなしで表示します。
 * - characterId: string, optional / 任意。When present, wraps nodes in #fc-char-{characterId}.
 *   指定時は #fc-char-{characterId} のコンテナにパーツをまとめます。
 * - x: number | string, optional / 任意。X offset. Numbers become px / X座標。数値はpx扱い。
 * - y: number | string, optional / 任意。Y offset. Numbers become px / Y座標。数値はpx扱い。
 * - scale: number, optional, default 1 / 任意、初期値1。Scale factor / 拡大縮小率。
 * - rotate: number | string, optional, default 0deg / 任意、初期値0deg。Rotation angle / 回転角度。
 * - hue: number | string, optional, default 0deg / 任意、初期値0deg。Hue rotation / 色相回転。
 * - duration: number, optional, default 0 / 任意、初期値0。Transition duration in ms / トランジション時間(ms)。
 * - zBase: number, optional, default 10 / 任意、初期値10。Base z-order / ベース画像のZオーダー。
 * - zBlink: number, optional, default 30 / 任意、初期値30。Overlay z-order / 重ね合わせ画像のZオーダー。
 * - mode: "show" | "update", optional, default "show" / 任意、初期値"show"。
 *   show creates nodes; update only updates CSS vars on existing nodes.
 *   showはノードを作成します。updateは既存ノードのCSS変数のみ更新します。
 *
 * Renderer contract / Renderer 側の契約:
 * - current target / 現行対象: #fc-char-{characterId}-part-{part}
 * - current class / 現行クラス: fc-blink-anim
 * - current command / 現行コマンド: ToggleClass
 * - legacy command / 旧式コマンド: ClearSubtree, AppendNode, UpdateCSSVars
 * - classes / クラス: fc-character-box, fc-blink-node, fc-blink-base, fc-blink-anim, fc-part-base, fc-part-eye
 *   fc-blink-anim is applied only when blinkAsset is present.
 *   fc-blink-anim は blinkAsset がある場合のみ付与されます。
 * - css vars / CSS変数:
 *   --fc-blink-z, --fc-blink-x, --fc-blink-y, --fc-blink-scale,
 *   --fc-blink-rotate, --fc-blink-hue, --fc-blink-duration
 *   --fc-blink-duration is emitted only when blinkAsset is present.
 *   --fc-blink-duration は blinkAsset がある場合のみ発行されます。
 *
 * Notes / 注意:
 * - EN: The animation loop is owned by Renderer CSS. This plugin only emits RenderCommands.
 * - JA: 瞬き等のループ制御はRenderer CSSの責務です。このプラグインはRenderCommandの発行だけを行います。
 * - EN: Use mode "show" once before mode "update"; update targets fc-blink-base and fc-blink-overlay.
 * - JA: mode "update" の前に一度 mode "show" を実行してください。updateは fc-blink-base と fc-blink-overlay を対象にします。
 * - EN: In update mode, zBase, zBlink, baseAsset, and blinkAsset are validated but not applied.
 * - JA: updateモードでは zBase、zBlink、baseAsset、blinkAsset は検証されますが適用されません。
 * - EN: This plugin calls context.next() and does not call jump() or suspend().
 * - JA: このプラグインは context.next() を呼び、jump() や suspend() は呼びません。
 */
type BlinkMode = "show" | "update";

interface LegacyBlinkArgs {
  baseAsset: string;
  blinkAsset?: string;
  characterId?: string;
  zBase: number;
  zBlink: number;
  x?: number | string;
  y?: number | string;
  scale: number;
  rotate: number | string;
  hue: number | string;
  duration: number;
  mode: BlinkMode;
}

interface PartBlinkArgs {
  characterId: string;
  part: string;
  enabled: boolean;
}

const DEFAULT_Z_BASE = 10;
const DEFAULT_Z_BLINK = 30;
const DEFAULT_SCALE = 1;
const DEFAULT_DEGREE = 0;
const DEFAULT_DURATION = 0;
const DEFAULT_MODE: BlinkMode = "show";
const CHARACTER_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const SAFE_TOKEN_RE = /^[A-Za-z0-9_-]{1,64}$/;
const CSS_COORDINATE_RE = /^[+-]?(?:\d+|\d*\.\d+)(?:px|%|vw|vh|vmin|vmax|rem|em)?$/;
const CSS_DEGREE_RE = /^[+-]?(?:\d+|\d*\.\d+)(?:deg|rad|turn)?$/;
let warnedLegacyMode = false;

export function execute(context: PluginContext, args: PluginArgs): void {
  if (isPartBlinkCandidate(args)) {
    const blinkArgs = parsePartBlinkArgs(args);
    context.ui.dispatch({
      type: "ToggleClass",
      nodeId: toPartNodeId(blinkArgs.characterId, blinkArgs.part),
      className: "fc-blink-anim",
      force: blinkArgs.enabled,
    });
    context.next();
    return;
  }

  warnLegacyModeOnce();
  const blinkArgs = parseLegacyBlinkArgs(args);
  const motionCssVars = blinkArgs.blinkAsset === undefined
    ? toStaticCssVars(blinkArgs)
    : toMotionCssVars(blinkArgs);

  if (blinkArgs.mode === "update") {
    context.ui.dispatch({
      type: "UpdateCSSVars",
      nodeId: "fc-blink-base",
      cssVars: motionCssVars,
    });
    if (blinkArgs.blinkAsset !== undefined) {
      context.ui.dispatch({
        type: "UpdateCSSVars",
        nodeId: "fc-blink-overlay",
        cssVars: motionCssVars,
      });
    }
    context.next();
    return;
  }

  context.ui.dispatch({
    type: "ClearSubtree",
    targetId: "fc-layer-mid",
  });
  const parentId = blinkArgs.characterId === undefined
    ? "fc-layer-mid"
    : `fc-char-${blinkArgs.characterId}`;
  if (blinkArgs.characterId !== undefined) {
    context.ui.dispatch({
      type: "AppendNode",
      parentId: "fc-layer-mid",
      nodeId: parentId,
      tag: "div",
      className: "fc-character-box fc-blink-character",
    });
  }
  context.ui.dispatch({
    type: "AppendNode",
    parentId,
    nodeId: "fc-blink-base",
    tag: "img",
    src: blinkArgs.baseAsset,
    className: blinkArgs.characterId === undefined
      ? "fc-blink-node fc-blink-base"
      : "fc-blink-node fc-blink-base fc-part-base",
    cssVars: {
      "--fc-blink-z": blinkArgs.zBase,
      ...motionCssVars,
    },
  });
  if (blinkArgs.blinkAsset !== undefined) {
    context.ui.dispatch({
      type: "AppendNode",
      parentId,
      nodeId: "fc-blink-overlay",
      tag: "img",
      src: blinkArgs.blinkAsset,
      className: blinkArgs.characterId === undefined
        ? "fc-blink-node fc-blink-anim"
        : "fc-blink-node fc-blink-anim fc-part-eye",
      cssVars: {
        "--fc-blink-z": blinkArgs.zBlink,
        ...motionCssVars,
      },
    });
  }
  context.next();
}

function warnLegacyModeOnce(): void {
  if (warnedLegacyMode) {
    return;
  }
  warnedLegacyMode = true;
  console.warn(
    "[f-core] blink baseAsset/blinkAsset mode is deprecated; use overlay plus blink { characterId, part, enabled } instead.",
  );
}

function isPartBlinkCandidate(value: unknown): boolean {
  return isRecord(value) && !("baseAsset" in value) &&
    ("characterId" in value || "part" in value || "enabled" in value);
}

function parsePartBlinkArgs(value: unknown): PartBlinkArgs {
  if (!isRecord(value)) {
    throw new Error("blink.args must be an object");
  }

  const characterId = value["characterId"];
  const part = value["part"];
  const enabled = value["enabled"];

  if (typeof characterId !== "string" || !SAFE_TOKEN_RE.test(characterId)) {
    throw new Error("blink.characterId must be a safe token");
  }
  if (typeof part !== "string" || !SAFE_TOKEN_RE.test(part)) {
    throw new Error("blink.part must be a safe token");
  }
  if (typeof enabled !== "boolean") {
    throw new Error("blink.enabled must be a boolean");
  }

  return { characterId, part, enabled };
}

function parseLegacyBlinkArgs(value: unknown): LegacyBlinkArgs {
  if (!isRecord(value)) {
    throw new Error("blink.args must be an object");
  }

  const baseAsset = value["baseAsset"];
  const blinkAsset = value["blinkAsset"];
  const characterId = value["characterId"];
  const zBase = value["zBase"] ?? DEFAULT_Z_BASE;
  const zBlink = value["zBlink"] ?? DEFAULT_Z_BLINK;
  const x = value["x"];
  const y = value["y"];
  const scale = value["scale"] === undefined ? DEFAULT_SCALE : value["scale"];
  const rotate = value["rotate"] === undefined ? DEFAULT_DEGREE : value["rotate"];
  const hue = value["hue"] === undefined ? DEFAULT_DEGREE : value["hue"];
  const duration = value["duration"] === undefined ? DEFAULT_DURATION : value["duration"];
  const mode = value["mode"] === undefined ? DEFAULT_MODE : value["mode"];

  if (typeof baseAsset !== "string" || !isSafeAssetId(baseAsset)) {
    throw new Error("blink.baseAsset must be a safe asset id");
  }
  if (
    blinkAsset !== undefined && (typeof blinkAsset !== "string" || !isSafeAssetId(blinkAsset))
  ) {
    throw new Error("blink.blinkAsset must be a safe asset id");
  }
  if (
    characterId !== undefined &&
    (typeof characterId !== "string" || !CHARACTER_ID_RE.test(characterId))
  ) {
    throw new Error("blink.characterId must be a safe character id");
  }
  if (typeof zBase !== "number" || !isSafeZIndex(zBase)) {
    throw new Error("blink.zBase must be a finite integer");
  }
  if (typeof zBlink !== "number" || !isSafeZIndex(zBlink)) {
    throw new Error("blink.zBlink must be a finite integer");
  }
  if (!isSafeCoordinate(x)) {
    throw new Error("blink.x must be a safe coordinate");
  }
  if (!isSafeCoordinate(y)) {
    throw new Error("blink.y must be a safe coordinate");
  }
  if (!isSafeScale(scale)) {
    throw new Error("blink.scale must be a safe scale");
  }
  if (!isSafeDegree(rotate)) {
    throw new Error("blink.rotate must be a safe degree");
  }
  if (!isSafeDegree(hue)) {
    throw new Error("blink.hue must be a safe degree");
  }
  if (!isSafeDuration(duration)) {
    throw new Error("blink.duration must be a safe duration");
  }
  if (!isBlinkMode(mode)) {
    throw new Error("blink.mode must be 'show' or 'update'");
  }

  return {
    baseAsset,
    blinkAsset,
    characterId,
    zBase,
    zBlink,
    x,
    y,
    scale,
    rotate,
    hue,
    duration,
    mode,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isSafeAssetId(value: string): boolean {
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > 256) {
    return false;
  }
  if (trimmed !== value) {
    return false;
  }
  if (trimmed.includes("..") || trimmed.includes("\\") || trimmed.startsWith("//")) {
    return false;
  }
  if (/^[A-Za-z][A-Za-z0-9+\-.]*:/.test(trimmed)) {
    return false;
  }
  return /^[A-Za-z0-9._/-]+$/.test(trimmed);
}

function isSafeZIndex(value: number): boolean {
  return Number.isInteger(value) && Number.isFinite(value) && value >= 0 && value <= 9999;
}

function isSafeCoordinate(value: unknown): value is number | string | undefined {
  if (value === undefined) {
    return true;
  }
  if (typeof value === "number") {
    return Number.isFinite(value) && Math.abs(value) <= 100000;
  }
  if (typeof value !== "string") {
    return false;
  }

  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > 64 || trimmed !== value) {
    return false;
  }
  if (!CSS_COORDINATE_RE.test(trimmed)) {
    return false;
  }

  const numeric = Number.parseFloat(trimmed);
  return Number.isFinite(numeric) && Math.abs(numeric) <= 100000;
}

function toCssCoordinate(value: number | string | undefined): string {
  if (value === undefined) {
    return "0px";
  }
  if (typeof value === "number") {
    return `${value}px`;
  }
  if (/^[+-]?(?:\d+|\d*\.\d+)$/.test(value)) {
    return `${value}px`;
  }
  return value;
}

function toStaticCssVars(args: LegacyBlinkArgs): {
  "--fc-blink-x": string;
  "--fc-blink-y": string;
  "--fc-blink-scale": number;
  "--fc-blink-rotate": string;
  "--fc-blink-hue": string;
} {
  return {
    "--fc-blink-x": toCssCoordinate(args.x),
    "--fc-blink-y": toCssCoordinate(args.y),
    "--fc-blink-scale": args.scale,
    "--fc-blink-rotate": toCssDegree(args.rotate),
    "--fc-blink-hue": toCssDegree(args.hue),
  };
}

function toMotionCssVars(args: LegacyBlinkArgs): ReturnType<typeof toStaticCssVars> & {
  "--fc-blink-duration": string;
} {
  return {
    ...toStaticCssVars(args),
    "--fc-blink-duration": `${args.duration}ms`,
  };
}

function isSafeScale(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 && value <= 10;
}

function isSafeDegree(value: unknown): value is number | string {
  if (typeof value === "number") {
    return Number.isFinite(value) && Math.abs(value) <= 36000;
  }
  if (typeof value !== "string") {
    return false;
  }

  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > 64 || trimmed !== value) {
    return false;
  }
  if (!CSS_DEGREE_RE.test(trimmed)) {
    return false;
  }

  const numeric = Number.parseFloat(trimmed);
  return Number.isFinite(numeric) && Math.abs(numeric) <= 36000;
}

function toCssDegree(value: number | string): string {
  if (typeof value === "number") {
    return `${value}deg`;
  }
  if (/^[+-]?(?:\d+|\d*\.\d+)$/.test(value)) {
    return `${value}deg`;
  }
  return value;
}

function isSafeDuration(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && Number.isFinite(value) &&
    value >= 0 && value <= 60000;
}

function isBlinkMode(value: unknown): value is BlinkMode {
  return value === "show" || value === "update";
}

function toPartNodeId(characterId: string, part: string): string {
  return `fc-char-${characterId}-part-${part}`;
}
