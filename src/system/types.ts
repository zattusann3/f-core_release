/**
 * Domain-specific wait target kinds for system-level flow control.
 */
export type WaitTarget = "time" | "animation" | "audio" | "click";

/**
 * Payload for system wait requests.
 * timeout is measured in milliseconds.
 */
export interface WaitPayload {
  requestId: string;
  target: WaitTarget;
  characterId?: string;
  part?: string;
  targetSelector?: string;
  timeout: number;
}
