import { assert, assertEquals, assertThrows } from "jsr:@std/assert";
import { parseScenario } from "../src/parser.ts";
import { createPluginContext, type RuntimeState } from "../src/context.ts";
import { execute as say } from "../src/plugins/say.ts";
import { restoreSayCommand } from "../src/say_restore.ts";
import { sayBoxClass, validateSayBox } from "../src/say_box.ts";
import { ScenarioSession } from "../src/session.ts";
import { ScrollInputGuard } from "../src/renderer/scroll_input.ts";

const parse = (attrs: string) =>
  parseScenario(
    `{{# label: start }}\n@say[normal,${attrs}] |東京都《とうきょうと》へ。\n普通。\n{{ end }}`,
  );

Deno.test("say box: authoring enum, attribute order, and incompatible placement", () => {
  for (const box of ["none", "fit", "main"] as const) {
    assertEquals(parse(`box=${box},interval=30`).start[0].args?.box, box);
    assertEquals(parse(`interval=30,box=${box}`).start[0].args?.box, box);
    assertEquals(sayBoxClass(validateSayBox(box)), box === "none" ? "" : `fc-say-box-${box}`);
  }
  assertEquals(parse("box=fit,y=30,x=20").start[0].args?.position, { x: 20, y: 30 });
  for (
    const attrs of [
      "box=",
      "box=unknown",
      "box=fit,box=main",
      "box=main,x=20,y=30",
      "box=fit=main",
      "box=fit,x=20,x=30,y=40",
    ]
  ) {
    assertThrows(() => parse(attrs));
  }
});

Deno.test("say box: invalid JSON fails before mutation; box needs no text style", () => {
  for (const box of [null, {}, [], 3, "MAIN", "fit extra", "url(x)"]) {
    const state: RuntimeState = { vars: {}, renderCommands: [] };
    const context = createPluginContext(state, {
      jumpTo: null,
      requestedNext: false,
      suspended: false,
    });
    assertThrows(() => say(context, { text: "bad", box }));
    assertEquals(state, { vars: {}, renderCommands: [] });
    assertThrows(() => validateSayBox(box));
  }
  const state: RuntimeState = { vars: {}, renderCommands: [] };
  const context = createPluginContext(state, {
    jumpTo: null,
    requestedNext: false,
    suspended: false,
  });
  assertThrows(() =>
    say(context, { text: "bad", box: "main", style: "normal", position: { x: 20, y: 30 } })
  );
  assertEquals(state, { vars: {}, renderCommands: [] });
  say(context, { text: "plain", box: "main" });
  assertEquals(state.renderCommands?.[0], {
    type: "AppendNode",
    parentId: "fc-layer-message",
    nodeId: "fc-say-1",
    tag: "span",
    text: "plain",
    className: "fc-say-box-main",
  });
  assertEquals(restoreSayCommand(state.vars)?.className, "fc-say-box-main");
});

Deno.test("say box: signed playback, complete restoration, and next-line reset", async () => {
  for (const box of ["main", "fit", "none"]) {
    const scenario = parse(`box=${box},interval=30`);
    const session = new ScenarioSession();
    const restored = new ScenarioSession();
    try {
      await session.loadScenario(scenario, "start");
      const commands = await session.step();
      assert(commands);
      const rendered = commands[0] as Extract<typeof commands[number], { type: "AppendNode" }>;
      assertEquals(
        rendered.className,
        `fc-say fc-say-style-normal${box === "none" ? "" : ` fc-say-box-${box}`}`,
      );
      assertEquals(rendered.textReveal, { intervalMs: 30 });
      await restored.loadScenario(scenario, "start");
      restored.importSaveData(session.exportSaveData());
      const recovered = restoreSayCommand(restored.runtimeState.vars);
      assertEquals(recovered?.className, rendered.className);
      assertEquals(recovered?.textSegments, rendered.textSegments);
      assertEquals(recovered?.textReveal, undefined);
      await restored.step();
      assertEquals(restored.runtimeState.vars.last_say_box, "none");
      assertEquals(restoreSayCommand(restored.runtimeState.vars)?.className, undefined);
    } finally {
      session.close();
      restored.close();
    }
  }
});

Deno.test("say box: old/corrupt saves and main position conflict have safe fallbacks", () => {
  assertEquals(restoreSayCommand({ last_say: "old" })?.className, undefined);
  assertEquals(
    restoreSayCommand({ last_say: "bad", last_say_box: "injected" })?.className,
    undefined,
  );
  const restored = restoreSayCommand({
    last_say: "conflict",
    last_say_box: "main",
    last_say_style: "whisper",
    last_say_position: '{"x":20,"y":30}',
  });
  assertEquals(restored?.className, "fc-say fc-say-style-whisper fc-say-box-main");
  assertEquals(restored?.cssVars, undefined);
  assertEquals(
    restoreSayCommand({
      last_say: "box",
      last_say_box: "fit",
      last_say_style: "unknown",
      last_say_position: '{"x":20,"y":30}',
    })?.cssVars,
    undefined,
  );
});

Deno.test("say box: scrollbar/drag/scroll clicks are suppressed while later taps advance", () => {
  let now = 0;
  const guard = new ScrollInputGuard(() => now);
  assertEquals(guard.allowsClick(), true);
  guard.begin(1, 10, 10);
  guard.end(1);
  assertEquals(guard.allowsClick(), true);
  guard.begin(1, 10, 10);
  guard.move(2, 10, 90); // unrelated pointer
  assertEquals(guard.allowsClick(), true);
  guard.move(1, 10, 30);
  guard.end(1);
  assertEquals(guard.allowsClick(), false);
  now = 351;
  assertEquals(guard.allowsClick(), true);
  guard.begin(1, 10, 10, true);
  guard.end(1);
  assertEquals(guard.allowsClick(), false);
  now = 702;
  guard.scrolled();
  assertEquals(guard.allowsClick(), false);
  now = 1053;
  assertEquals(guard.allowsClick(), true);
  guard.begin(1, 0, 0);
  guard.move(1, 20, 0);
  guard.cancel(); // release outside iframe / focus loss must not leave a stuck pointer
  assertEquals(guard.allowsClick(), false);
  now = 1404;
  assertEquals(guard.allowsClick(), true);
});

Deno.test("say box: shipped demo parses and its menu reaches the box examples", async () => {
  const scenario = parseScenario(await Deno.readTextFile("public/assets/demo_scenario.md"));
  assert(scenario.say_box_demo);
  const boxes = scenario.say_box_demo.filter((command) => command.op === "say").map((command) =>
    command.args?.box
  );
  for (const box of ["main", "fit", "none"]) assert(boxes.includes(box));
  assert(
    scenario.start.some((command) =>
      command.op === "menu" && JSON.stringify(command.args).includes("say_box_demo")
    ),
  );
});
