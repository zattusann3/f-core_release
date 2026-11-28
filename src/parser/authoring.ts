import { type SayBackground, validateSayBackground } from "../say_background.ts";
import { type SayBox, validateSayBox } from "../say_box.ts";
import type { TextSegment } from "../types.ts";
import { type SayStyle, validateSayStyle } from "../say_style.ts";
import { type SayPosition, validateSayPosition } from "../say_position.ts";
import { validateTextReveal } from "../text_reveal.ts";

export type AuthoringLayer = "bg" | "mid" | "fg";

export interface AuthoringOverlayPart {
  part: string;
  src: string;
}

export interface AuthoringOverlayCommand {
  type: "overlay";
  characterId: string;
  layer: AuthoringLayer;
  parts: AuthoringOverlayPart[];
}

export interface AuthoringBlinkCommand {
  type: "blink";
  characterId: string;
  part: string;
  enabled: boolean;
}

export interface AuthoringHideCommand {
  type: "hide";
  characterId: string;
}

export interface AuthoringClearCommand {
  type: "clear";
  layer: AuthoringLayer;
}

export interface AuthoringSayCommand {
  type: "say";
  style: SayStyle;
  box?: SayBox;
  boxBackground?: SayBackground;
  position?: SayPosition;
  intervalMs?: number;
  effect?: "fade";
  effectDurationMs?: number;
  segments: TextSegment[];
}

export type RubyTextSegment = TextSegment;

export interface AuthoringTextNode {
  type: "text";
  segments: RubyTextSegment[];
}

export type AuthoringCommand =
  | AuthoringOverlayCommand
  | AuthoringBlinkCommand
  | AuthoringHideCommand
  | AuthoringClearCommand
  | AuthoringSayCommand;
export type AuthoringNode = AuthoringCommand | AuthoringTextNode;

const SAFE_TOKEN_RE = /^[A-Za-z0-9_-]{1,64}$/;
const COMMAND_RE = /^[A-Za-z0-9_-]{1,64}$/;
const ASSIGNMENT_OPERATOR = "^=";
const RUBY_OPEN = "《";
const RUBY_CLOSE = "》";

export function parseAuthoringScenario(input: string): AuthoringNode[] {
  const nodes: AuthoringNode[] = [];
  for (const line of input.split(/\r?\n/)) {
    const node = parseAuthoringLine(line);
    if (node !== null) {
      nodes.push(node);
    }
  }
  return nodes;
}

export function parseAuthoringLine(line: string): AuthoringNode | null {
  if (line.trim().length === 0) {
    return null;
  }
  if (line.startsWith("@")) {
    if (line.startsWith("@say[")) return parseStyledSayLine(line);
    return parseBlockCommand(line);
  }
  return {
    type: "text",
    segments: parseRubyText(line),
  };
}

function parseStyledSayLine(line: string): AuthoringSayCommand {
  const match = /^@say\[([^\]]+)\] (.+)$/.exec(line);
  if (!match || match[2].trim().length === 0) throw new Error("parse error");
  const fields = match[1].split(",");
  let style: SayStyle;
  try {
    style = validateSayStyle(fields[0]);
  } catch {
    throw new Error("parse error");
  }
  let position: SayPosition | undefined;
  let intervalMs: number | undefined;
  let effect: "none" | "fade" | undefined;
  let effectDurationMs: number | undefined;
  let box: SayBox | undefined;
  let boxBackground: SayBackground | undefined;
  let backgroundKind: "image" | "nineSlice" | undefined;
  let backgroundSrc: string | undefined;
  let slice: unknown;
  let scale: number | undefined;
  const seen = new Set<string>();
  const attrs = new Map<string, number>();
  for (const field of fields.slice(1)) {
    const key = field.split("=")[0];
    if (seen.has(key)) throw new Error("parse error");
    seen.add(key);
    if (key === "effect") {
      const m = /^effect=(none|fade)$/.exec(field);
      if (!m) throw new Error("parse error");
      effect = m[1] as "none" | "fade";
      continue;
    }
    if (key === "effectDuration") {
      const m = /^effectDuration=(\d{1,4})$/.exec(field);
      if (!m) throw new Error("parse error");
      effectDurationMs = Number(m[1]);
      continue;
    }
    if (key === "boxImage" || key === "boxNineSlice") {
      if (backgroundKind) throw new Error("parse error");
      backgroundKind = key === "boxImage" ? "image" : "nineSlice";
      backgroundSrc = field.slice(key.length + 1);
      continue;
    }
    if (key === "boxSlice") {
      const m = /^boxSlice=(\d{1,4}):(\d{1,4}):(\d{1,4}):(\d{1,4})$/.exec(field);
      if (!m) throw new Error("parse error");
      slice = { top: Number(m[1]), right: Number(m[2]), bottom: Number(m[3]), left: Number(m[4]) };
      continue;
    }
    if (key === "boxScale") {
      const m = /^boxScale=(\d(?:\.\d{1,4})?)$/.exec(field);
      if (!m) throw new Error("parse error");
      scale = Number(m[1]);
      continue;
    }
    if (key === "box") {
      const match = /^box=(none|fit|main)$/.exec(field);
      if (!match) throw new Error("parse error");
      box = validateSayBox(match[1]);
      continue;
    }
    const attr = /^(x|y|interval)=(\d{1,4}(?:\.\d{1,2})?)$/.exec(field);
    if (!attr || attrs.has(attr[1])) throw new Error("parse error");
    if (attr[1] === "interval" && !/^\d{1,4}$/.test(attr[2])) throw new Error("parse error");
    attrs.set(attr[1], Number(attr[2]));
  }
  if (attrs.has("x") || attrs.has("y")) {
    try {
      position = validateSayPosition({ x: attrs.get("x"), y: attrs.get("y") });
    } catch {
      throw new Error("parse error");
    }
  }
  if (attrs.has("interval")) {
    try {
      intervalMs = validateTextReveal({ intervalMs: attrs.get("interval") }).intervalMs;
    } catch {
      throw new Error("parse error");
    }
  }
  if (effectDurationMs !== undefined && effect !== "fade") throw new Error("parse error");
  if (effect === "fade") {
    validateTextReveal({
      intervalMs,
      effect: { kind: "fade", durationMs: effectDurationMs ?? 200 },
    });
  }
  if ((slice !== undefined || scale !== undefined) && backgroundKind !== "nineSlice") {
    throw new Error("parse error");
  }
  if (backgroundKind) {
    boxBackground = validateSayBackground({
      kind: backgroundKind,
      src: backgroundSrc,
      ...(slice === undefined ? {} : { slice }),
      ...(scale === undefined ? {} : { scale }),
    });
  }
  if (boxBackground && box !== "main" && box !== "fit") throw new Error("parse error");
  if (box === "main" && position !== undefined) throw new Error("parse error");
  return {
    type: "say",
    style,
    ...(box === undefined ? {} : { box }),
    ...(boxBackground === undefined ? {} : { boxBackground }),
    ...(position === undefined ? {} : { position }),
    ...(intervalMs === undefined ? {} : { intervalMs }),
    ...(effect === "fade" ? { effect, effectDurationMs: effectDurationMs ?? 200 } : {}),
    segments: parseRubyText(match[2]),
  };
}

export function parseRubyText(input: string): RubyTextSegment[] {
  const segments: RubyTextSegment[] = [];
  let cursor = 0;

  while (cursor < input.length) {
    const markerIndex = input.indexOf("|", cursor);
    if (markerIndex < 0) {
      pushTextSegment(segments, input.slice(cursor));
      break;
    }

    const rubyOpenIndex = input.indexOf(RUBY_OPEN, markerIndex + 1);
    if (rubyOpenIndex < 0) {
      pushTextSegment(segments, input.slice(cursor));
      break;
    }

    const rubyCloseIndex = input.indexOf(RUBY_CLOSE, rubyOpenIndex + RUBY_OPEN.length);
    if (rubyCloseIndex < 0) {
      pushTextSegment(segments, input.slice(cursor));
      break;
    }

    const baseText = input.slice(markerIndex + 1, rubyOpenIndex);
    const rubyText = input.slice(rubyOpenIndex + RUBY_OPEN.length, rubyCloseIndex);
    if (baseText.length === 0 || rubyText.length === 0) {
      pushTextSegment(segments, input.slice(cursor, markerIndex + 1));
      cursor = markerIndex + 1;
      continue;
    }

    pushTextSegment(segments, input.slice(cursor, markerIndex));
    segments.push({ text: baseText, ruby: rubyText });
    cursor = rubyCloseIndex + RUBY_CLOSE.length;
  }

  return segments;
}

function parseBlockCommand(line: string): AuthoringCommand {
  const tokens = line.trimEnd().split(/[ \t]+/).filter((token) => token.length > 0);
  if (tokens.length < 2) {
    throw new Error("parse error");
  }

  const commandToken = tokens[0];
  if (!commandToken.startsWith("@") || commandToken.length === 1) {
    throw new Error("parse error");
  }

  const command = commandToken.slice(1);
  const target = tokens[1];
  assertSafeCommand(command);
  assertSafeToken(target);

  const attrs = parseAttributes(tokens.slice(2));
  if (command === "clear") {
    if (attrs.size !== 0 || (target !== "bg" && target !== "mid" && target !== "fg")) {
      throw new Error("parse error");
    }
    return { type: "clear", layer: target };
  }
  if (command === "char") {
    return toOverlayCommand(target, attrs);
  }
  if (command === "blink") {
    return toBlinkCommand(target, attrs);
  }
  if (command === "hide") {
    if (attrs.size !== 0) {
      throw new Error("parse error");
    }
    return { type: "hide", characterId: target };
  }
  throw new Error("parse error");
}

function parseAttributes(tokens: string[]): Map<string, string> {
  const attrs = new Map<string, string>();
  for (const token of tokens) {
    const operatorIndex = token.indexOf(ASSIGNMENT_OPERATOR);
    if (operatorIndex < 0) {
      throw new Error("parse error");
    }

    const key = token.slice(0, operatorIndex);
    const value = token.slice(operatorIndex + ASSIGNMENT_OPERATOR.length);
    assertSafeToken(key);
    if (attrs.has(key)) {
      throw new Error("parse error");
    }
    attrs.set(key, value);
  }
  return attrs;
}

function toOverlayCommand(
  characterId: string,
  attrs: ReadonlyMap<string, string>,
): AuthoringOverlayCommand {
  const layer = toLayer(attrs.get("layer") ?? "mid");
  const parts: AuthoringOverlayPart[] = [];
  for (const [part, src] of attrs.entries()) {
    if (part === "layer") {
      continue;
    }
    assertSafeAssetPath(src);
    parts.push({ part, src });
  }

  if (parts.length === 0 || parts.length > 32) {
    throw new Error("parse error");
  }

  return {
    type: "overlay",
    characterId,
    layer,
    parts,
  };
}

function toBlinkCommand(
  characterId: string,
  attrs: ReadonlyMap<string, string>,
): AuthoringBlinkCommand {
  if (attrs.size !== 1) {
    throw new Error("parse error");
  }

  const [[part, value]] = Array.from(attrs.entries());
  return {
    type: "blink",
    characterId,
    part,
    enabled: toBoolean(value),
  };
}

function toLayer(value: string): AuthoringLayer {
  if (value === "bg" || value === "mid" || value === "fg") {
    return value;
  }
  throw new Error("parse error");
}

function toBoolean(value: string): boolean {
  if (value === "true") {
    return true;
  }
  if (value === "false") {
    return false;
  }
  throw new Error("parse error");
}

function assertSafeCommand(value: string): void {
  if (!COMMAND_RE.test(value)) {
    throw new Error("parse error");
  }
}

function assertSafeToken(value: string): void {
  if (!SAFE_TOKEN_RE.test(value)) {
    throw new Error("parse error");
  }
}

function assertSafeAssetPath(value: string): void {
  // Asset IDs are relative to the host's asset root; no alias or extension inference.
  if (
    value.length === 0 || value.length > 256 || value.includes("..") ||
    !/^[A-Za-z0-9_-][A-Za-z0-9._-]*(?:\/[A-Za-z0-9_-][A-Za-z0-9._-]*)*$/.test(value)
  ) {
    throw new Error("parse error");
  }
}

function pushTextSegment(segments: RubyTextSegment[], text: string): void {
  if (text.length === 0) {
    return;
  }
  const previous = segments.at(-1);
  if (previous !== undefined && previous.ruby === undefined) {
    previous.text += text;
    return;
  }
  segments.push({ text });
}
