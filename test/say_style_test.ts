import { assertEquals, assertThrows } from "jsr:@std/assert";
import { createPluginContext, type RuntimeState } from "../src/context.ts";
import { parseScenario } from "../src/parser.ts";
import { parseAuthoringLine } from "../src/parser/authoring.ts";
import { execute as say } from "../src/plugins/say.ts";
import { restoreSayCommand } from "../src/say_restore.ts";
import { ScenarioSession } from "../src/session.ts";

Deno.test("say style: authoring form keeps ruby and rejects unknown style", () => {
  assertEquals(parseAuthoringLine("@say[whisper] |東京都《とうきょうと》へ。"), {
    type: "say",
    style: "whisper",
    segments: [{ text: "東京都", ruby: "とうきょうと" }, { text: "へ。" }],
  });
  const parsed = parseScenario(
    "{{# label: start }}\n@say[whisper] |東京都《とうきょうと》へ。\n普通。\n{{ end }}",
  );
  assertEquals(parsed.start, [
    {
      op: "say",
      args: {
        text: "東京都へ。",
        style: "whisper",
        segments: [{ text: "東京都", ruby: "とうきょうと" }, { text: "へ。" }],
      },
    },
    { op: "say", args: { text: "普通。" } },
  ]);
  for (
    const line of ["@say[unknown] text", "@say[whisper]", "@say[whisper] ", "@say[whisper]   "]
  ) {
    assertThrows(() => parseScenario(`{{# label: start }}\n${line}\n{{ end }}`));
  }
});

Deno.test("say style: validated at plugin boundary and restored with last line", () => {
  const state: RuntimeState = { vars: {}, renderCommands: [] };
  const flow = { jumpTo: null, requestedNext: false, suspended: false };
  const context = createPluginContext(state, flow);
  assertThrows(() => say(context, { text: "bad", style: "x" }));
  assertEquals(state.vars, {});
  assertEquals(state.renderCommands, []);

  say(context, { text: "小声", style: "whisper" });
  assertEquals(state.renderCommands?.[0], {
    type: "AppendNode",
    parentId: "fc-layer-message",
    nodeId: "fc-say-1",
    tag: "span",
    text: "小声",
    className: "fc-say fc-say-style-whisper",
  });
  assertEquals(restoreSayCommand(state.vars)?.className, "fc-say fc-say-style-whisper");
  assertEquals(
    restoreSayCommand({ last_say: "普通", last_say_style: "untrusted" })?.className,
    undefined,
  );
  assertEquals(restoreSayCommand({ last_say: "普通" })?.className, undefined);
});

Deno.test("say style: signed playback, save/restore, and next-line reset", async () => {
  const scenario = parseScenario(
    "{{# label: start }}\n@say[whisper] |東京都《とうきょうと》へ。\n普通。\n{{ end }}",
  );
  const session = new ScenarioSession();
  const restored = new ScenarioSession();
  try {
    await session.loadScenario(scenario, "start");
    assertEquals(await session.step(), [{
      type: "AppendNode",
      parentId: "fc-layer-message",
      nodeId: "fc-say-1",
      tag: "span",
      text: "東京都へ。",
      className: "fc-say fc-say-style-whisper",
      textSegments: [{ text: "東京都", ruby: "とうきょうと" }, { text: "へ。" }],
    }]);
    await restored.loadScenario(scenario, "start");
    restored.importSaveData(session.exportSaveData());
    assertEquals(
      restoreSayCommand(restored.runtimeState.vars)?.className,
      "fc-say fc-say-style-whisper",
    );
    assertEquals(await restored.step(), [{
      type: "AppendNode",
      parentId: "fc-layer-message",
      nodeId: "fc-say-2",
      tag: "span",
      text: "普通。",
    }]);
    assertEquals(restoreSayCommand(restored.runtimeState.vars)?.className, undefined);
  } finally {
    session.close();
    restored.close();
  }
});

Deno.test("say placement: bounded percent coordinates survive signed playback and restoration", async () => {
  const line = "@say[whisper,x=25.5,y=70] |東京都《とうきょうと》へ。";
  assertEquals(parseAuthoringLine(line), {
    type: "say",
    style: "whisper",
    position: { x: 25.5, y: 70 },
    segments: [{ text: "東京都", ruby: "とうきょうと" }, { text: "へ。" }],
  });
  const scenario = parseScenario(`{{# label: start }}\n${line}\n普通。\n{{ end }}`);
  const session = new ScenarioSession();
  const restored = new ScenarioSession();
  try {
    await session.loadScenario(scenario, "start");
    assertEquals(await session.step(), [{
      type: "AppendNode",
      parentId: "fc-layer-message",
      nodeId: "fc-say-1",
      tag: "span",
      text: "東京都へ。",
      className: "fc-say fc-say-style-whisper fc-say-positioned",
      cssVars: { "--fc-say-x": "25.5%", "--fc-say-y": "70%" },
      textSegments: [{ text: "東京都", ruby: "とうきょうと" }, { text: "へ。" }],
    }]);
    await restored.loadScenario(scenario, "start");
    restored.importSaveData(session.exportSaveData());
    assertEquals(restoreSayCommand(restored.runtimeState.vars)?.cssVars, {
      "--fc-say-x": "25.5%",
      "--fc-say-y": "70%",
    });
    await restored.step();
    assertEquals(restoreSayCommand(restored.runtimeState.vars)?.cssVars, undefined);
  } finally {
    session.close();
    restored.close();
  }
});

Deno.test("say placement: malformed coordinates are rejected before dispatch", () => {
  for (
    const line of [
      "@say[whisper,x=-1,y=50] bad",
      "@say[whisper,x=101,y=50] bad",
      "@say[whisper,x=50] bad",
      "@say[whisper,x=calc(1),y=50] bad",
    ]
  ) assertThrows(() => parseScenario(`{{# label: start }}\n${line}\n{{ end }}`));

  for (
    const position of [
      { x: -1, y: 50 },
      { x: 101, y: 50 },
      { x: "50%", y: 50 },
      { x: 50, y: 50, color: "red" },
      [50, 50],
      null,
    ]
  ) {
    const state: RuntimeState = { vars: {}, renderCommands: [] };
    const context = createPluginContext(state, {
      jumpTo: null,
      requestedNext: false,
      suspended: false,
    });
    assertThrows(() => say(context, { text: "bad", style: "whisper", position }));
    assertEquals(state.vars, {});
    assertEquals(state.renderCommands, []);
  }
  assertEquals(
    restoreSayCommand({
      last_say: "x",
      last_say_style: "normal",
      last_say_position: '{"x":50,"y":"bad"}',
    })?.cssVars,
    undefined,
  );
});
