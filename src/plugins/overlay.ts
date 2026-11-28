import type { PluginArgs, PluginContext } from "../types.ts";

/**
 * Command / コマンド: overlay
 *
 * Purpose / 目的:
 * - EN: Creates or updates a character container and its image parts.
 * - JA: キャラクターの箱と、その中の画像パーツを作成・更新します。
 *
 * Scenario / シナリオ:
 * ```fcore:overlay
 * {
 *   "characterId": "kuu",
 *   "layer": "mid",
 *   "parts": [
 *     { "part": "base", "src": "characters/Kuu/base.png" },
 *     { "part": "eye", "src": "characters/Kuu/eye_open.png" }
 *   ],
 *   "x": 200,
 *   "y": 0,
 *   "scale": 1.1,
 *   "flip": false
 * }
 * ```
 *
 * Contract / 契約:
 * - EN: characterId and part must be safe tokens: A-Z, a-z, 0-9, "_", "-".
 * - JA: characterId と part は安全トークン（英数字、_、-）だけを許可します。
 * - EN: src "" removes the specified part.
 * - JA: src に空文字 "" を指定すると、そのパーツを削除します。
 */
type OverlayLayer = "bg" | "mid" | "fg";

interface OverlayPart {
  part: string;
  src: string;
}

interface OverlayArgs {
  characterId: string;
  layer: OverlayLayer;
  parts: OverlayPart[];
  x?: number | string;
  y?: number | string;
  scale: number;
  flip: boolean;
}

const DEFAULT_LAYER: OverlayLayer = "mid";
const DEFAULT_SCALE = 1;
const SAFE_TOKEN_RE = /^[A-Za-z0-9_-]{1,64}$/;
const CSS_COORDINATE_RE = /^[+-]?(?:\d+|\d*\.\d+)(?:px|%|vw|vh|vmin|vmax|rem|em)?$/;

export function execute(context: PluginContext, args: PluginArgs): void {
  const overlayArgs = parseOverlayArgs(args);
  const characterNodeId = toCharacterNodeId(overlayArgs.characterId);

  context.ui.dispatch({
    type: "UpsertNode",
    parentId: toLayerNodeId(overlayArgs.layer),
    nodeId: characterNodeId,
    tag: "div",
    className: "fc-character-box",
    cssVars: {
      "--fc-character-x": toCssCoordinate(overlayArgs.x),
      "--fc-character-y": toCssCoordinate(overlayArgs.y),
      "--fc-character-scale": overlayArgs.scale,
      "--fc-character-flip": overlayArgs.flip ? -1 : 1,
    },
  });

  for (const part of overlayArgs.parts) {
    const partNodeId = toPartNodeId(overlayArgs.characterId, part.part);
    if (part.src === "") {
      context.ui.dispatch({
        type: "RemoveNode",
        nodeId: partNodeId,
      });
      continue;
    }

    context.ui.dispatch({
      type: "UpsertNode",
      parentId: characterNodeId,
      nodeId: partNodeId,
      tag: "img",
      src: part.src,
      className: `fc-character-part fc-part-${part.part}`,
    });
  }

  context.next();
}

function parseOverlayArgs(value: unknown): OverlayArgs {
  if (!isRecord(value)) {
    throw new Error("overlay.args must be an object");
  }

  const characterId = value["characterId"];
  const layer = value["layer"] === undefined ? DEFAULT_LAYER : value["layer"];
  const parts = value["parts"];
  const x = value["x"];
  const y = value["y"];
  const scale = value["scale"] === undefined ? DEFAULT_SCALE : value["scale"];
  const flip = value["flip"] === undefined ? false : value["flip"];

  if (typeof characterId !== "string" || !isSafeToken(characterId)) {
    throw new Error("overlay.characterId must be a safe token");
  }
  if (!isOverlayLayer(layer)) {
    throw new Error("overlay.layer must be 'bg', 'mid', or 'fg'");
  }
  if (!Array.isArray(parts) || parts.length === 0 || parts.length > 32) {
    throw new Error("overlay.parts must be a non-empty array");
  }
  if (!isSafeCoordinate(x)) {
    throw new Error("overlay.x must be a safe coordinate");
  }
  if (!isSafeCoordinate(y)) {
    throw new Error("overlay.y must be a safe coordinate");
  }
  if (!isSafeScale(scale)) {
    throw new Error("overlay.scale must be a safe scale");
  }
  if (typeof flip !== "boolean") {
    throw new Error("overlay.flip must be a boolean");
  }

  return {
    characterId,
    layer,
    parts: parts.map(parseOverlayPart),
    x,
    y,
    scale,
    flip,
  };
}

function parseOverlayPart(value: unknown): OverlayPart {
  if (!isRecord(value)) {
    throw new Error("overlay.parts entries must be objects");
  }
  const part = value["part"];
  const src = value["src"];
  if (typeof part !== "string" || !isSafeToken(part)) {
    throw new Error("overlay.part must be a safe token");
  }
  if (typeof src !== "string" || (src !== "" && !isSafeAssetId(src))) {
    throw new Error("overlay.src must be a safe asset id or empty string");
  }
  return { part, src };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isOverlayLayer(value: unknown): value is OverlayLayer {
  return value === "bg" || value === "mid" || value === "fg";
}

function isSafeToken(value: string): boolean {
  return SAFE_TOKEN_RE.test(value);
}

function isSafeAssetId(value: string): boolean {
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > 256 || trimmed !== value) {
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

function isSafeScale(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 && value <= 10;
}

function toLayerNodeId(layer: OverlayLayer): string {
  return `fc-layer-${layer}`;
}

function toCharacterNodeId(characterId: string): string {
  return `fc-char-${characterId}`;
}

function toPartNodeId(characterId: string, part: string): string {
  return `fc-char-${characterId}-part-${part}`;
}
