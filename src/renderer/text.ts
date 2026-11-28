/// <reference lib="dom" />
import { validateTextSegments } from "../text_segments.ts";
import type { TextSegment } from "../types.ts";
import { type TextReveal, validateTextReveal } from "../text_reveal.ts";
import { planReveal, textRevealController } from "./reveal.ts";

/** Safe full layout plus bounded visual units; accessible content is provided once in full. */
export function renderRevealingText(
  node: HTMLElement,
  text: string,
  segments: TextSegment[] | undefined,
  reveal: TextReveal,
): void {
  const { intervalMs, effect } = validateTextReveal(reveal);
  node.classList.remove("fc-text-effect-fade");
  node.style.removeProperty("--fc-text-effect-duration");
  if (segments !== undefined) validateTextSegments(segments, text);
  const reduceMotion = typeof matchMedia === "function" &&
    matchMedia("(prefers-reduced-motion: reduce)").matches;
  const plan = intervalMs > 0 && !reduceMotion ? planReveal(text, segments) : null;
  if (!plan || plan.length === 0) {
    renderTextContent(node, text, segments);
    return;
  }
  if (effect) {
    node.classList.add("fc-text-effect-fade");
    node.style.setProperty("--fc-text-effect-duration", `${effect.durationMs}ms`);
  }
  const doc = node.ownerDocument;
  const visual = doc.createElement("span");
  visual.setAttribute("aria-hidden", "true");
  const units: HTMLElement[] = [];
  for (const unit of plan) {
    let element: HTMLElement;
    if (unit.ruby !== undefined) {
      const holder = doc.createElement("span");
      renderTextContent(holder, unit.text, [{ text: unit.text, ruby: unit.ruby }]);
      element = holder.firstElementChild as HTMLElement;
    } else {
      element = doc.createElement("span");
      element.textContent = unit.text;
    }
    element.classList.add("fc-text-unit", "fc-text-unit-pending");
    visual.append(element);
    units.push(element);
  }
  const accessible = doc.createElement("span");
  accessible.className = "fc-text-accessible";
  renderTextContent(accessible, text, segments);
  node.replaceChildren(visual, accessible);
  if (segments !== undefined) node.classList.add("fc-rich-text");
  else node.classList.remove("fc-rich-text");
  textRevealController.start(
    node,
    units,
    plan.map((unit) => unit.weight),
    intervalMs,
    effect?.durationMs ?? 0,
  );
}

/** Build text nodes only: scenario text never passes through an HTML parser. */
export function renderTextContent(node: HTMLElement, text: string, segments?: TextSegment[]): void {
  node.classList.remove("fc-text-effect-fade");
  node.style.removeProperty("--fc-text-effect-duration");
  if (segments === undefined) {
    node.textContent = text;
    node.classList.remove("fc-rich-text");
    return;
  }
  const validated = validateTextSegments(segments, text);
  const document = node.ownerDocument;
  const fragment = document.createDocumentFragment();
  for (const segment of validated) {
    if (segment.ruby === undefined) {
      fragment.appendChild(document.createTextNode(segment.text));
      continue;
    }
    const ruby = document.createElement("ruby");
    ruby.className = "fc-ruby";
    ruby.appendChild(document.createTextNode(segment.text));
    const open = document.createElement("rp");
    open.textContent = "(";
    const reading = document.createElement("rt");
    reading.className = "fc-ruby-reading";
    reading.textContent = segment.ruby;
    const close = document.createElement("rp");
    close.textContent = ")";
    ruby.append(open, reading, close);
    fragment.appendChild(ruby);
  }
  node.replaceChildren(fragment);
  node.classList.add("fc-rich-text");
}
