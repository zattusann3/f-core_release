import { assert, assertEquals, assertRejects, assertThrows } from "jsr:@std/assert";
import { validateSayBackground } from "../src/say_background.ts";
import { parseScenario } from "../src/parser.ts";
import { createPluginContext, type RuntimeState } from "../src/context.ts";
import { execute as say } from "../src/plugins/say.ts";
import { restoreSayCommand } from "../src/say_restore.ts";
import { ScenarioSession } from "../src/session.ts";
import { BoxBackgroundAssets } from "../src/assets/box_backgrounds.ts";
import { decodeBoxImage, renderBoxBackground } from "../src/renderer/box_background.ts";
import type { RenderCommand } from "../src/types.ts";

const descriptor = { kind: "image" as const, src: "ui/message-frame-blue.png" };
const node = (
  id = "say",
  src = descriptor.src,
): Extract<RenderCommand, { type: "AppendNode" }> => ({
  type: "AppendNode",
  parentId: "fc-layer-message",
  nodeId: id,
  tag: "span",
  text: "東京都へ。",
  className: "fc-say-box-main",
  boxBackground: { kind: "image", src },
});
const parse = (attrs: string) =>
  parseScenario(
    `{{# label: start }}\n@say[normal,${attrs}] |東京都《とうきょうと》へ。\n普通。\n{{ end }}`,
  );

Deno.test("say background: strict authoring and plugin validation, no mutation on invalid input", () => {
  assertEquals(
    parse("boxImage=ui/message-frame-blue.png,box=main,interval=30").start[0].args?.boxBackground,
    descriptor,
  );
  for (
    const attrs of [
      "boxImage=x.png",
      "box=none,boxImage=x.png",
      "box=main,boxImage=x.svg",
      "box=fit,boxImage=x.png,boxImage=y.png",
      "box=main,boxImage=https://evil/x.png",
    ]
  ) assertThrows(() => parse(attrs));
  for (
    const value of [
      null,
      [],
      {},
      { ...descriptor, kind: "unknown" },
      { ...descriptor, extra: 1 },
      ...[
        "../x.png",
        "/x.png",
        "https://evil/x.png",
        "x.gif",
        "x.svg",
        'x.png"',
        "x\\x.png",
        "a/../x.png",
        "blob:null/a",
        "x.png\n",
      ].map((src) => ({ ...descriptor, src })),
    ]
  ) {
    assertThrows(() => validateSayBackground(value));
    const state: RuntimeState = { vars: {}, renderCommands: [] };
    const context = createPluginContext(state, {
      jumpTo: null,
      requestedNext: false,
      suspended: false,
    });
    assertThrows(() => say(context, { text: "bad", box: "main", boxBackground: value }));
    assertEquals(state, { vars: {}, renderCommands: [] });
  }
  assertThrows(() => validateSayBackground(descriptor, true));
  assertThrows(() =>
    validateSayBackground(
      { kind: "image", src: 'blob:null/a");background:url(https://evil)' },
      true,
    )
  );
});

Deno.test("say background: Context and saved-render boundaries reject wrong targets and raw URL slots", async () => {
  const state: RuntimeState = { vars: {}, renderCommands: [] };
  const ctx = createPluginContext(state, { jumpTo: null, requestedNext: false, suspended: false });
  ctx.ui.dispatch(node());
  for (
    const command of [
      { ...node(), parentId: "fc-layer-bg" },
      { ...node(), tag: "img" },
      { ...node(), className: "fc-say" },
      { ...node(), boxBackground: { kind: "image", src: "blob:null/a" } },
      {
        type: "UpdateCSSVars",
        nodeId: "say",
        cssVars: { "--fc-say-box-image": 'url("https://evil")' },
      },
    ]
  ) assertThrows(() => ctx.ui.dispatch(command as RenderCommand));
  const session = new ScenarioSession();
  try {
    await session.loadScenario({ start: [{ op: "say", args: { text: "x" } }] }, "start");
    const saved = JSON.parse(session.exportSaveData());
    for (
      const command of [
        { ...node(), boxBackground: { kind: "image", src: "https://evil/x.png" } },
        { ...node(), parentId: "fc-layer-mid" },
        { ...node(), cssVars: { "--fc-say-box-image": "url(x)" } },
      ]
    ) {
      assertThrows(() =>
        session.importSaveData(JSON.stringify({ ...saved, suspendedRenderCommands: [command] }))
      );
    }
    session.importSaveData(JSON.stringify({ ...saved, suspendedRenderCommands: [node()] }));
    assertEquals(session.getSuspendedRenderCommands()?.[0], node());
  } finally {
    session.close();
  }
});

Deno.test("say background: signed playback/save/load retains original descriptor and next line resets", async () => {
  const scenario = parse("box=main,boxImage=ui/message-frame-blue.png,interval=30");
  const session = new ScenarioSession();
  const restored = new ScenarioSession();
  try {
    await session.loadScenario(scenario, "start");
    const output = await session.step();
    assert(output?.[0].type === "AppendNode");
    assertEquals(output[0].boxBackground, descriptor);
    const save = session.exportSaveData();
    assert(!save.includes("blob:"));
    await restored.loadScenario(scenario, "start");
    restored.importSaveData(save);
    assertEquals(restoreSayCommand(restored.runtimeState.vars)?.boxBackground, descriptor);
    await restored.step();
    assertEquals(restored.runtimeState.vars.last_say_box_background, null);
    assertEquals(restoreSayCommand(restored.runtimeState.vars)?.boxBackground, undefined);
    assertEquals(
      restoreSayCommand({
        last_say: "x",
        last_say_box: "main",
        last_say_box_background: '{"kind":"image","src":"https://evil/x.png"}',
      })?.boxBackground,
      undefined,
    );
    assertEquals(
      restoreSayCommand({ last_say: "x", last_say_box_background: JSON.stringify(descriptor) })
        ?.boxBackground,
      undefined,
    );
  } finally {
    session.close();
    restored.close();
  }
});

Deno.test("background assets: commit/replace/clear/failure/discard preserve owners and raw save data", async () => {
  const failed: string[] = [];
  let changed = 0;
  const assets = new BoxBackgroundAssets(
    async (id) => {
      if (id === "missing.png") throw new Error("missing");
      return `blob:null/${id}`;
    },
    () => changed++,
    (id) => failed.push(id),
  );
  const input = node();
  const first = await assets.prepare([input]);
  assertEquals(assets.protectedIds(), [descriptor.src]);
  assertEquals(input.boxBackground, descriptor);
  first.commit();
  first.discard();
  assertEquals(assets.protectedIds(), [descriptor.src]);
  const abandoned = await assets.prepare([node("other", "other.png")]);
  assertEquals(new Set(assets.protectedIds()), new Set([descriptor.src, "other.png"]));
  abandoned.discard();
  abandoned.discard();
  assertEquals(assets.protectedIds(), [descriptor.src]);
  const fail = await assets.prepare([node("bad", "missing.png")]);
  assertEquals((fail.commands[0] as ReturnType<typeof node>).boxBackground, undefined);
  fail.commit();
  assertEquals(assets.protectedIds(), []);
  assertEquals(failed, ["missing.png"]);
  const again = await assets.prepare([node()]);
  again.commit();
  const clear = await assets.prepare([{ type: "ClearSubtree", targetId: "fc-layer-message" }]);
  clear.commit();
  assertEquals(assets.protectedIds(), []);
  assert(changed > 0);
});

Deno.test("background assets: stale async batch cannot overwrite a newer view or leak leases", async () => {
  let complete!: (url: string) => void;
  const assets = new BoxBackgroundAssets(
    (id) =>
      id === "slow.png"
        ? new Promise((r) => {
          complete = r;
        })
        : Promise.resolve("blob:null/fast"),
    () => {},
    () => {},
  );
  const slow = assets.prepare([node("slow", "slow.png")]);
  const fast = await assets.prepare([node("fast", "fast.png")]);
  fast.commit();
  complete("blob:null/slow");
  (await slow).discard();
  assertEquals(assets.protectedIds(), ["fast.png"]);
  assets.reset();
  assertEquals(assets.protectedIds(), []);
});

Deno.test("renderer background: decode bounds, fallback and stale results do not overwrite newer nodes", async () => {
  const old = Object.getOwnPropertyDescriptor(globalThis, "Image");
  const images: FakeImage[] = [];
  class FakeImage {
    naturalWidth = 2172;
    naturalHeight = 724;
    src = "";
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    constructor() {
      images.push(this);
    }
  }
  const classes = new Set<string>();
  const css = new Map<string, string>();
  const target = {
    isConnected: true,
    classList: {
      add: (...xs: string[]) => xs.forEach((x) => classes.add(x)),
      remove: (...xs: string[]) => xs.forEach((x) => classes.delete(x)),
    },
    style: {
      setProperty: (k: string, v: string) => css.set(k, v),
      removeProperty: (k: string) => css.delete(k),
    },
  } as unknown as HTMLElement;
  try {
    Object.defineProperty(globalThis, "Image", { configurable: true, value: FakeImage });
    const large = decodeBoxImage("blob:null/large");
    images.at(-1)!.naturalWidth = 4097;
    images.at(-1)!.onload!();
    await assertRejects(() => large);
    renderBoxBackground(target, { kind: "image", src: "blob:null/old" });
    const stale = images.at(-1)!;
    renderBoxBackground(target, { kind: "image", src: "blob:null/new" });
    images.at(-1)!.onload!();
    await Promise.resolve();
    assertEquals(css.get("--fc-say-box-image"), 'url("blob:null/new")');
    stale.onload!();
    await Promise.resolve();
    assertEquals(css.get("--fc-say-box-image"), 'url("blob:null/new")');
    renderBoxBackground(target);
    assertEquals(css.size, 0);
    assertEquals(classes.size, 0);
    renderBoxBackground(target, { kind: "image", src: "blob:null/broken" });
    images.at(-1)!.onerror!();
    await Promise.resolve();
    await Promise.resolve();
    assertEquals(classes.has("fc-say-box-image"), false);
    assertEquals(classes.has("fc-say-box-image-requested"), false);
    assertEquals(css.size, 0);
  } finally {
    if (old) Object.defineProperty(globalThis, "Image", old);
    else Reflect.deleteProperty(globalThis, "Image");
  }
});

Deno.test("background assets: shared image remains owned until all boxes clear or explicit release", async () => {
  const assets = new BoxBackgroundAssets(async () => "blob:null/shared", () => {}, () => {});
  const first = { ...node("a"), type: "UpsertNode" as const };
  const second = { ...node("b"), type: "UpsertNode" as const };
  const batch = await assets.prepare([first, second]);
  batch.commit();
  const remove = await assets.prepare([{ type: "RemoveNode", nodeId: "a" }]);
  remove.commit();
  assertEquals(assets.protectedIds(), [descriptor.src]);
  assets.release([descriptor.src]);
  assertEquals(assets.protectedIds(), []);
});

Deno.test("say background: shipped PNG and demo are available and connected", async () => {
  const image = await Deno.readFile("public/assets/ui/message-frame-blue.png");
  assertEquals([...image.slice(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  const header = new DataView(image.buffer, image.byteOffset, image.byteLength);
  assertEquals(header.getUint32(16), 2172);
  assertEquals(header.getUint32(20), 724);
  assertEquals(image[25], 6); // RGBA
  const scenario = parseScenario(await Deno.readTextFile("public/assets/demo_scenario.md"));
  assert(scenario.say_image_demo.some((command) => command.args?.boxBackground !== undefined));
  assert(
    scenario.start.some((command) =>
      command.op === "menu" && JSON.stringify(command.args).includes("say_image_demo")
    ),
  );
});
