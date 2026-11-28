export interface TextReveal {
  intervalMs: number;
  effect?: { kind: "fade"; durationMs: number };
}

export function validateTextReveal(value: unknown): TextReveal {
  if (
    typeof value !== "object" || value === null || Array.isArray(value) ||
    Object.keys(value).some((key) => key !== "intervalMs" && key !== "effect") ||
    !("intervalMs" in value) ||
    typeof value.intervalMs !== "number" || !Number.isInteger(value.intervalMs) ||
    value.intervalMs < 0 || value.intervalMs > 1000
  ) throw new Error("invalid text reveal");
  if ("effect" in value) {
    const effect = value.effect as Record<string, unknown>;
    if (
      value.intervalMs === 0 || !effect || typeof effect !== "object" || Array.isArray(effect) ||
      Object.keys(effect).length !== 2 || effect.kind !== "fade" ||
      typeof effect.durationMs !== "number" || !Number.isInteger(effect.durationMs) ||
      effect.durationMs < 1 || effect.durationMs > 2000
    ) throw new Error("invalid text effect");
    return {
      intervalMs: value.intervalMs,
      effect: { kind: "fade", durationMs: effect.durationMs },
    };
  }
  return { intervalMs: value.intervalMs };
}

export function validateRevealNode(command: {
  parentId: unknown;
  tag: unknown;
  text?: unknown;
  textReveal?: unknown;
}): TextReveal {
  if (
    command.parentId !== "fc-layer-message" ||
    (command.tag !== "span" && command.tag !== "p") || typeof command.text !== "string"
  ) throw new Error("invalid text reveal target");
  return validateTextReveal(command.textReveal);
}

/** Load always restores complete text, including suspended commands. Never mutate saved input. */
export function withoutTextReveal<T extends { type: string }>(commands: readonly T[]): T[] {
  return commands.map((command) => {
    if (command.type !== "AppendNode" && command.type !== "UpsertNode") return command;
    const copy = { ...command } as T & { textReveal?: unknown };
    delete copy.textReveal;
    return copy;
  });
}

/** Timing slot is renderer-owned; scenario CSS maps cannot desynchronise it. */
export function assertNoTextEffectVariable(value: unknown): void {
  if (
    value && typeof value === "object" &&
    Object.prototype.hasOwnProperty.call(value, "--fc-text-effect-duration")
  ) {
    throw new Error("reserved text effect duration");
  }
}
