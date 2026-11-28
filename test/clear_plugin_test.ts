import { assertEquals, assertThrows } from "jsr:@std/assert";
import { createPluginContext, type RuntimeState } from "../src/context.ts";
import { execute as clear } from "../src/plugins/clear.ts";
import type { PluginArgs } from "../src/types.ts";

Deno.test("clear plugin: targets only the selected visual layer and preserves scenario variables", () => {
  for (const layer of ["bg", "mid", "fg"]) {
    const state: RuntimeState = { vars: { last_say: "keep", score: 3 }, renderCommands: [] };
    const flow = { jumpTo: null, requestedNext: false, suspended: false };
    clear(createPluginContext(state, flow), { layer });
    assertEquals(state.renderCommands, [{ type: "ClearSubtree", targetId: `fc-layer-${layer}` }]);
    assertEquals(state.vars, { last_say: "keep", score: 3 });
    assertEquals(flow, { jumpTo: null, requestedNext: true, suspended: false });
  }
});

Deno.test("clear plugin: rejects UI layers, arbitrary targets, and extra arguments before dispatch", () => {
  for (
    const args of [
      null,
      [],
      {},
      { layer: 1 },
      { layer: "" },
      { layer: "message" },
      { layer: "system" },
      { layer: "all" },
      { layer: "MID" },
      { layer: " mid" },
      { layer: "fc-layer-mid" },
      { layer: "../mid" },
      { layer: "#fc-layer-mid" },
      { layer: "__proto__" },
      { layer: "mid", targetId: "fc-layer-message" },
      { layer: "mid", characterId: "kuu" },
    ]
  ) {
    const state: RuntimeState = { vars: {}, renderCommands: [] };
    const flow = { jumpTo: null, requestedNext: false, suspended: false };
    assertThrows(() => clear(createPluginContext(state, flow), args as unknown as PluginArgs));
    assertEquals(state.renderCommands, []);
    assertEquals(flow.requestedNext, false);
  }
});
