/** Host-owned generation rejects input queued before a modal UI opened/closed. */
export class InputEpoch {
  epoch = crypto.randomUUID();
  blocked = false;
  setBlocked(blocked: boolean): void {
    this.blocked = blocked;
    this.epoch = crypto.randomUUID();
  }
  accepts(value: unknown): boolean {
    if (this.blocked || !value || typeof value !== "object" || Array.isArray(value)) return false;
    const record = value as Record<string, unknown>;
    return record.inputEpoch === this.epoch;
  }
  message() {
    return { type: "fcore.inputState", inputEpoch: this.epoch, blocked: this.blocked };
  }
}
let rendererEpoch: string | null = null;
let rendererBlocked = true;
export function applyInputState(value: unknown): boolean {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  if (
    Object.keys(record).length !== 3 || record.type !== "fcore.inputState" ||
    typeof record.inputEpoch !== "string" || !/^[A-Za-z0-9_-]{1,96}$/.test(record.inputEpoch) ||
    typeof record.blocked !== "boolean"
  ) return false;
  rendererEpoch = record.inputEpoch;
  rendererBlocked = record.blocked;
  return true;
}
export function rendererInputEpoch(): string | null {
  return rendererBlocked ? null : rendererEpoch;
}
