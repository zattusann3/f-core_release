/// <reference lib="dom" />
import type { TextSegment } from "../types.ts";

export interface RevealUnit extends TextSegment {
  weight: number;
}

/** Return null rather than splitting Unicode incorrectly or creating unbounded DOM. */
export function planReveal(text: string, segments?: TextSegment[]): RevealUnit[] | null {
  if (typeof Intl.Segmenter !== "function") return null;
  const segmenter = new Intl.Segmenter("ja", { granularity: "grapheme" });
  const units: RevealUnit[] = [];
  for (const segment of segments ?? [{ text }]) {
    if (segment.ruby !== undefined) {
      let weight = 0;
      for (const _ of segmenter.segment(segment.text)) weight++;
      units.push({ ...segment, weight });
    } else {
      for (const item of segmenter.segment(segment.text)) {
        units.push({ text: item.segment, weight: 1 });
        if (units.length > 2048) return null;
      }
    }
    if (units.length > 2048) return null;
  }
  return units;
}

export interface RevealClock {
  now(): number;
  request(callback: FrameRequestCallback): number;
  cancel(id: number): void;
}

const browserClock: RevealClock = {
  now: () => performance.now(),
  request: (callback) => requestAnimationFrame(callback),
  cancel: (id) => cancelAnimationFrame(id),
};

/** Renderer-local presentation only. No scenario state, messages or Worker loops. */
export class TextRevealController {
  private active: {
    node: HTMLElement;
    units: HTMLElement[];
    deadlines: number[];
    index: number;
    started: number;
    effectDurationMs: number;
    effectEndsAt: number;
  } | null = null;
  private frame: number | null = null;

  constructor(private clock: RevealClock = browserClock) {}

  start(
    node: HTMLElement,
    units: HTMLElement[],
    weights: number[],
    intervalMs: number,
    effectDurationMs = 0,
  ): void {
    this.finish();
    let elapsed = 0;
    const deadlines = weights.map((weight) => elapsed += weight * intervalMs);
    this.active = {
      node,
      units,
      deadlines,
      index: 0,
      started: this.clock.now(),
      effectDurationMs,
      effectEndsAt: 0,
    };
    node.classList.add("fc-text-revealing");
    this.frame = this.clock.request(() => this.tick());
  }

  finish(): boolean {
    const active = this.active;
    if (!active) return false;
    if (!active.node.isConnected) {
      this.cancel();
      return false;
    }
    const wasPending = active.index < active.units.length || this.clock.now() < active.effectEndsAt;
    this.complete();
    return wasPending;
  }

  /** Natural completion and forced completion share the same stable final paint state. */
  private complete(): void {
    const active = this.active;
    if (!active) return;
    for (; active.index < active.units.length; active.index++) {
      this.show(active.units[active.index]);
    }
    active.node.classList.remove("fc-text-revealing");
    active.node.classList.add("fc-text-complete");
    this.cancel();
  }

  cancelWithin(root: Element): void {
    if (this.active && (root === this.active.node || root.contains(this.active.node))) {
      this.cancel();
    }
  }

  cancel(): void {
    if (this.frame !== null) this.clock.cancel(this.frame);
    this.frame = null;
    this.active?.node.classList.remove("fc-text-revealing");
    this.active = null;
  }

  private show(unit: HTMLElement): void {
    unit.classList.remove("fc-text-unit-pending");
    unit.classList.add("fc-text-unit-visible");
  }

  private tick(): void {
    this.frame = null;
    const active = this.active;
    if (!active) return;
    if (!active.node.isConnected) {
      this.cancel();
      return;
    }
    const now = this.clock.now();
    const elapsed = now - active.started;
    while (active.index < active.units.length && elapsed >= active.deadlines[active.index]) {
      this.show(active.units[active.index++]);
      active.effectEndsAt = now + active.effectDurationMs;
    }
    if (active.index === active.units.length && now >= active.effectEndsAt) {
      this.complete();
    } else {
      this.frame = this.clock.request(() => this.tick());
    }
  }
}

export const textRevealController = new TextRevealController();
