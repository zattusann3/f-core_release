import { assertEquals, assertThrows } from "jsr:@std/assert";
import { renderRevealingText, renderTextContent } from "../src/renderer/text.ts";
import { textRevealController } from "../src/renderer/reveal.ts";
import { applyRenderCommands } from "../src/renderer.ts";

// A recording DOM surface tests which nodes the renderer creates, without browser automation.
class RecordingNode {
  children: RecordingNode[] = [];
  className = "";
  classes = new Set<string>();
  attributes = new Map<string, string>();
  css = new Map<string, string>();
  style = {
    setProperty: (key: string, value: string) => this.css.set(key, value),
    removeProperty: (key: string) => this.css.delete(key),
  };
  isConnected = true;
  get firstElementChild(): RecordingNode | null {
    return this.children.find((child) => !child.tag.startsWith("#")) ?? null;
  }
  setAttribute(key: string, value: string) {
    this.attributes.set(key, value);
  }
  contains(node: RecordingNode): boolean {
    return node === this || this.children.some((child) => child.contains(node));
  }
  classList = {
    add: (...names: string[]) => names.forEach((name) => this.classes.add(name)),
    remove: (...names: string[]) => names.forEach((name) => this.classes.delete(name)),
  };
  ownerDocument = {
    createElement: (tag: string) => new RecordingNode(tag),
    createTextNode: (text: string) => {
      const node = new RecordingNode("#text");
      node.textContent = text;
      return node;
    },
    createDocumentFragment: () => new RecordingNode("#fragment"),
  };
  private value = "";
  constructor(public tag: string) {}
  get textContent(): string {
    return this.value + this.children.map((child) => child.textContent).join("");
  }
  set textContent(value: string) {
    this.value = value;
    this.children = [];
  }
  appendChild(node: RecordingNode): void {
    this.children.push(...(node.tag === "#fragment" ? node.children : [node]));
  }
  append(...nodes: RecordingNode[]): void {
    for (const node of nodes) this.appendChild(node);
  }
  replaceChildren(...nodes: RecordingNode[]): void {
    this.value = "";
    this.children = [];
    this.append(...nodes);
  }
}

Deno.test("renderer text: builds literal text and ruby/rt/rp nodes; plain update removes old ruby", () => {
  const node = new RecordingNode("span");
  const base = "<img src=x onerror=alert(1)>";
  const reading = "</rt><script>alert(1)</script>";
  renderTextContent(node as unknown as HTMLElement, `前${base}後`, [
    { text: "前" },
    { text: base, ruby: reading },
    { text: "後" },
  ]);
  assertEquals(node.children.map((child) => child.tag), ["#text", "ruby", "#text"]);
  const ruby = node.children[1];
  assertEquals(ruby.children.map((child) => child.tag), ["#text", "rp", "rt", "rp"]);
  assertEquals(ruby.children[0].textContent, base);
  assertEquals(ruby.children[2].textContent, reading);
  assertEquals(ruby.children[2].children, []);
  assertEquals(node.classes.has("fc-rich-text"), true);
  renderTextContent(node as unknown as HTMLElement, "次の台詞");
  assertEquals(node.textContent, "次の台詞");
  assertEquals(node.children, []);
  assertEquals(node.classes.has("fc-rich-text"), false);
});

Deno.test("renderer text: rejects mismatched structured text before changing the node", () => {
  const node = new RecordingNode("span");
  node.textContent = "original";
  assertThrows(() =>
    renderTextContent(node as unknown as HTMLElement, "different", [{ text: "x", ruby: "y" }])
  );
  assertEquals(node.textContent, "original");
});

Deno.test("renderer reveal: literal DOM, single accessible full text, clear cancels, and fallback is complete", () => {
  const descriptors = new Map<string, PropertyDescriptor | undefined>();
  const set = (key: string, value: unknown) => {
    if (!descriptors.has(key)) {
      descriptors.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    }
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  };
  const frames = new Map<number, FrameRequestCallback>();
  let serial = 0;
  const node = new RecordingNode("span");
  const doc = { getElementById: () => node };
  const segmenterDescriptor = Object.getOwnPropertyDescriptor(Intl, "Segmenter")!;
  try {
    set("requestAnimationFrame", (callback: FrameRequestCallback) => {
      frames.set(++serial, callback);
      return serial;
    });
    set("cancelAnimationFrame", (id: number) => frames.delete(id));
    set("matchMedia", () => ({ matches: false }));
    set("document", doc);
    renderRevealingText(node as unknown as HTMLElement, "東京都<script>", [{
      text: "東京都",
      ruby: "とうきょうと",
    }, { text: "<script>" }], { intervalMs: 30, effect: { kind: "fade", durationMs: 200 } });
    assertEquals(node.classes.has("fc-text-effect-fade"), true);
    assertEquals(node.css.get("--fc-text-effect-duration"), "200ms");
    assertEquals(node.children.length, 2);
    assertEquals(node.children[0].attributes.get("aria-hidden"), "true");
    assertEquals(node.children[0].children[0].tag, "ruby");
    assertEquals(node.children[0].children[1].textContent, "<");
    assertEquals(node.children[1].textContent, "東京都(とうきょうと)<script>");
    assertEquals(
      node.children[0].children.every((child) => child.classes.has("fc-text-unit-pending")),
      true,
    );
    assertEquals(frames.size, 1);
    applyRenderCommands([{ type: "ClearSubtree", targetId: "fc-layer-message" }]);
    assertEquals(frames.size, 0);
    assertEquals(textRevealController.finish(), false);
    assertEquals(node.children.length, 0);

    set("matchMedia", () => ({ matches: true }));
    renderRevealingText(node as unknown as HTMLElement, "instant", undefined, {
      intervalMs: 30,
      effect: { kind: "fade", durationMs: 200 },
    });
    assertEquals(node.classes.has("fc-text-effect-fade"), false);
    assertEquals(node.css.size, 0);
    assertEquals(node.textContent, "instant");
    assertEquals(frames.size, 0);
    set("matchMedia", () => ({ matches: false }));
    renderRevealingText(node as unknown as HTMLElement, "zero", undefined, { intervalMs: 0 });
    assertEquals(node.textContent, "zero");
    renderRevealingText(node as unknown as HTMLElement, "a".repeat(2049), undefined, {
      intervalMs: 1,
      effect: { kind: "fade", durationMs: 200 },
    });
    assertEquals(node.classes.has("fc-text-effect-fade"), false);
    assertEquals(node.textContent, "a".repeat(2049));
    assertEquals(frames.size, 0);
    Object.defineProperty(Intl, "Segmenter", { configurable: true, value: undefined });
    renderRevealingText(node as unknown as HTMLElement, "か\u3099", undefined, {
      intervalMs: 30,
      effect: { kind: "fade", durationMs: 200 },
    });
    assertEquals(node.classes.has("fc-text-effect-fade"), false);
    assertEquals(node.textContent, "か\u3099");
    assertEquals(frames.size, 0);
  } finally {
    textRevealController.cancel();
    Object.defineProperty(Intl, "Segmenter", segmenterDescriptor);
    for (const [key, descriptor] of descriptors) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
});

Deno.test("renderer boxes: per-node presets coexist and updating one keeps its sibling", () => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, "document");
  const parent = new RecordingNode("div");
  const main = Object.assign(new RecordingNode("span"), { parentElement: parent, tagName: "SPAN" });
  const fit = Object.assign(new RecordingNode("span"), { parentElement: parent, tagName: "SPAN" });
  parent.append(main, fit);
  const nodes = new Map([["test-parent", parent], ["test-main", main], ["test-fit", fit]]);
  try {
    Object.defineProperty(globalThis, "document", {
      configurable: true,
      value: { getElementById: (id: string) => nodes.get(id) },
    });
    applyRenderCommands([
      {
        type: "UpsertNode",
        parentId: "test-parent",
        nodeId: "test-main",
        tag: "span",
        text: "main",
        className: "fc-say-box-main",
      },
      {
        type: "UpsertNode",
        parentId: "test-parent",
        nodeId: "test-fit",
        tag: "span",
        text: "small",
        className: "fc-say-box-fit",
      },
    ]);
    assertEquals(parent.children.length, 2);
    assertEquals(main.className, "fc-say-box-main");
    assertEquals(fit.className, "fc-say-box-fit");
    applyRenderCommands([{
      type: "UpsertNode",
      parentId: "test-parent",
      nodeId: "test-main",
      tag: "span",
      text: "updated",
      className: "fc-say-box-main",
    }]);
    assertEquals(main.textContent, "updated");
    assertEquals(fit.textContent, "small");
    assertEquals(fit.className, "fc-say-box-fit");
  } finally {
    if (descriptor) Object.defineProperty(globalThis, "document", descriptor);
    else Reflect.deleteProperty(globalThis, "document");
  }
});
