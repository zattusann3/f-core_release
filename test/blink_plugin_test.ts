import { assertEquals, assertThrows } from "jsr:@std/assert";
import { createPluginContext } from "../src/context.ts";
import { execute } from "../src/plugins/blink.ts";

Deno.test("blink plugin: toggles animation class on a character part", () => {
  const state = { vars: {}, renderCommands: [] };
  const flow = { jumpTo: null as string | null, requestedNext: false, suspended: false };
  const context = createPluginContext(state, flow);

  execute(context, {
    characterId: "kuu",
    part: "eye",
    enabled: true,
  });

  assertEquals(flow.requestedNext, true);
  assertEquals(state.renderCommands, [
    {
      type: "ToggleClass",
      nodeId: "fc-char-kuu-part-eye",
      className: "fc-blink-anim",
      force: true,
    },
  ]);
});

Deno.test("blink plugin: disables animation class on a character part", () => {
  const state = { vars: {}, renderCommands: [] };
  const flow = { jumpTo: null as string | null, requestedNext: false, suspended: false };
  const context = createPluginContext(state, flow);

  execute(context, {
    characterId: "kuu",
    part: "eye",
    enabled: false,
  });

  assertEquals(state.renderCommands, [
    {
      type: "ToggleClass",
      nodeId: "fc-char-kuu-part-eye",
      className: "fc-blink-anim",
      force: false,
    },
  ]);
});

Deno.test("blink plugin: emits stacked base and blink image nodes", () => {
  const state = { vars: {}, renderCommands: [] };
  const flow = { jumpTo: null as string | null, requestedNext: false, suspended: false };
  const context = createPluginContext(state, flow);

  execute(context, {
    baseAsset: "characters/Kuu/Kuu.png",
    blinkAsset: "characters/Kuu/Kuu_blink.png",
    zBase: 12,
    zBlink: 32,
  });

  assertEquals(flow.requestedNext, true);
  assertEquals(flow.jumpTo, null);
  assertEquals(flow.suspended, false);
  assertEquals(state.renderCommands, [
    {
      type: "ClearSubtree",
      targetId: "fc-layer-mid",
    },
    {
      type: "AppendNode",
      parentId: "fc-layer-mid",
      nodeId: "fc-blink-base",
      tag: "img",
      src: "characters/Kuu/Kuu.png",
      className: "fc-blink-node fc-blink-base",
      cssVars: {
        "--fc-blink-z": 12,
        "--fc-blink-x": "0px",
        "--fc-blink-y": "0px",
        "--fc-blink-scale": 1,
        "--fc-blink-rotate": "0deg",
        "--fc-blink-hue": "0deg",
        "--fc-blink-duration": "0ms",
      },
    },
    {
      type: "AppendNode",
      parentId: "fc-layer-mid",
      nodeId: "fc-blink-overlay",
      tag: "img",
      src: "characters/Kuu/Kuu_blink.png",
      className: "fc-blink-node fc-blink-anim",
      cssVars: {
        "--fc-blink-z": 32,
        "--fc-blink-x": "0px",
        "--fc-blink-y": "0px",
        "--fc-blink-scale": 1,
        "--fc-blink-rotate": "0deg",
        "--fc-blink-hue": "0deg",
        "--fc-blink-duration": "0ms",
      },
    },
  ]);
});

Deno.test("blink plugin: applies default z order", () => {
  const state = { vars: {}, renderCommands: [] };
  const flow = { jumpTo: null as string | null, requestedNext: false, suspended: false };
  const context = createPluginContext(state, flow);

  execute(context, {
    baseAsset: "base.png",
    blinkAsset: "blink.png",
  });

  assertEquals(state.renderCommands[1], {
    type: "AppendNode",
    parentId: "fc-layer-mid",
    nodeId: "fc-blink-base",
    tag: "img",
    src: "base.png",
    className: "fc-blink-node fc-blink-base",
    cssVars: {
      "--fc-blink-z": 10,
      "--fc-blink-x": "0px",
      "--fc-blink-y": "0px",
      "--fc-blink-scale": 1,
      "--fc-blink-rotate": "0deg",
      "--fc-blink-hue": "0deg",
      "--fc-blink-duration": "0ms",
    },
  });
  assertEquals(state.renderCommands[2], {
    type: "AppendNode",
    parentId: "fc-layer-mid",
    nodeId: "fc-blink-overlay",
    tag: "img",
    src: "blink.png",
    className: "fc-blink-node fc-blink-anim",
    cssVars: {
      "--fc-blink-z": 30,
      "--fc-blink-x": "0px",
      "--fc-blink-y": "0px",
      "--fc-blink-scale": 1,
      "--fc-blink-rotate": "0deg",
      "--fc-blink-hue": "0deg",
      "--fc-blink-duration": "0ms",
    },
  });
});

Deno.test("blink plugin: wraps parts when characterId is provided", () => {
  const state = { vars: {}, renderCommands: [] };
  const flow = { jumpTo: null as string | null, requestedNext: false, suspended: false };
  const context = createPluginContext(state, flow);

  execute(context, {
    baseAsset: "base.png",
    blinkAsset: "blink.png",
    characterId: "kuu",
  });

  const commands = state.renderCommands as Array<Record<string, unknown>>;
  assertEquals(commands[1], {
    type: "AppendNode",
    parentId: "fc-layer-mid",
    nodeId: "fc-char-kuu",
    tag: "div",
    className: "fc-character-box fc-blink-character",
  });
  assertEquals(commands[2]?.["parentId"], "fc-char-kuu");
  assertEquals(commands[2]?.["className"], "fc-blink-node fc-blink-base fc-part-base");
  assertEquals(commands[3]?.["parentId"], "fc-char-kuu");
  assertEquals(commands[3]?.["className"], "fc-blink-node fc-blink-anim fc-part-eye");
});

Deno.test("blink plugin: renders base-only node when blinkAsset is omitted", () => {
  const state = { vars: {}, renderCommands: [] };
  const flow = { jumpTo: null as string | null, requestedNext: false, suspended: false };
  const context = createPluginContext(state, flow);

  execute(context, {
    baseAsset: "base.png",
    x: 12,
    y: "-4%",
    scale: 1.2,
    rotate: 5,
    hue: "-10deg",
    duration: 300,
    zBase: 15,
  });

  assertEquals(flow.requestedNext, true);
  assertEquals(state.renderCommands, [
    {
      type: "ClearSubtree",
      targetId: "fc-layer-mid",
    },
    {
      type: "AppendNode",
      parentId: "fc-layer-mid",
      nodeId: "fc-blink-base",
      tag: "img",
      src: "base.png",
      className: "fc-blink-node fc-blink-base",
      cssVars: {
        "--fc-blink-z": 15,
        "--fc-blink-x": "12px",
        "--fc-blink-y": "-4%",
        "--fc-blink-scale": 1.2,
        "--fc-blink-rotate": "5deg",
        "--fc-blink-hue": "-10deg",
      },
    },
  ]);
});

Deno.test("blink plugin: emits xy coordinate css vars", () => {
  const state = { vars: {}, renderCommands: [] };
  const flow = { jumpTo: null as string | null, requestedNext: false, suspended: false };
  const context = createPluginContext(state, flow);

  execute(context, {
    baseAsset: "base.png",
    blinkAsset: "blink.png",
    x: 24,
    y: "-12%",
  });

  assertEquals(state.renderCommands[1], {
    type: "AppendNode",
    parentId: "fc-layer-mid",
    nodeId: "fc-blink-base",
    tag: "img",
    src: "base.png",
    className: "fc-blink-node fc-blink-base",
    cssVars: {
      "--fc-blink-z": 10,
      "--fc-blink-x": "24px",
      "--fc-blink-y": "-12%",
      "--fc-blink-scale": 1,
      "--fc-blink-rotate": "0deg",
      "--fc-blink-hue": "0deg",
      "--fc-blink-duration": "0ms",
    },
  });
  assertEquals(state.renderCommands[2], {
    type: "AppendNode",
    parentId: "fc-layer-mid",
    nodeId: "fc-blink-overlay",
    tag: "img",
    src: "blink.png",
    className: "fc-blink-node fc-blink-anim",
    cssVars: {
      "--fc-blink-z": 30,
      "--fc-blink-x": "24px",
      "--fc-blink-y": "-12%",
      "--fc-blink-scale": 1,
      "--fc-blink-rotate": "0deg",
      "--fc-blink-hue": "0deg",
      "--fc-blink-duration": "0ms",
    },
  });
});

Deno.test("blink plugin: emits transform, hue, and duration css vars", () => {
  const state = { vars: {}, renderCommands: [] };
  const flow = { jumpTo: null as string | null, requestedNext: false, suspended: false };
  const context = createPluginContext(state, flow);

  execute(context, {
    baseAsset: "base.png",
    blinkAsset: "blink.png",
    scale: 1.25,
    rotate: 15,
    hue: "-30deg",
    duration: 250,
  });

  assertEquals(state.renderCommands[1], {
    type: "AppendNode",
    parentId: "fc-layer-mid",
    nodeId: "fc-blink-base",
    tag: "img",
    src: "base.png",
    className: "fc-blink-node fc-blink-base",
    cssVars: {
      "--fc-blink-z": 10,
      "--fc-blink-x": "0px",
      "--fc-blink-y": "0px",
      "--fc-blink-scale": 1.25,
      "--fc-blink-rotate": "15deg",
      "--fc-blink-hue": "-30deg",
      "--fc-blink-duration": "250ms",
    },
  });
  assertEquals(state.renderCommands[2], {
    type: "AppendNode",
    parentId: "fc-layer-mid",
    nodeId: "fc-blink-overlay",
    tag: "img",
    src: "blink.png",
    className: "fc-blink-node fc-blink-anim",
    cssVars: {
      "--fc-blink-z": 30,
      "--fc-blink-x": "0px",
      "--fc-blink-y": "0px",
      "--fc-blink-scale": 1.25,
      "--fc-blink-rotate": "15deg",
      "--fc-blink-hue": "-30deg",
      "--fc-blink-duration": "250ms",
    },
  });
});

Deno.test("blink plugin: update mode emits css var updates only", () => {
  const state = { vars: {}, renderCommands: [] };
  const flow = { jumpTo: null as string | null, requestedNext: false, suspended: false };
  const context = createPluginContext(state, flow);

  execute(context, {
    baseAsset: "base.png",
    blinkAsset: "blink.png",
    mode: "update",
    x: 30,
    y: "2vh",
    scale: 0.75,
    rotate: "-10deg",
    hue: 45,
    duration: 300,
    zBase: 99,
    zBlink: 100,
  });

  assertEquals(flow.requestedNext, true);
  assertEquals(state.renderCommands, [
    {
      type: "UpdateCSSVars",
      nodeId: "fc-blink-base",
      cssVars: {
        "--fc-blink-x": "30px",
        "--fc-blink-y": "2vh",
        "--fc-blink-scale": 0.75,
        "--fc-blink-rotate": "-10deg",
        "--fc-blink-hue": "45deg",
        "--fc-blink-duration": "300ms",
      },
    },
    {
      type: "UpdateCSSVars",
      nodeId: "fc-blink-overlay",
      cssVars: {
        "--fc-blink-x": "30px",
        "--fc-blink-y": "2vh",
        "--fc-blink-scale": 0.75,
        "--fc-blink-rotate": "-10deg",
        "--fc-blink-hue": "45deg",
        "--fc-blink-duration": "300ms",
      },
    },
  ]);
});

Deno.test("blink plugin: update mode without blinkAsset updates base node only", () => {
  const state = { vars: {}, renderCommands: [] };
  const flow = { jumpTo: null as string | null, requestedNext: false, suspended: false };
  const context = createPluginContext(state, flow);

  execute(context, {
    baseAsset: "base.png",
    mode: "update",
    x: 30,
    y: "2vh",
    scale: 0.75,
    rotate: "-10deg",
    hue: 45,
    duration: 300,
  });

  assertEquals(flow.requestedNext, true);
  assertEquals(state.renderCommands, [
    {
      type: "UpdateCSSVars",
      nodeId: "fc-blink-base",
      cssVars: {
        "--fc-blink-x": "30px",
        "--fc-blink-y": "2vh",
        "--fc-blink-scale": 0.75,
        "--fc-blink-rotate": "-10deg",
        "--fc-blink-hue": "45deg",
      },
    },
  ]);
});

Deno.test("blink plugin: rejects invalid args", () => {
  const state = { vars: {}, renderCommands: [] };
  const flow = { jumpTo: null as string | null, requestedNext: false, suspended: false };
  const context = createPluginContext(state, flow);

  assertThrows(
    () =>
      execute(context, {
        baseAsset: "../base.png",
        blinkAsset: "blink.png",
      }),
    Error,
    "blink.baseAsset must be a safe asset id",
  );
  assertThrows(
    () =>
      execute(context, {
        baseAsset: "base.png",
        blinkAsset: "../blink.png",
      }),
    Error,
    "blink.blinkAsset must be a safe asset id",
  );
  assertThrows(
    () =>
      execute(context, {
        baseAsset: "base.png",
        blinkAsset: "blink.png",
        zBlink: 10000,
      }),
    Error,
    "blink.zBlink must be a finite integer",
  );
  assertThrows(
    () =>
      execute(context, {
        baseAsset: "base.png",
        blinkAsset: "blink.png",
        x: "url(test)",
      }),
    Error,
    "blink.x must be a safe coordinate",
  );
  assertThrows(
    () =>
      execute(context, {
        baseAsset: "base.png",
        blinkAsset: "blink.png",
        y: true,
      }),
    Error,
    "blink.y must be a safe coordinate",
  );
  assertThrows(
    () =>
      execute(context, {
        baseAsset: "base.png",
        blinkAsset: "blink.png",
        scale: 0,
      }),
    Error,
    "blink.scale must be a safe scale",
  );
  assertThrows(
    () =>
      execute(context, {
        baseAsset: "base.png",
        blinkAsset: "blink.png",
        rotate: "calc(1deg)",
      }),
    Error,
    "blink.rotate must be a safe degree",
  );
  assertThrows(
    () =>
      execute(context, {
        baseAsset: "base.png",
        blinkAsset: "blink.png",
        hue: true,
      }),
    Error,
    "blink.hue must be a safe degree",
  );
  assertThrows(
    () =>
      execute(context, {
        baseAsset: "base.png",
        blinkAsset: "blink.png",
        duration: -1,
      }),
    Error,
    "blink.duration must be a safe duration",
  );
  assertThrows(
    () =>
      execute(context, {
        baseAsset: "base.png",
        blinkAsset: "blink.png",
        mode: "replace",
      }),
    Error,
    "blink.mode must be 'show' or 'update'",
  );
});
