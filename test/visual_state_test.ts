import { assert, assertEquals, assertThrows } from "jsr:@std/assert";
import { ScenarioSession } from "../src/session.ts";
import { parseScenario } from "../src/parser.ts";
import { reduceVisualState, validateVisualTree } from "../src/visual_state.ts";
import type { RenderCommand } from "../src/types.ts";

Deno.test("visual save: Kuu base/eyes/lips, blinking, transforms and background survive load", async () => {
  const scenario = parseScenario(`{{# label: start }}
{{ @asset type="bg" src="room.png" }}
@char kuu base^=characters/Kuu/Kuu.png eye^=characters/Kuu/eye.png lip^=characters/Kuu/lip.png
@blink kuu eye^=true
@say[normal,box=main,interval=30] 保存する台詞。
@hide kuu
通常。
{{ end }}`);
  const source = new ScenarioSession();
  const restored = new ScenarioSession();
  try {
    await source.loadScenario(scenario, "start");
    for (let i = 0; i < 4; i++) await source.step();
    const before = source.getVisualRenderCommands();
    assertEquals(before.length, 5);
    const saved = source.exportSaveData();
    await restored.loadScenario(scenario, "start");
    restored.importSaveData(saved);
    assertEquals(restored.getVisualRenderCommands(), before);
    const eye = before.find((command) =>
      "nodeId" in command && command.nodeId === "fc-char-kuu-part-eye"
    );
    assert(eye && "className" in eye && eye.className?.includes("fc-blink-anim"));
    assertEquals(restored.runtimeState.vars.last_say_box, "main");
    await restored.step(); // hide removes all children, not just base
    assertEquals(restored.getVisualRenderCommands().length, 1);
    source.importSaveData(restored.exportSaveData());
    assertEquals(source.getVisualRenderCommands().length, 1);
    // Caller mutation cannot damage the Host-owned snapshot.
    before.length = 0;
    assertEquals(restored.getVisualRenderCommands().length, 1);
  } finally {
    source.close();
    restored.close();
  }
});

Deno.test("visual state: part deletion, layer move, style/source updates and clear are reduced", () => {
  const nodes = reduceVisualState([], [
    {
      type: "UpsertNode",
      parentId: "fc-layer-mid",
      nodeId: "kuu",
      tag: "div",
      cssVars: { "--fc-character-x": "20%" },
    },
    {
      type: "UpsertNode",
      parentId: "kuu",
      nodeId: "eye",
      tag: "img",
      src: "eye.png",
      className: "fc-eye",
    },
    { type: "ToggleClass", nodeId: "eye", className: "fc-blink-anim", force: true },
    { type: "UpdateNodeSrc", nodeId: "eye", src: "eye2.png" },
    { type: "UpdateCSSVars", nodeId: "kuu", cssVars: { "--fc-character-scale": 2 } },
    { type: "UpdateCSSVar", targetId: "kuu", vars: { "--fc-character-x": "30%" } },
    { type: "UpsertNode", parentId: "fc-layer-fg", nodeId: "kuu", tag: "div" },
  ]);
  assertEquals(nodes[0].parentId, "fc-layer-fg");
  assertEquals(nodes[0].cssVars, { "--fc-character-x": "30%", "--fc-character-scale": 2 });
  assertEquals(nodes[1].src, "eye2.png");
  assertEquals(nodes[1].className, "fc-eye fc-blink-anim");
  assertEquals(validateVisualTree(nodes), nodes);
  const off = reduceVisualState(nodes, [{
    type: "ToggleClass",
    nodeId: "eye",
    className: "fc-blink-anim",
    force: false,
  }]);
  assertEquals(off[1].className, "fc-eye");
  assertEquals(nodes[1].className, "fc-eye fc-blink-anim");
  assertEquals(reduceVisualState(off, [{ type: "RemoveNode", nodeId: "eye" }]).length, 1);
  assertEquals(
    reduceVisualState(nodes, [{ type: "ClearSubtree", targetId: "fc-layer-mid" }]),
    nodes,
  );
  assertEquals(reduceVisualState(nodes, [{ type: "ClearSubtree", targetId: "fc-layer-fg" }]), []);
  assertEquals(reduceVisualState(nodes, [{ type: "RemoveNode", nodeId: "kuu" }]), []);
  // Replacing a container tag discards the old children just like the renderer.
  assertEquals(
    reduceVisualState(nodes, [{
      type: "UpsertNode",
      parentId: "fc-layer-fg",
      nodeId: "kuu",
      tag: "span",
    }]).length,
    1,
  );
});

Deno.test("visual save: legacy compatibility and malformed snapshot rejection are atomic", async () => {
  const session = new ScenarioSession();
  try {
    await session.loadScenario({ start: [{ op: "say", args: { text: "x" } }] }, "start");
    const old = JSON.parse(session.exportSaveData());
    delete old.visualState;
    old.vars.last_bg_asset = "room.png";
    session.importSaveData(JSON.stringify(old));
    assertEquals(session.getVisualRenderCommands(), [{
      type: "UpsertNode",
      parentId: "fc-layer-bg",
      nodeId: "fc-bg-restored",
      tag: "img",
      src: "room.png",
    }]);
    const baseline = session.exportSaveData();
    const node: RenderCommand = {
      type: "UpsertNode",
      parentId: "fc-layer-mid",
      nodeId: "kuu",
      tag: "img",
      src: "kuu.png",
    };
    for (
      const visualState of [
        null,
        {},
        [node, node],
        [{ ...node, parentId: "fc-layer-system" }],
        [{ ...node, nodeId: "fc-layer-message" }],
        [{ ...node, src: "https://evil/x.png" }],
        [{ ...node, parentId: "missing" }],
        [{ ...node, nodeId: "fc-stage" }],
        [{ type: "ClearSubtree", targetId: "fc-layer-bg" }],
        Array(129).fill(node),
      ]
    ) {
      assertThrows(() =>
        session.importSaveData(JSON.stringify({ ...JSON.parse(baseline), visualState }))
      );
      assertEquals(session.exportSaveData(), baseline);
    }
    session.importSaveData(JSON.stringify({ ...JSON.parse(baseline), visualState: [] }));
    assertEquals(session.getVisualRenderCommands(), []); // authoritative clear, no stale vars revival
  } finally {
    session.close();
  }
});

Deno.test("visual save: signed clear, multiple characters and re-entry stay consistent", async () => {
  const scenario = parseScenario(`{{# label: start }}
@char kuu base^=Kuu.png eye^=eye.png
@blink kuu eye^=true
@char pom base^=Pom.png
@hide kuu
@clear mid
@char kuu base^=Kuu.png eye^=eye.png
@blink kuu eye^=true
{{ end }}`);
  const session = new ScenarioSession();
  const restored = new ScenarioSession();
  try {
    await session.loadScenario(scenario, "start");
    await restored.loadScenario(scenario, "start");
    for (const count of [3, 3, 5, 2, 0, 3, 3]) {
      await session.step();
      const snapshot = session.getVisualRenderCommands();
      assertEquals(snapshot.length, count);
      restored.importSaveData(session.exportSaveData());
      assertEquals(restored.getVisualRenderCommands(), snapshot);
    }
    await session.loadScenario(scenario, "start");
    assertEquals(session.getVisualRenderCommands(), []);
  } finally {
    session.close();
    restored.close();
  }
});
