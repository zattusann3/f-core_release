import { assert, assertEquals, assertThrows } from "jsr:@std/assert";
import { parseScenario } from "../src/parser.ts";
import { validateTextReveal, withoutTextReveal } from "../src/text_reveal.ts";
import { createPluginContext, type RuntimeState } from "../src/context.ts";
import { execute as say } from "../src/plugins/say.ts";
import { type RevealClock, TextRevealController } from "../src/renderer/reveal.ts";
import { RendererAdvanceGate } from "../src/advance_protocol.ts";
import { ScenarioSession } from "../src/session.ts";
import { restoreSayCommand } from "../src/say_restore.ts";

const parse = (attrs: string) =>
  parseScenario(
    `{{# label: start }}\n@say[normal,${attrs}] |東京都《とうきょうと》へ。\n次。\n{{ end }}`,
  );
const reveal = { intervalMs: 40, effect: { kind: "fade" as const, durationMs: 200 } };

Deno.test("fade: authoring normalization and strict input reject invalid combinations before mutation", () => {
  const args = parse("effect=fade,box=main,interval=40").start[0].args!;
  assertEquals(args.effect, "fade");
  assertEquals(args.effectDurationMs, 200);
  assertEquals(
    parse("effectDuration=1,interval=40,effect=fade").start[0].args?.effectDurationMs,
    1,
  );
  assertEquals(parse("interval=40,effect=none").start[0].args?.effect, undefined);
  for (
    const attrs of [
      "effect=fade",
      "effect=fade,interval=0",
      "effectDuration=1,interval=40",
      "effect=none,interval=40,effectDuration=200",
      "interval=40,effect=fade,effectDuration=0",
      "interval=40,effect=fade,effectDuration=2001",
      "interval=40,effect=fade,effectDuration=1.5",
      "interval=40,effect=shake",
      "interval=40,effect=fade,effect=fade",
    ]
  ) assertThrows(() => parse(attrs));
  for (
    const fields of [
      { effect: "fade" },
      { effect: "fade", intervalMs: 0 },
      { effect: "evil", intervalMs: 40 },
      { effect: "none", intervalMs: 40, effectDurationMs: 200 },
      ...[0, 2001, 1.5, NaN, Infinity, "200", null].map((effectDurationMs) => ({
        effect: "fade",
        intervalMs: 40,
        effectDurationMs,
      })),
    ]
  ) {
    const state: RuntimeState = { vars: {}, renderCommands: [] };
    assertThrows(() =>
      say(createPluginContext(state, { jumpTo: null, requestedNext: false, suspended: false }), {
        text: "x",
        ...fields,
      })
    );
    assertEquals(state, { vars: {}, renderCommands: [] });
  }
  for (
    const effect of [null, [], {}, { kind: "evil", durationMs: 200 }, {
      kind: "fade",
      durationMs: 200,
      extra: 1,
    }, { kind: "fade", durationMs: NaN }]
  ) assertThrows(() => validateTextReveal({ intervalMs: 40, effect }));
  assertThrows(() => validateTextReveal({ ...reveal, intervalMs: 0 }));
  assertEquals(validateTextReveal(reveal), reveal);
  assertEquals(validateTextReveal({ intervalMs: 0 }), { intervalMs: 0 });
});

class Element {
  classes = new Set<string>(["fc-text-unit-pending"]);
  isConnected = true;
  classList = {
    add: (x: string) => this.classes.add(x),
    remove: (x: string) => this.classes.delete(x),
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
  serial = 0;
  callbacks = new Map<number, FrameRequestCallback>();
  now() {
    return this.time;
  }
  request(f: FrameRequestCallback) {
    const id = ++this.serial;
    this.callbacks.set(id, f);
    return id;
  }
  cancel(id: number) {
    this.callbacks.delete(id);
  }
  tick(time: number) {
    this.time = time;
    const fs = [...this.callbacks.values()];
    this.callbacks.clear();
    fs.forEach((f) => f(time));
  }
}
function setup() {
  const clock = new Clock(),
    controller = new TextRevealController(clock),
    node = new Element(),
    units = [new Element(), new Element()];
  controller.start(node.dom, units.map((x) => x.dom), [1, 1], 40, 200);
  return { clock, controller, node, units };
}

Deno.test("fade: final character survives until natural completion, including click without a final rAF", () => {
  const { clock, controller, node, units } = setup();
  clock.tick(40);
  clock.tick(80);
  assert(units.every((x) => x.classes.has("fc-text-unit-visible")));
  assert(!node.classes.has("fc-text-complete"));
  clock.tick(279);
  assert(!node.classes.has("fc-text-complete"));
  clock.tick(280);
  assert(node.classes.has("fc-text-complete"));
  assertEquals(clock.callbacks.size, 0);
  assertEquals(controller.finish(), false);
  const second = setup();
  second.clock.tick(80);
  second.clock.time = 280;
  assertEquals(second.controller.finish(), false);
  assert(second.node.classes.has("fc-text-complete"));
  assertEquals(second.clock.callbacks.size, 0);
});

Deno.test("fade: delayed frames use actual appearance time, cancellation drops work", () => {
  const { clock, controller, node } = setup();
  clock.tick(1000);
  assert(!node.classes.has("fc-text-complete"));
  clock.tick(1199);
  assert(!node.classes.has("fc-text-complete"));
  clock.tick(1200);
  assert(node.classes.has("fc-text-complete"));
  const removed = setup();
  removed.controller.cancelWithin(removed.node.dom);
  assertEquals(removed.clock.callbacks.size, 0);
  assertEquals(removed.controller.finish(), false);
  const detached = setup();
  detached.node.isConnected = false;
  assertEquals(detached.controller.finish(), false);
  assertEquals(detached.clock.callbacks.size, 0);
});

Deno.test("fade: clicks during pending/final effect consume exactly one operation; replay is deduplicated", () => {
  for (const time of [0, 80, 279]) {
    const { clock, controller, node, units } = setup();
    if (time) clock.tick(80);
    clock.time = time;
    const gate = new RendererAdvanceGate();
    gate.setView("view");
    const request = { type: "fcore.advanceRequest", requestId: "first", viewId: "view" };
    assertEquals(gate.reply(request, () => controller.finish())?.result, "revealed");
    assertEquals(gate.reply(request, () => controller.finish())?.result, "revealed");
    assert(node.classes.has("fc-text-complete"));
    assert(units.every((x) => !x.classes.has("fc-text-unit-pending")));
    assertEquals(
      gate.reply({ ...request, requestId: "second" }, () => controller.finish())?.result,
      "advance",
    );
    assertEquals(clock.callbacks.size, 0);
  }
});

Deno.test("fade: signed playback/save/load validates nested effect and strips entire reveal descriptor", async () => {
  const scenario = parse("interval=40,effect=fade,box=main");
  const session = new ScenarioSession(), restored = new ScenarioSession();
  try {
    await session.loadScenario(scenario, "start");
    const commands = await session.step();
    assert(commands?.[0].type === "AppendNode");
    assertEquals(commands[0].textReveal, reveal);
    const saved = JSON.parse(session.exportSaveData());
    saved.suspendedRenderCommands = commands;
    await restored.loadScenario(scenario, "start");
    restored.importSaveData(JSON.stringify(saved));
    const suspended = restored.getSuspendedRenderCommands()!;
    assertEquals(
      (withoutTextReveal(suspended)[0] as { textReveal?: unknown }).textReveal,
      undefined,
    );
    assertEquals((suspended[0] as { textReveal?: unknown }).textReveal, reveal);
    assertEquals(restoreSayCommand(restored.runtimeState.vars)?.textReveal, undefined);
    saved.suspendedRenderCommands[0].textReveal.effect.durationMs = Infinity;
    assertThrows(() => restored.importSaveData(JSON.stringify(saved)));
    const state: RuntimeState = { vars: {}, renderCommands: [] };
    const ctx = createPluginContext(state, {
      jumpTo: null,
      requestedNext: false,
      suspended: false,
    });
    assertThrows(() =>
      ctx.ui.dispatch({
        type: "UpdateCSSVars",
        nodeId: "x",
        cssVars: { "--fc-text-effect-duration": "999999ms" },
      })
    );
    saved.suspendedRenderCommands = [{
      ...commands[0],
      cssVars: { "--fc-text-effect-duration": "999999ms" },
    }];
    assertThrows(() => restored.importSaveData(JSON.stringify(saved)));
  } finally {
    session.close();
    restored.close();
  }
});

Deno.test("fade: demo menu connects and all frame types are exercised", async () => {
  const scenario = parseScenario(await Deno.readTextFile("public/assets/demo_scenario.md"));
  assert(
    scenario.start.some((c) =>
      c.op === "menu" && JSON.stringify(c.args).includes("text_fade_demo")
    ),
  );
  assert(scenario.text_fade_demo.some((c) => c.args?.effect === "fade"));
  assert(
    scenario.text_fade_demo.some((c) =>
      (c.args?.boxBackground as { kind: string })?.kind === "nineSlice"
    ),
  );
});
