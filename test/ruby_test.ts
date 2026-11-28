import { assertEquals, assertThrows } from "jsr:@std/assert";
import { createPluginContext, type RuntimeState } from "../src/context.ts";
import { parseScenario } from "../src/parser.ts";
import { execute as say } from "../src/plugins/say.ts";
import { restoreSayCommand } from "../src/say_restore.ts";
import { ScenarioSession } from "../src/session.ts";
import { validateTextSegments } from "../src/text_segments.ts";
import type { RenderCommand, TextSegment } from "../src/types.ts";

const segments = [{ text: "東京都品川区", ruby: "とうきょうとしながわく" }, { text: "へ。" }];
const text = "東京都品川区へ。";

Deno.test("ruby parser: mixes readings and literal text; explicit say stays literal without segments", () => {
  const parsed = parseScenario([
    "{{# label: start }}",
    "|東京都品川区《とうきょうとしながわく》へ。",
    "|読めない《未完",
    "|空《》",
    "<script>alert(1)</script>",
    '{{ @say text="|東京都品川区《とうきょうとしながわく》" }}',
    "{{ end }}",
  ].join("\n"));
  assertEquals(parsed.start, [
    { op: "say", args: { text, segments } },
    { op: "say", args: { text: "|読めない《未完" } },
    { op: "say", args: { text: "|空《》" } },
    { op: "say", args: { text: "<script>alert(1)</script>" } },
    { op: "say", args: { text: "|東京都品川区《とうきょうとしながわく》" } },
  ]);
});

Deno.test("ruby validation: bounded structure and matching base text; HTML-like content stays text", () => {
  for (
    const value of [
      null,
      {},
      [],
      [{ text: "" }],
      [{ text: 1 }],
      [{ text, ruby: "" }],
      [{ text, ruby: null }],
      [{ text, ruby: { html: "bad" } }],
      [{ text, html: "bad" }],
      [{ text: "different" }],
      Array.from({ length: 257 }, () => ({ text: "a" })),
      [{ text, ruby: "a".repeat(8193) }],
    ]
  ) {
    const state: RuntimeState = { vars: {}, renderCommands: [] };
    const flow = { jumpTo: null, requestedNext: false, suspended: false };
    assertThrows(() => say(createPluginContext(state, flow), { text, segments: value }));
    assertEquals(state.renderCommands, []);
    assertEquals(state.vars, {});
    assertEquals(flow.requestedNext, false);
  }
  const hostile = [{ text: "<img onerror=alert(1)>", ruby: "</rt><script>alert(1)</script>" }];
  assertEquals(validateTextSegments(hostile, hostile[0].text), hostile);
  assertEquals(
    validateTextSegments(Array.from({ length: 256 }, () => ({ text: "a" })), "a".repeat(256))
      .length,
    256,
  );
});

Deno.test("ruby runtime: signed say, save/restore, and plain-line reset", async () => {
  const scenario = parseScenario(
    "{{# label: start }}\n|東京都品川区《とうきょうとしながわく》へ。\n普通の台詞。\n{{ end }}",
  );
  const session = new ScenarioSession();
  const restored = new ScenarioSession();
  try {
    await session.loadScenario(scenario, "start");
    const commands = await session.step();
    assertEquals(commands, [{
      type: "AppendNode",
      parentId: "fc-layer-message",
      nodeId: "fc-say-1",
      tag: "span",
      text,
      textSegments: segments,
    }]);
    await restored.loadScenario(scenario, "start");
    restored.importSaveData(session.exportSaveData());
    assertEquals(restoreSayCommand(restored.runtimeState.vars), {
      type: "AppendNode",
      parentId: "fc-layer-message",
      nodeId: "fc-say-restored",
      tag: "span",
      text,
      textSegments: segments,
    });
    await restored.step();
    assertEquals(restored.runtimeState.vars.last_say_segments, null);
    assertEquals(restoreSayCommand(restored.runtimeState.vars), {
      type: "AppendNode",
      parentId: "fc-layer-message",
      nodeId: "fc-say-restored",
      tag: "span",
      text: "普通の台詞。",
    });
  } finally {
    session.close();
    restored.close();
  }
});

Deno.test("ruby restoration: old saves and invalid/stale annotations fall back to plain text", () => {
  const plain = restoreSayCommand({ last_say: text });
  for (
    const saved of [
      "not json",
      "null",
      "[]",
      JSON.stringify([{ text: "other", ruby: "別" }]),
      "a".repeat(32769),
    ]
  ) {
    assertEquals(restoreSayCommand({ last_say: text, last_say_segments: saved }), plain);
  }
  assertEquals(restoreSayCommand({}), null);
});

Deno.test("ruby commands: structured text is rejected on images and validated on saved commands", async () => {
  const command: RenderCommand = {
    type: "AppendNode",
    parentId: "fc-layer-message",
    nodeId: "fc-ruby-test",
    tag: "span",
    text,
    textSegments: segments,
  };
  const state: RuntimeState = { vars: {}, renderCommands: [] };
  const context = createPluginContext(state, {
    jumpTo: null,
    requestedNext: false,
    suspended: false,
  });
  assertThrows(() => context.ui.dispatch({ ...command, tag: "img" }));
  const session = new ScenarioSession();
  try {
    await session.loadScenario(parseScenario("{{# label: start }}\ntext\n{{ end }}"), "start");
    const save = JSON.parse(session.exportSaveData());
    save.suspendedRenderCommands = [command];
    session.importSaveData(JSON.stringify(save));
    assertEquals(JSON.parse(session.exportSaveData()).suspendedRenderCommands, [command]);
    save.suspendedRenderCommands[0].textSegments = [{ text, ruby: 42 }] as unknown as TextSegment[];
    assertThrows(() => session.importSaveData(JSON.stringify(save)));
  } finally {
    session.close();
  }
});
