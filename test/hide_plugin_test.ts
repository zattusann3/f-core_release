import { assertEquals, assertThrows } from "jsr:@std/assert";
import { createPluginContext, type RuntimeState } from "../src/context.ts";
import { execute as hide } from "../src/plugins/hide.ts";
import { execute as overlay } from "../src/plugins/overlay.ts";
import type { PluginArgs } from "../src/types.ts";

Deno.test("hide plugin: removes the character parent of all parts without clearing other layers", () => {
  const state: RuntimeState = { vars: {}, renderCommands: [] };
  const flow = { jumpTo: null as string | null, requestedNext: false, suspended: false };
  overlay(createPluginContext(state, flow), {
    characterId: "kuu",
    parts: [
      { part: "base", src: "base.png" },
      { part: "eye", src: "eye.png" },
      { part: "lip", src: "lip.png" },
      { part: "accessory", src: "accessory.png" },
    ],
  });
  const created = state.renderCommands!;
  const box = created[0];
  assertEquals(box.type, "UpsertNode");
  for (const part of created.slice(1)) {
    if (part.type !== "UpsertNode") throw new Error("expected character part");
    assertEquals(part.parentId, "fc-char-kuu");
  }

  state.renderCommands = [];
  flow.requestedNext = false;
  hide(createPluginContext(state, flow), { characterId: "kuu" });
  assertEquals(state.renderCommands, [{ type: "RemoveNode", nodeId: "fc-char-kuu" }]);
  assertEquals(flow.requestedNext, true);
  assertEquals(state.vars, {});
});

Deno.test("hide plugin: rejects invalid targets and arbitrary DOM selectors before dispatch", () => {
  for (
    const args of [
      null,
      [],
      {},
      { characterId: 1 },
      { characterId: "" },
      { characterId: "kuu .fc-part-eye" },
      { characterId: "../kuu" },
      { characterId: "a".repeat(65) },
      { characterId: "kuu", targetId: "fc-layer-mid" },
      { characterId: "kuu", part: "eye" },
    ]
  ) {
    const state: RuntimeState = { vars: {}, renderCommands: [] };
    const flow = { jumpTo: null, requestedNext: false, suspended: false };
    assertThrows(() => hide(createPluginContext(state, flow), args as unknown as PluginArgs));
    assertEquals(state.renderCommands, []);
    assertEquals(flow.requestedNext, false);
  }
});
