/** Presentation preset, deliberately separate from any future box identity. */
export type SayBox = "none" | "fit" | "main";

export function validateSayBox(value: unknown): SayBox {
  if (value === "none" || value === "fit" || value === "main") return value;
  throw new Error("invalid say box");
}

export function sayBoxClass(box: SayBox): string {
  return box === "none" ? "" : `fc-say-box-${box}`;
}
