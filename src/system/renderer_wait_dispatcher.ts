import type { WaitPayload, WaitTarget } from "./types.ts";
import type { OpaqueCommandEnvelope } from "../types.ts";

let activeCancel: (() => void) | null = null;

export function dispatchRendererSystemEnvelopes(envelopes: ReadonlyArray<unknown>): void {
  if (envelopes.length === 0) {
    return;
  }

  for (const envelope of envelopes) {
    try {
      if (isSystemClearWaitEnvelope(envelope)) {
        cancelActiveWait();
        continue;
      }
      if (!isSystemWaitEnvelope(envelope)) {
        continue;
      }
      const payload = parseWaitPayload(envelope.payload);
      cancelActiveWait();
      dispatchWait(payload);
    } catch {
      postError(null, "invalid wait envelope");
    }
  }
}

function dispatchWait(payload: WaitPayload): void {
  if (payload.target === "time") {
    waitForTimeout(payload);
    return;
  }
  if (payload.target === "animation") {
    waitForAnimation(payload);
    return;
  }

  postError(payload.requestId, "unsupported wait target");
}

function waitForAnimation(payload: WaitPayload): void {
  if (typeof payload.targetSelector !== "string") {
    postComplete(payload.requestId);
    return;
  }

  const target = document.querySelector(payload.targetSelector);
  if (target === null) {
    postComplete(payload.requestId);
    return;
  }

  let settled = false;
  const finish = () => {
    if (settled) return;
    settled = true;
    target.removeEventListener("transitionend", finish);
    target.removeEventListener("animationend", finish);
    clearTimeout(timeoutId);
    activeCancel = null;
    postComplete(payload.requestId);
  };

  const timeoutId = setTimeout(finish, payload.timeout);
  target.addEventListener("transitionend", finish);
  target.addEventListener("animationend", finish);
  activeCancel = () => {
    if (settled) return;
    settled = true;
    target.removeEventListener("transitionend", finish);
    target.removeEventListener("animationend", finish);
    clearTimeout(timeoutId);
  };
}

function waitForTimeout(payload: WaitPayload): void {
  const timeoutId = setTimeout(() => {
    activeCancel = null;
    postComplete(payload.requestId);
  }, payload.timeout);
  activeCancel = () => {
    clearTimeout(timeoutId);
  };
}

function parseWaitPayload(value: unknown): WaitPayload {
  if (!isRecord(value)) {
    throw new Error("invalid wait payload");
  }

  const target = value["target"];
  if (!isWaitTarget(target)) {
    throw new Error("invalid wait payload");
  }

  const requestId = value["requestId"];
  if (typeof requestId !== "string" || !/^wait-[A-Za-z0-9_-]{1,96}$/.test(requestId)) {
    throw new Error("invalid wait payload");
  }

  const timeout = value["timeout"];
  if (
    typeof timeout !== "number" || !Number.isInteger(timeout) || !Number.isFinite(timeout) ||
    timeout < 0
  ) {
    throw new Error("invalid wait payload");
  }

  const payload: WaitPayload = { requestId, target, timeout };
  if ("characterId" in value || "part" in value) {
    const characterId = value["characterId"];
    const part = value["part"];
    if (
      typeof characterId !== "string" || !isSafeSelectorToken(characterId) ||
      typeof part !== "string" || !isSafeSelectorToken(part)
    ) {
      throw new Error("invalid wait payload");
    }
    payload.characterId = characterId;
    payload.part = part;
  }
  if ("targetSelector" in value) {
    const targetSelector = value["targetSelector"];
    if (typeof targetSelector !== "string" || !isSafeWaitSelector(targetSelector)) {
      throw new Error("invalid wait payload");
    }
    payload.targetSelector = targetSelector;
  } else if (payload.characterId !== undefined && payload.part !== undefined) {
    payload.targetSelector = `#fc-char-${payload.characterId} .fc-part-${payload.part}`;
  }
  return payload;
}

function isSystemWaitEnvelope(value: unknown): value is OpaqueCommandEnvelope {
  if (!isRecord(value)) {
    return false;
  }
  return value["namespace"] === "system" && value["action"] === "wait";
}

function isSystemClearWaitEnvelope(value: unknown): value is OpaqueCommandEnvelope {
  if (!isRecord(value)) {
    return false;
  }
  return value["namespace"] === "system" && value["action"] === "clear_wait";
}

function isWaitTarget(value: unknown): value is WaitTarget {
  return value === "time" || value === "animation" || value === "audio" || value === "click";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isSafeSelectorToken(value: string): boolean {
  return /^[A-Za-z0-9_-]{1,64}$/.test(value);
}

function isSafeWaitSelector(value: string): boolean {
  return /^#fc-char-[A-Za-z0-9_-]{1,64} \.fc-part-[A-Za-z0-9_-]{1,64}$/.test(value) ||
    /^#[A-Za-z0-9_-]{1,128}$/.test(value);
}

function cancelActiveWait(): void {
  if (activeCancel === null) {
    return;
  }
  activeCancel();
  activeCancel = null;
}

function postComplete(requestId: string): void {
  window.parent.postMessage({ type: "fcore.waitComplete", requestId }, "*");
}

function postError(requestId: string | null, reason: string): void {
  window.parent.postMessage({ type: "fcore.waitError", requestId, reason }, "*");
}
