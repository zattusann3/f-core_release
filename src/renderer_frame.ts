import { applyInputState, rendererInputEpoch } from "./input_epoch.ts";
import { ScrollInputGuard } from "./renderer/scroll_input.ts";
import { applyRenderCommands } from "./renderer.ts";
import { dispatchRendererSystemEnvelopes } from "./system/renderer_wait_dispatcher.ts";
import { isViewId, RendererAdvanceGate } from "./advance_protocol.ts";
import { withoutTextReveal } from "./text_reveal.ts";
import { textRevealController } from "./renderer/reveal.ts";

const advanceGate = new RendererAdvanceGate();
const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
motionPreference.addEventListener("change", () => {
  if (motionPreference.matches) textRevealController.finish();
});
window.addEventListener("pagehide", () => textRevealController.cancel());

console.debug("[iframe] renderer_frame.ts loaded and event listeners attached.");

window.addEventListener("message", (event) => {
  if (event.source !== window.parent) return;
  const data = event.data;
  if (applyInputState(data)) return;
  if (data?.type === "fcore.resetView" && Object.keys(data).length === 1) {
    advanceGate.setView(null);
    textRevealController.finish();
    dispatchRendererSystemEnvelopes([{ namespace: "system", action: "clear_wait", payload: {} }]);
    return;
  }
  const reply = advanceGate.reply(data, () => textRevealController.finish());
  if (reply) {
    window.parent.postMessage(reply, "*");
    return;
  }
  if (!isRenderMessage(data)) return;
  if (data.viewId !== undefined && !isViewId(data.viewId)) return;
  advanceGate.setView(null);
  textRevealController.finish();
  applyRenderCommands(
    data.viewId === undefined ? withoutTextReveal(data.renderCommands) : data.renderCommands,
  );
  advanceGate.setView(data.viewId ?? null);
  dispatchRendererSystemEnvelopes(data.systemEnvelopes ?? []);
});

const scrollInput = new ScrollInputGuard();
window.addEventListener("blur", () => scrollInput.cancel());
window.addEventListener("pointerdown", (event) => {
  scrollInput.cancel();
  if (!(event.target instanceof Element)) return;
  const box = event.target.closest<HTMLElement>(
    ".fc-say-box-main, .fc-say-box-fit.fc-say-box-nine-requested",
  );
  if (!box || box.scrollHeight <= box.clientHeight) return;
  const rect = box.getBoundingClientRect();
  const left = rect.left + box.clientLeft;
  const onScrollbar = event.clientX < left || event.clientX >= left + box.clientWidth;
  scrollInput.begin(event.pointerId, event.clientX, event.clientY, onScrollbar);
}, { capture: true });
window.addEventListener("pointermove", (event) => {
  scrollInput.move(event.pointerId, event.clientX, event.clientY);
}, { capture: true });
for (const type of ["pointerup", "pointercancel"] as const) {
  window.addEventListener(type, (event) => scrollInput.end(event.pointerId), { capture: true });
}
window.addEventListener("scroll", (event) => {
  if (
    event.target instanceof Element &&
    event.target.matches(".fc-say-box-main, .fc-say-box-fit.fc-say-box-nine-requested")
  ) {
    scrollInput.scrolled();
  }
}, { capture: true });

window.addEventListener("click", (event) => {
  console.debug("[iframe] window clicked", event.target);
  if (event.defaultPrevented || !scrollInput.allowsClick()) return;
  if (event.button !== 0) return;
  if (!(event.target instanceof Element)) return;
  if (event.target.closest("button")) return;

  const inputEpoch = rendererInputEpoch();
  if (inputEpoch === null) return;
  window.parent.postMessage({ type: "fcore.step", viewId: advanceGate.viewId, inputEpoch }, "*");
}, { capture: true });

window.addEventListener("contextmenu", (event) => {
  console.debug("[iframe] window right-clicked", event.target);
  event.preventDefault();
  window.parent.postMessage({ type: "fcore.toggleSystemMenu", source: "contextMenu" }, "*");
}, { capture: true });

window.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  event.preventDefault();
  event.stopPropagation();
  if (!event.repeat) {
    window.parent.postMessage({ type: "fcore.toggleSystemMenu", source: "escape" }, "*");
  }
});

window.parent.postMessage({ type: "RendererReady" }, "*");

function isRenderMessage(
  value: unknown,
): value is {
  type: "fcore.renderCommands";
  viewId?: string;
  renderCommands: { type: string }[];
  systemEnvelopes?: unknown[];
} {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  if (record["type"] !== "fcore.renderCommands") return false;
  if (!Array.isArray(record["renderCommands"])) return false;
  return record["systemEnvelopes"] === undefined || Array.isArray(record["systemEnvelopes"]);
}
