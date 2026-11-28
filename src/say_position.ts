/** Percent coordinates in the message layer, anchored at the say span's center. */
export interface SayPosition {
  x: number;
  y: number;
}

export function validateSayPosition(value: unknown): SayPosition {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error("invalid say position");
  }
  const fields = Object.keys(value);
  if (fields.length !== 2 || !fields.includes("x") || !fields.includes("y")) {
    throw new Error("invalid say position");
  }
  const { x, y } = value as Record<string, unknown>;
  if (
    typeof x !== "number" || typeof y !== "number" || !Number.isFinite(x) ||
    !Number.isFinite(y) || x < 0 || x > 100 || y < 0 || y > 100
  ) throw new Error("invalid say position");
  return { x, y };
}
