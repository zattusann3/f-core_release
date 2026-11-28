import type { TextSegment } from "./types.ts";

/** Validate structured text at command and saved-state boundaries. */
export function validateTextSegments(value: unknown, text: unknown): TextSegment[] {
  if (
    typeof text !== "string" || !Array.isArray(value) || value.length === 0 || value.length > 256
  ) {
    throw new Error("invalid text segments");
  }
  let length = 0;
  const segments: TextSegment[] = [];
  for (const item of value) {
    if (typeof item !== "object" || item === null || Array.isArray(item)) {
      throw new Error("invalid text segments");
    }
    if (Object.keys(item).some((key) => key !== "text" && key !== "ruby")) {
      throw new Error("invalid text segments");
    }
    if (typeof item.text !== "string" || item.text.length === 0) {
      throw new Error("invalid text segments");
    }
    const segment: TextSegment = { text: item.text };
    if (Object.hasOwn(item, "ruby")) {
      if (typeof item.ruby !== "string" || item.ruby.length === 0) {
        throw new Error("invalid text segments");
      }
      segment.ruby = item.ruby;
    }
    length += segment.text.length + (segment.ruby?.length ?? 0);
    if (length > 8192) throw new Error("invalid text segments");
    segments.push(segment);
  }
  if (segments.map((segment) => segment.text).join("") !== text) {
    throw new Error("invalid text segments");
  }
  return segments;
}
