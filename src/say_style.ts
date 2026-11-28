/** Named, engine-owned say styles. Scenario input never becomes a CSS selector. */
export type SayStyle = "normal" | "whisper" | "shout";

export function validateSayStyle(value: unknown): SayStyle {
  if (value === "normal" || value === "whisper" || value === "shout") return value;
  throw new Error("invalid say style");
}

export function sayStyleClass(style: SayStyle): string {
  return `fc-say fc-say-style-${style}`;
}
