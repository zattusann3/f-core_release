/// <reference lib="dom" />
import { nineSliceScale, resolveNineSlice, validateSayBackground } from "../say_background.ts";

/** Decode before styling, with a deadline and bounded dimensions. Shared by Host and Renderer. */
export function decodeBoxImage(url: string): Promise<{ width: number; height: number }> {
  validateSayBackground({ kind: "image", src: url }, true);
  return new Promise((resolve, reject) => {
    const image = new Image();
    const timer = setTimeout(() => finish(false), 5000);
    function finish(ok: boolean) {
      clearTimeout(timer);
      image.onload = null;
      image.onerror = null;
      const dimensions = { width: image.naturalWidth, height: image.naturalHeight };
      image.src = "";
      if (ok) resolve(dimensions);
      else reject(new Error("background image decode failed or exceeds limits"));
    }
    image.onload = () =>
      finish(
        image.naturalWidth > 0 && image.naturalHeight > 0 && image.naturalWidth <= 4096 &&
          image.naturalHeight <= 4096,
      );
    image.onerror = () => finish(false);
    image.src = url;
  });
}

const requests = new WeakMap<HTMLElement, object>();
const cleanups = new Map<HTMLElement, () => void>();
const nineProperties = ["image", "slice", "widths", "x", "y", "width", "height"];

/** Explicitly tear down observers even when a whole message subtree is removed. */
export function disposeBoxBackgroundsWithin(root: Element): void {
  for (const [node, cleanup] of cleanups) {
    if (node === root || root.contains(node)) {
      cleanup();
      cleanups.delete(node);
      requests.delete(node);
    }
  }
}

export function renderBoxBackground(node: HTMLElement, value?: unknown): void {
  if (value === undefined && !requests.has(node)) return;
  cleanups.get(node)?.();
  cleanups.delete(node);
  const token = {};
  requests.set(node, token);
  node.classList.remove(
    "fc-say-box-image",
    "fc-say-box-image-requested",
    "fc-say-box-nine-requested",
    "fc-say-box-nine-thirds",
    "fc-say-box-nine",
  );
  for (const name of nineProperties) node.style.removeProperty(`--fc-say-nine-${name}`);
  node.style.removeProperty("--fc-say-box-image");
  if (value === undefined) {
    requests.delete(node);
    return;
  }
  const background = validateSayBackground(value, true);
  const requestedClass = background.kind === "image"
    ? "fc-say-box-image-requested"
    : "fc-say-box-nine-requested";
  node.classList.add(requestedClass);
  if (background.kind === "nineSlice" && background.slice === undefined) {
    node.classList.add("fc-say-box-nine-thirds");
  }
  // Track pending requests as well, so removal invalidates a pending decode.
  cleanups.set(node, () => {});
  void decodeBoxImage(background.src).then((dimensions) => {
    if (requests.get(node) !== token || !node.isConnected) return;
    if (background.kind === "nineSlice") {
      const slice = resolveNineSlice(background, dimensions.width, dimensions.height);
      const sides = [slice.top, slice.right, slice.bottom, slice.left];
      node.style.setProperty("--fc-say-nine-image", `url("${background.src}")`);
      node.style.setProperty("--fc-say-nine-slice", sides.join(" "));
      let active = true;
      const update = () => {
        if (!active || !node.isConnected) return;
        const width = node.clientWidth, height = node.clientHeight;
        const scale = nineSliceScale(slice, background.scale ?? 1, width, height);
        node.classList.toggle("fc-say-box-nine", scale !== null);
        if (scale === null) return;
        node.style.setProperty(
          "--fc-say-nine-widths",
          sides.map((v) => `${v * scale}px`).join(" "),
        );
        node.style.setProperty("--fc-say-nine-width", `${width}px`);
        node.style.setProperty("--fc-say-nine-height", `${height}px`);
        node.style.setProperty("--fc-say-nine-x", `${node.scrollLeft}px`);
        node.style.setProperty("--fc-say-nine-y", `${node.scrollTop}px`);
      };
      const observer = new ResizeObserver(update);
      observer.observe(node);
      node.addEventListener("scroll", update, { passive: true });
      cleanups.set(node, () => {
        active = false;
        observer.disconnect();
        node.removeEventListener("scroll", update);
      });
      update();
      return;
    }
    // URL is Host-created and restricted to a quote/backslash-free blob URL grammar.
    node.style.setProperty("--fc-say-box-image", `url("${background.src}")`);
    node.classList.add("fc-say-box-image");
  }).catch(() => {
    if (requests.get(node) !== token) return;
    cleanups.get(node)?.();
    cleanups.delete(node);
    node.classList.remove(requestedClass, "fc-say-box-nine", "fc-say-box-nine-thirds");
    console.warn("[f-core] box background unavailable; using CSS frame");
  });
}
