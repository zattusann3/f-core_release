import { assert, assertEquals, assertThrows } from "jsr:@std/assert";
import { nineSliceScale, resolveNineSlice, validateSayBackground } from "../src/say_background.ts";
import { parseScenario } from "../src/parser.ts";
import { execute as say } from "../src/plugins/say.ts";
import { createPluginContext, type RuntimeState } from "../src/context.ts";
import { ScenarioSession } from "../src/session.ts";
import { restoreSayCommand } from "../src/say_restore.ts";
import { BoxBackgroundAssets } from "../src/assets/box_backgrounds.ts";
import {
  disposeBoxBackgroundsWithin,
  renderBoxBackground,
} from "../src/renderer/box_background.ts";
import type { RenderCommand } from "../src/types.ts";

const background = {
  kind: "nineSlice" as const,
  src: "ui/message-frame-nine.png",
  slice: { top: 180, right: 100, bottom: 180, left: 470 },
  scale: 0.5,
};
const parse = (attrs: string) =>
  parseScenario(
    `{{# label: start }}\n@say[normal,${attrs}] |東京都《とうきょうと》へ。\n次。\n{{ end }}`,
  );
const command = {
  type: "AppendNode" as const,
  parentId: "fc-layer-message",
  nodeId: "nine",
  tag: "span" as const,
  text: "本文",
  className: "fc-say-box-main",
  boxBackground: background,
};

Deno.test("nine-slice: authoring order, exact descriptor, conflicting attributes and numeric validation", () => {
  assertEquals(
    parse("boxScale=0.5,boxSlice=180:100:180:470,boxNineSlice=ui/message-frame-nine.png,box=main")
      .start[0].args?.boxBackground,
    background,
  );
  assertEquals(parse("box=fit,boxNineSlice=x.png").start[0].args?.boxBackground, {
    kind: "nineSlice",
    src: "x.png",
  });
  for (
    const attrs of [
      "box=main,boxSlice=1:2:3:4",
      "box=main,boxScale=1",
      "box=main,boxImage=x.png,boxNineSlice=y.png",
      "box=none,boxNineSlice=x.png",
      "box=main,boxNineSlice=x.png,boxSlice=0:1:2:3",
      "box=main,boxNineSlice=x.png,boxScale=0.49",
      "box=main,boxNineSlice=x.png,boxScale=5",
      "box=main,boxNineSlice=x.png,boxSlice=1:2:3",
      "box=main,boxNineSlice=x.png,boxScale=1,boxScale=1",
    ]
  ) assertThrows(() => parse(attrs));
  const bad = [
    { ...background, scale: NaN },
    { ...background, scale: Infinity },
    { ...background, scale: null },
    { ...background, scale: undefined },
    { ...background, extra: true },
    { ...background, slice: null },
    { ...background, slice: { ...background.slice, left: 1.5 } },
    { ...background, slice: { ...background.slice, extra: 1 } },
    { ...background, src: "https://evil/x.png" },
  ];
  for (const value of bad) {
    assertThrows(() => validateSayBackground(value));
    const state: RuntimeState = { vars: {}, renderCommands: [] };
    const ctx = createPluginContext(state, {
      jumpTo: null,
      requestedNext: false,
      suspended: false,
    });
    assertThrows(() => say(ctx, { text: "bad", box: "main", boxBackground: value }));
    assertEquals(state, { vars: {}, renderCommands: [] });
  }
});

Deno.test("nine-slice: source dimensions, empty center, shared fractional scale and CSS fallback", () => {
  assertEquals(resolveNineSlice({ kind: "nineSlice", src: "x.png" }, 1254, 1254), {
    top: 418,
    right: 418,
    bottom: 418,
    left: 418,
  });
  assertThrows(() => resolveNineSlice({ kind: "nineSlice", src: "x.png" }, 1253, 1254));
  const thirds = resolveNineSlice({ kind: "nineSlice", src: "x.png" }, 1254, 1254);
  assertEquals(nineSliceScale(thirds, 1, 960, 288), null);
  assertEquals(nineSliceScale(thirds, 1, 960, 418), null);
  assertEquals(nineSliceScale(thirds, 1, 960, 419), 0.5);
  assertEquals(nineSliceScale(thirds, 1, 419, 419), 0.5);
  assertEquals(nineSliceScale(thirds, 1, 418, 419), null);

  assertEquals(resolveNineSlice(background, 1253, 1253), background.slice);
  assertThrows(() => resolveNineSlice(background, 570, 1254));
  assertThrows(() => resolveNineSlice(background, 1254, 360));
  assertThrows(() => resolveNineSlice(background, 4097, 1254));
  assertEquals(nineSliceScale(background.slice, 1, 571, 361), 1);
  assertEquals(nineSliceScale(background.slice, 1, 286, 181), 0.5);
  assertEquals(nineSliceScale(background.slice, 1, 285.9, 181), null);
  assertEquals(nineSliceScale(background.slice, 1, 0, 181), null);
  assertEquals(nineSliceScale(background.slice, 1, 400, 1000), 399 / 570);
});

Deno.test("nine-slice: signed playback/save/load and suspended commands preserve descriptor, never runtime geometry", async () => {
  const scenario = parse(
    "box=main,boxNineSlice=ui/message-frame-nine.png,boxSlice=180:100:180:470,boxScale=0.5,interval=30",
  );
  const session = new ScenarioSession(), restored = new ScenarioSession();
  try {
    await session.loadScenario(scenario, "start");
    const output = await session.step();
    assertEquals((output?.[0] as typeof command).boxBackground, background);
    const save = session.exportSaveData();
    assert(!save.includes("blob:") && !save.includes("--fc-say-nine"));
    await restored.loadScenario(scenario, "start");
    restored.importSaveData(save);
    assertEquals(restoreSayCommand(restored.runtimeState.vars)?.boxBackground, background);
    const data = JSON.parse(save);
    restored.importSaveData(JSON.stringify({ ...data, suspendedRenderCommands: [command] }));
    assertEquals(restored.getSuspendedRenderCommands()?.[0], command);
    assertThrows(() =>
      restored.importSaveData(
        JSON.stringify({
          ...data,
          suspendedRenderCommands: [{ ...command, boxBackground: { ...background, scale: 0 } }],
        }),
      )
    );
    assertThrows(() =>
      restored.importSaveData(
        JSON.stringify({
          ...data,
          suspendedRenderCommands: [{ ...command, cssVars: { "--fc-say-nine-widths": "0" } }],
        }),
      )
    );
    session.runtimeState.vars.last_say_box_background = '{"kind":"nineSlice","src":"../x.png"}';
    assertEquals(restoreSayCommand(session.runtimeState.vars)?.boxBackground, undefined);
    await session.step();
    assertEquals(session.runtimeState.vars.last_say_box_background, null);
  } finally {
    session.close();
    restored.close();
  }
});

Deno.test("nine-slice: Context reserves all generated CSS slots", () => {
  const state: RuntimeState = { vars: {}, renderCommands: [] };
  const ctx = createPluginContext(state, { jumpTo: null, requestedNext: false, suspended: false });
  ctx.ui.dispatch(command);
  for (const key of ["image", "slice", "widths", "x", "y", "width", "height"]) {
    assertThrows(() =>
      ctx.ui.dispatch({
        type: "UpdateCSSVars",
        nodeId: "nine",
        cssVars: { [`--fc-say-nine-${key}`]: "bad" },
      })
    );
  }
});

Deno.test("nine-slice: Host checks source geometry, retains descriptor, and cleans failed leases", async () => {
  const failed: string[] = [];
  const assets = new BoxBackgroundAssets(
    async (src) => ({ url: "blob:null/nine", width: src === "bad.png" ? 500 : 1254, height: 1254 }),
    () => {},
    (id) => failed.push(id),
  );
  const batch = await assets.prepare([command]);
  assertEquals((batch.commands[0] as typeof command).boxBackground, {
    ...background,
    src: "blob:null/nine",
  });
  assertEquals(command.boxBackground, background);
  batch.commit();
  assertEquals(assets.protectedIds(), [background.src]);
  const bad = await assets.prepare([{
    ...command,
    boxBackground: { ...background, src: "bad.png" },
  }]);
  assertEquals((bad.commands[0] as typeof command).boxBackground, undefined);
  bad.commit();
  assertEquals(assets.protectedIds(), []);
  assertEquals(failed, ["bad.png"]);
});

Deno.test("nine-slice: resize/scroll, common widths, fallback recovery, removal and pending decode cleanup", async () => {
  const oldImage = Object.getOwnPropertyDescriptor(globalThis, "Image");
  const oldObserver = Object.getOwnPropertyDescriptor(globalThis, "ResizeObserver");
  const images: FakeImage[] = [], observers: FakeObserver[] = [];
  class FakeImage {
    naturalWidth = 1254;
    naturalHeight = 1254;
    src = "";
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    constructor() {
      images.push(this);
    }
  }
  class FakeObserver {
    disconnected = false;
    constructor(readonly callback: () => void) {
      observers.push(this);
    }
    observe() {}
    disconnect() {
      this.disconnected = true;
    }
  }
  const css = new Map<string, string>(),
    classes = new Set<string>(),
    events = new Map<string, () => void>();
  const target = {
    isConnected: true,
    clientWidth: 571,
    clientHeight: 361,
    scrollTop: 0,
    scrollLeft: 0,
    classList: {
      add: (...xs: string[]) => xs.forEach((x) => classes.add(x)),
      remove: (...xs: string[]) => xs.forEach((x) => classes.delete(x)),
      toggle: (x: string, on: boolean) => on ? classes.add(x) : classes.delete(x),
    },
    style: {
      setProperty: (k: string, v: string) => css.set(k, v),
      removeProperty: (k: string) => css.delete(k),
    },
    addEventListener: (k: string, f: () => void) => events.set(k, f),
    removeEventListener: (k: string) => events.delete(k),
    contains: () => false,
  };
  const node = target as unknown as HTMLElement;
  try {
    Object.defineProperty(globalThis, "Image", { configurable: true, value: FakeImage });
    Object.defineProperty(globalThis, "ResizeObserver", {
      configurable: true,
      value: FakeObserver,
    });
    renderBoxBackground(node, { ...background, src: "blob:null/nine", scale: 1 });
    images.at(-1)!.onload!();
    await Promise.resolve();
    assertEquals(css.get("--fc-say-nine-widths"), "180px 100px 180px 470px");
    assert(classes.has("fc-say-box-nine"));
    target.clientWidth = 286;
    target.clientHeight = 181;
    observers[0].callback();
    assertEquals(css.get("--fc-say-nine-widths"), "90px 50px 90px 235px");
    target.clientWidth = 285;
    observers[0].callback();
    assert(!classes.has("fc-say-box-nine"));
    target.clientWidth = 571;
    target.clientHeight = 361;
    observers[0].callback();
    assert(classes.has("fc-say-box-nine"));
    target.scrollTop = 100;
    events.get("scroll")!();
    assertEquals(css.get("--fc-say-nine-y"), "100px");
    renderBoxBackground(node);
    assert(observers[0].disconnected);
    assertEquals(events.size, 0);
    assertEquals(css.size, 0);
    renderBoxBackground(node, { ...background, src: "blob:null/pending" });
    disposeBoxBackgroundsWithin(node);
    images.at(-1)!.onload!();
    await Promise.resolve();
    assertEquals(observers.length, 1);
    renderBoxBackground(node, { ...background, src: "blob:null/new" });
    images.at(-1)!.onload!();
    await Promise.resolve();
    disposeBoxBackgroundsWithin(node);
    assert(observers.at(-1)!.disconnected);
    assertEquals(events.size, 0);
  } finally {
    disposeBoxBackgroundsWithin(node);
    if (oldImage) Object.defineProperty(globalThis, "Image", oldImage);
    else Reflect.deleteProperty(globalThis, "Image");
    if (oldObserver) Object.defineProperty(globalThis, "ResizeObserver", oldObserver);
    else Reflect.deleteProperty(globalThis, "ResizeObserver");
  }
});

Deno.test("nine-slice: bundled transparent source and reachable demo", async () => {
  const bytes = await Deno.readFile("public/assets/ui/message-frame-nine.png");
  const header = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  assertEquals(header.getUint32(16), 1254);
  assertEquals(header.getUint32(20), 1254);
  assertEquals(bytes[25], 6);
  const scenario = parseScenario(await Deno.readTextFile("public/assets/demo_scenario.md"));
  assert(
    scenario.say_nine_demo.some((c) =>
      (c.args?.boxBackground as { kind: string })?.kind === "nineSlice"
    ),
  );
  assert(
    scenario.start.some((c) => c.op === "menu" && JSON.stringify(c.args).includes("say_nine_demo")),
  );
});
