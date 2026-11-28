import { assertEquals, assertThrows } from "jsr:@std/assert";
import { ScenarioSession } from "../src/session.ts";
import {
  DEFAULT_MESSAGE_COLOR,
  messageStyleCommands,
  reduceMessageColor,
} from "../src/message_style.ts";

Deno.test("message color: fresh load restores saved color independently of previously played scenario", async () => {
  const scenario = {
    start: [
      { op: "effect", args: { type: "color", targetId: "fc-layer-message", value: "#ffffff" } },
      { op: "say", args: { text: "白い文字" } },
      { op: "effect", args: { type: "color", targetId: "fc-layer-message", value: "#ff0000" } },
      { op: "say", args: { text: "赤い文字" } },
    ],
  };
  const source = new ScenarioSession(), fresh = new ScenarioSession();
  try {
    await source.loadScenario(scenario, "start");
    await source.step();
    await source.step();
    const white = source.exportSaveData();
    await source.step();
    await source.step();
    const red = source.exportSaveData();
    await fresh.loadScenario(scenario, "start");
    fresh.importSaveData(white);
    assertEquals(fresh.getMessageStyleRenderCommands(), messageStyleCommands("#ffffff"));
    fresh.importSaveData(red);
    assertEquals(fresh.getMessageStyleRenderCommands(), messageStyleCommands("#ff0000"));
    fresh.importSaveData(white);
    assertEquals(fresh.getMessageStyleRenderCommands(), messageStyleCommands("#ffffff"));
    const old = JSON.parse(white);
    delete old.messageTextColor;
    fresh.importSaveData(JSON.stringify(old));
    assertEquals(
      fresh.getMessageStyleRenderCommands(),
      messageStyleCommands(DEFAULT_MESSAGE_COLOR),
    );
    for (const bad of [null, [], {}, 42, "x".repeat(4097), "red\n"]) {
      assertThrows(() => fresh.importSaveData(JSON.stringify({ ...old, messageTextColor: bad })));
    }
    await fresh.loadScenario(scenario, "start");
    assertEquals(
      fresh.getMessageStyleRenderCommands(),
      messageStyleCommands(DEFAULT_MESSAGE_COLOR),
    );
  } finally {
    source.close();
    fresh.close();
  }
});
Deno.test("message color: only the fixed message-layer variable is tracked", () => {
  assertEquals(
    reduceMessageColor("white", [
      { type: "UpdateCSSVar", targetId: "fc-layer-bg", vars: { "--fc-text-color": "red" } },
      { type: "UpdateCSSVar", targetId: "fc-layer-message", vars: { "--fc-shake-intensity": 1 } },
    ]),
    "white",
  );
  assertEquals(
    reduceMessageColor("white", [{
      type: "UpdateCSSVars",
      nodeId: "fc-layer-message",
      cssVars: { "--fc-text-color": "rgb(10, 20, 30)" },
    }]),
    "rgb(10, 20, 30)",
  );
});
