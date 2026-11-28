import { assertEquals, assertObjectMatch } from "jsr:@std/assert";
import { parseScenario } from "../src/parser.ts";
import { ScenarioSession } from "../src/session.ts";
import type { RenderCommand } from "../src/types.ts";

Deno.test("authoring runtime: clear reaches signed plugins and permits blinking re-entry", async () => {
  const session = new ScenarioSession();
  try {
    await session.loadScenario(
      parseScenario([
        "{{# label: start }}",
        "@char kuu base^=kuu.png eye^=eye.png lip^=lip.png",
        "@blink kuu eye^=true",
        "@char pom layer^=fg base^=pom.png",
        "@clear mid",
        "@clear mid",
        "@char kuu base^=kuu.png eye^=eye.png",
        "@blink kuu eye^=true",
        "@clear bg",
        "@clear fg",
        "続きの台詞。",
        "{{ end }}",
      ].join("\n")),
      "start",
    );
    const first = await session.step();
    assertEquals(first?.length, 4);
    for (const part of first!.slice(1)) assertObjectMatch(part, { parentId: "fc-char-kuu" });
    const blink: RenderCommand[] = [{
      type: "ToggleClass",
      nodeId: "fc-char-kuu-part-eye",
      className: "fc-blink-anim",
      force: true,
    }];
    assertEquals(await session.step(), blink);
    assertObjectMatch((await session.step())![0], {
      parentId: "fc-layer-fg",
      nodeId: "fc-char-pom",
    });
    for (let i = 0; i < 2; i++) {
      assertEquals(await session.step(), [{ type: "ClearSubtree", targetId: "fc-layer-mid" }]);
    }
    const reentry = await session.step();
    assertEquals(reentry?.length, 3);
    assertObjectMatch(reentry![0], { parentId: "fc-layer-mid", nodeId: "fc-char-kuu" });
    assertObjectMatch(reentry![2], { parentId: "fc-char-kuu", nodeId: "fc-char-kuu-part-eye" });
    assertEquals(await session.step(), blink);
    assertEquals(await session.step(), [{ type: "ClearSubtree", targetId: "fc-layer-bg" }]);
    assertEquals(await session.step(), [{ type: "ClearSubtree", targetId: "fc-layer-fg" }]);
    assertObjectMatch((await session.step())![0], { text: "続きの台詞。" });
    assertEquals(await session.step(), null);
  } finally {
    session.close();
  }
});

Deno.test("authoring runtime: hide removes the whole character and permits fresh re-entry", async () => {
  const scenario = parseScenario([
    "{{# label: start }}",
    "@char kuu base^=kuu.png eye^=eye.png lip^=lip.png",
    "@blink kuu eye^=true",
    "@char pom layer^=fg base^=pom.png",
    "@hide kuu",
    "@hide kuu",
    "@char kuu base^=kuu.png",
    "@hide kuu",
    "@char kuu base^=kuu.png eye^=eye.png",
    "@blink kuu eye^=true",
    "退場後に再登場。",
    "{{ end }}",
  ].join("\n"));
  const session = new ScenarioSession();
  try {
    await session.loadScenario(scenario, "start");
    const first = await session.step();
    assertEquals(first?.length, 4);
    assertObjectMatch(first![2], { parentId: "fc-char-kuu", nodeId: "fc-char-kuu-part-eye" });
    assertObjectMatch(first![3], { parentId: "fc-char-kuu", nodeId: "fc-char-kuu-part-lip" });
    assertEquals(await session.step(), [{
      type: "ToggleClass",
      nodeId: "fc-char-kuu-part-eye",
      className: "fc-blink-anim",
      force: true,
    }]);
    const other = await session.step();
    assertObjectMatch(other![0], { nodeId: "fc-char-pom", parentId: "fc-layer-fg" });
    for (let i = 0; i < 2; i++) {
      assertEquals(await session.step(), [{ type: "RemoveNode", nodeId: "fc-char-kuu" }]);
    }
    const reentry = await session.step();
    assertEquals(reentry?.length, 2);
    assertObjectMatch(reentry![0], { type: "UpsertNode", nodeId: "fc-char-kuu" });
    assertObjectMatch(reentry![1], { nodeId: "fc-char-kuu-part-base", src: "kuu.png" });
    assertEquals(await session.step(), [{ type: "RemoveNode", nodeId: "fc-char-kuu" }]);
    const blinkingReentry = await session.step();
    assertEquals(blinkingReentry?.length, 3);
    assertObjectMatch(blinkingReentry![1], { nodeId: "fc-char-kuu-part-base", src: "kuu.png" });
    assertObjectMatch(blinkingReentry![2], {
      parentId: "fc-char-kuu",
      nodeId: "fc-char-kuu-part-eye",
      src: "eye.png",
      className: "fc-character-part fc-part-eye",
    });
    assertEquals(await session.step(), [{
      type: "ToggleClass",
      nodeId: "fc-char-kuu-part-eye",
      className: "fc-blink-anim",
      force: true,
    }]);
    const say = await session.step();
    assertObjectMatch(say![0], { text: "退場後に再登場。" });
    assertEquals(await session.step(), null);
  } finally {
    session.close();
  }
});

Deno.test("authoring runtime: character tags reach signed plugins and produce character parts", async () => {
  const scenario = parseScenario([
    "{{# label: start }}",
    "@char kuu base^=characters/Kuu/Kuu.png eye^=characters/Kuu/Kuu_blink.png",
    "@char pom layer^=fg base^=characters/Pom/Pom.png",
    "@char kuu base^=characters/Kuu/smile.png",
    "@blink kuu eye^=false",
    "こんにちは。",
    "{{# choice}}",
    "- 次へ -> end",
    "{{ end }}",
    "{{ end }}",
    "{{# label: end }}",
    "おしまい。",
    "{{ end }}",
  ].join("\n"));
  const session = new ScenarioSession();
  try {
    await session.loadScenario(scenario, "start");
    const first = await session.step();
    assertEquals(first?.length, 3);
    assertObjectMatch(first![0], {
      type: "UpsertNode",
      parentId: "fc-layer-mid",
      nodeId: "fc-char-kuu",
      tag: "div",
      className: "fc-character-box",
    });
    assertEquals(first!.slice(1), [
      {
        type: "UpsertNode",
        parentId: "fc-char-kuu",
        nodeId: "fc-char-kuu-part-base",
        tag: "img",
        src: "characters/Kuu/Kuu.png",
        className: "fc-character-part fc-part-base",
      },
      {
        type: "UpsertNode",
        parentId: "fc-char-kuu",
        nodeId: "fc-char-kuu-part-eye",
        tag: "img",
        src: "characters/Kuu/Kuu_blink.png",
        className: "fc-character-part fc-part-eye",
      },
    ]);
    const second = await session.step();
    assertEquals(second?.length, 2);
    assertObjectMatch(second![0], { parentId: "fc-layer-fg", nodeId: "fc-char-pom" });
    assertObjectMatch(second![1], {
      nodeId: "fc-char-pom-part-base",
      src: "characters/Pom/Pom.png",
    });
    const update = await session.step();
    assertEquals(update?.length, 2);
    assertObjectMatch(update![1], {
      type: "UpsertNode",
      nodeId: "fc-char-kuu-part-base",
      src: "characters/Kuu/smile.png",
    });
    assertEquals(await session.step(), [{
      type: "ToggleClass",
      nodeId: "fc-char-kuu-part-eye",
      className: "fc-blink-anim",
      force: false,
    }]);
    const say = await session.step();
    assertObjectMatch(say![0], { type: "AppendNode", text: "こんにちは。" });
    await session.step();
    assertEquals(session.currentIndex, 5);
    session.provideInput("end");
    await session.step();
    assertEquals(session.currentLabel, "end");
    const end = await session.step();
    assertObjectMatch(end![0], { text: "おしまい。" });
    assertEquals(await session.step(), null);
  } finally {
    session.close();
  }
});
