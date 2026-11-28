import { assertEquals, assertThrows } from "jsr:@std/assert";
import { createPluginContext } from "../src/context.ts";
import { execute } from "../src/plugins/overlay.ts";

Deno.test("overlay plugin: upserts character box and image parts", () => {
  const state = { vars: {}, renderCommands: [] };
  const flow = { jumpTo: null as string | null, requestedNext: false, suspended: false };
  const context = createPluginContext(state, flow);

  execute(context, {
    characterId: "kuu",
    layer: "mid",
    parts: [
      { part: "base", src: "characters/Kuu/base.png" },
      { part: "eye", src: "characters/Kuu/eye_open.png" },
    ],
    x: 200,
    y: "-12%",
    scale: 1.1,
    flip: true,
  });

  assertEquals(flow.requestedNext, true);
  assertEquals(state.renderCommands, [
    {
      type: "UpsertNode",
      parentId: "fc-layer-mid",
      nodeId: "fc-char-kuu",
      tag: "div",
      className: "fc-character-box",
      cssVars: {
        "--fc-character-x": "200px",
        "--fc-character-y": "-12%",
        "--fc-character-scale": 1.1,
        "--fc-character-flip": -1,
      },
    },
    {
      type: "UpsertNode",
      parentId: "fc-char-kuu",
      nodeId: "fc-char-kuu-part-base",
      tag: "img",
      src: "characters/Kuu/base.png",
      className: "fc-character-part fc-part-base",
    },
    {
      type: "UpsertNode",
      parentId: "fc-char-kuu",
      nodeId: "fc-char-kuu-part-eye",
      tag: "img",
      src: "characters/Kuu/eye_open.png",
      className: "fc-character-part fc-part-eye",
    },
  ]);
});

Deno.test("overlay plugin: empty src removes a part", () => {
  const state = { vars: {}, renderCommands: [] };
  const flow = { jumpTo: null as string | null, requestedNext: false, suspended: false };
  const context = createPluginContext(state, flow);

  execute(context, {
    characterId: "kuu",
    parts: [{ part: "eye", src: "" }],
  });

  assertEquals(state.renderCommands, [
    {
      type: "UpsertNode",
      parentId: "fc-layer-mid",
      nodeId: "fc-char-kuu",
      tag: "div",
      className: "fc-character-box",
      cssVars: {
        "--fc-character-x": "0px",
        "--fc-character-y": "0px",
        "--fc-character-scale": 1,
        "--fc-character-flip": 1,
      },
    },
    {
      type: "RemoveNode",
      nodeId: "fc-char-kuu-part-eye",
    },
  ]);
});

Deno.test("overlay plugin: rejects unsafe tokens and assets", () => {
  const state = { vars: {}, renderCommands: [] };
  const flow = { jumpTo: null as string | null, requestedNext: false, suspended: false };
  const context = createPluginContext(state, flow);

  assertThrows(
    () =>
      execute(context, {
        characterId: "kuu .bad",
        parts: [{ part: "base", src: "base.png" }],
      }),
    Error,
    "overlay.characterId must be a safe token",
  );

  assertThrows(
    () =>
      execute(context, {
        characterId: "kuu",
        parts: [{ part: "base", src: "../base.png" }],
      }),
    Error,
    "overlay.src must be a safe asset id",
  );
});
