import { assertEquals, assertThrows } from "jsr:@std/assert";
import { parseScenario } from "../src/parser.ts";
import { createPluginContext, type RuntimeState } from "../src/context.ts";
import { execute as say } from "../src/plugins/say.ts";
import { validateTextReveal, withoutTextReveal } from "../src/text_reveal.ts";
import { restoreSayCommand } from "../src/say_restore.ts";
import { ScenarioSession } from "../src/session.ts";
import { planReveal, type RevealClock, TextRevealController } from "../src/renderer/reveal.ts";
import type { RenderCommand } from "../src/types.ts";

const scenario = () =>
  parseScenario([
    "{{# label: start }}",
    "@say[whisper,y=75,interval=30,x=50] |東京都《とうきょうと》へ。",
    "普通の台詞。",
    "{{ end }}",
  ].join("\n"));

Deno.test("text reveal: authoring attributes are named, bounded, unique, and optional", () => {
  assertEquals(scenario().start[0], {
    op: "say",
    args: {
      text: "東京都へ。",
      style: "whisper",
      position: { x: 50, y: 75 },
      intervalMs: 30,
      segments: [{ text: "東京都", ruby: "とうきょうと" }, { text: "へ。" }],
    },
  });
  for (
    const attr of [
      "interval=-1",
      "interval=1001",
      "interval=1.0",
      "interval=1e2",
      "interval=",
      "interval=1,interval=2",
      "foo=3",
      "x=50",
    ]
  ) {
    assertThrows(() => parseScenario(`{{# label: start }}\n@say[normal,${attr}] x\n{{ end }}`));
  }
  for (const interval of [0, 1, 1000]) {
    assertEquals(
      parseScenario(`{{# label: start }}\n@say[normal,interval=${interval}] x\n{{ end }}`).start[0]
        .args?.intervalMs,
      interval,
    );
  }
});

Deno.test("text reveal: plugin and command boundaries reject malformed values before mutation", () => {
  for (const intervalMs of [-1, 1001, 1.5, "30", null, NaN, Infinity, {}]) {
    const state: RuntimeState = { vars: {}, renderCommands: [] };
    const context = createPluginContext(state, {
      jumpTo: null,
      requestedNext: false,
      suspended: false,
    });
    assertThrows(() => say(context, { text: "test", intervalMs }));
    assertThrows(() => validateTextReveal({ intervalMs }));
    assertEquals(state, { vars: {}, renderCommands: [] });
  }
  assertThrows(() => validateTextReveal({ intervalMs: 30, css: "bad" }));
  const state: RuntimeState = { vars: {}, renderCommands: [] };
  const context = createPluginContext(state, {
    jumpTo: null,
    requestedNext: false,
    suspended: false,
  });
  for (const intervalMs of [0, 1, 1000]) {
    context.ui.dispatch({
      type: "AppendNode",
      parentId: "fc-layer-message",
      nodeId: "test",
      tag: "span",
      text: "x",
      textReveal: { intervalMs },
    });
  }
  for (const overrides of [{ tag: "button" }, { parentId: "fc-layer-bg" }, { text: undefined }]) {
    assertThrows(() =>
      context.ui.dispatch(
        {
          type: "AppendNode",
          parentId: "fc-layer-message",
          nodeId: "test",
          tag: "span",
          text: "x",
          textReveal: { intervalMs: 30 },
          ...overrides,
        } as RenderCommand,
      )
    );
  }
});

Deno.test("text reveal: Unicode graphemes stay whole and ruby uses base-text weight", () => {
  assertEquals(planReveal("か\u3099👩‍👩‍👧‍👦 a")?.map((unit) => unit.text), ["か\u3099", "👩‍👩‍👧‍👦", " ", "a"]);
  assertEquals(planReveal("東京都へ", [{ text: "東京都", ruby: "とうきょうと" }, { text: "へ" }]), [
    { text: "東京都", ruby: "とうきょうと", weight: 3 },
    { text: "へ", weight: 1 },
  ]);
  assertEquals(planReveal("a".repeat(2049)), null);
  assertEquals(planReveal("a".repeat(2048))?.length, 2048);
});

class FakeElement {
  classes = new Set<string>(["fc-text-unit-pending"]);
  isConnected = true;
  classList = {
    add: (name: string) => this.classes.add(name),
    remove: (name: string) => this.classes.delete(name),
  };
  contains(node: unknown) {
    return node === this;
  }
  get dom() {
    return this as unknown as HTMLElement;
  }
}

class Clock implements RevealClock {
  time = 0;
  callbacks = new Map<number, FrameRequestCallback>();
  serial = 0;
  now() {
    return this.time;
  }
  request(callback: FrameRequestCallback) {
    const id = ++this.serial;
    this.callbacks.set(id, callback);
    return id;
  }
  cancel(id: number) {
    this.callbacks.delete(id);
  }
  tick(time: number) {
    this.time = time;
    const callbacks = [...this.callbacks.values()];
    this.callbacks.clear();
    callbacks.forEach((callback) => callback(time));
  }
}

Deno.test("text reveal: one clock handles weighted timing, catch-up, finish, removal, and cancellation", () => {
  const clock = new Clock();
  const controller = new TextRevealController(clock);
  const node = new FakeElement();
  const units = [new FakeElement(), new FakeElement()];
  controller.start(node.dom, units.map((unit) => unit.dom), [3, 1], 30);
  clock.tick(89);
  assertEquals(units[0].classes.has("fc-text-unit-visible"), false);
  clock.tick(90);
  assertEquals(units[0].classes.has("fc-text-unit-visible"), true);
  assertEquals(units[1].classes.has("fc-text-unit-visible"), false);
  assertEquals(controller.finish(), true);
  assertEquals(controller.finish(), false);
  assertEquals(clock.callbacks.size, 0);
  assertEquals(units[1].classes.has("fc-text-unit-pending"), false);

  controller.start(node.dom, units.map((unit) => unit.dom), [1, 1], 30);
  clock.tick(1000);
  assertEquals(clock.callbacks.size, 0);
  assertEquals(controller.finish(), false);
  controller.start(node.dom, units.map((unit) => unit.dom), [1, 1], 30);
  controller.cancelWithin(node.dom);
  assertEquals(clock.callbacks.size, 0);
  controller.start(node.dom, units.map((unit) => unit.dom), [1, 1], 30);
  node.isConnected = false;
  clock.tick(1010);
  assertEquals(clock.callbacks.size, 0);
  assertEquals(controller.finish(), false);
});

Deno.test("text reveal: signed say preserves full text and restoring suspended commands strips reveal", async () => {
  const session = new ScenarioSession();
  const restored = new ScenarioSession();
  try {
    await session.loadScenario(scenario(), "start");
    const commands = await session.step();
    assertEquals((commands?.[0] as { textReveal: unknown }).textReveal, { intervalMs: 30 });
    const saved = JSON.parse(session.exportSaveData());
    saved.suspendedRenderCommands = commands;
    await restored.loadScenario(scenario(), "start");
    restored.importSaveData(JSON.stringify(saved));
    assertEquals(restoreSayCommand(restored.runtimeState.vars)?.text, "東京都へ。");
    assertEquals(restoreSayCommand(restored.runtimeState.vars)?.textReveal, undefined);
    const suspended = restored.getSuspendedRenderCommands()!;
    assertEquals(
      (withoutTextReveal(suspended)[0] as { textReveal?: unknown }).textReveal,
      undefined,
    );
    assertEquals((suspended[0] as { textReveal?: unknown }).textReveal, { intervalMs: 30 });
    saved.suspendedRenderCommands[0].textReveal = { intervalMs: 30, css: "bad" };
    assertThrows(() => restored.importSaveData(JSON.stringify(saved)));
    await restored.step();
    assertEquals(restoreSayCommand(restored.runtimeState.vars)?.textReveal, undefined);
  } finally {
    session.close();
    restored.close();
  }
});
