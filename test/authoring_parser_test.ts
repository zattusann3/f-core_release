import { assertEquals, assertThrows } from "jsr:@std/assert";
import {
  parseAuthoringLine,
  parseAuthoringScenario,
  parseRubyText,
} from "../src/parser/authoring.ts";

Deno.test("parseAuthoringLine: clear takes exactly one supported visual layer", () => {
  for (const layer of ["bg", "mid", "fg"] as const) {
    assertEquals(parseAuthoringLine(`@clear\t${layer}  `), { type: "clear", layer });
  }
  for (
    const line of [
      "@clear",
      "@clear message",
      "@clear system",
      "@clear all",
      "@clear MID",
      "@clear #fc-layer-mid",
      "@clear mid fg",
      "@clear mid part^=eye",
    ]
  ) {
    assertThrows(() => parseAuthoringLine(line), Error, "parse error");
  }
});

Deno.test("parseAuthoringLine: hide takes exactly one safe character ID", () => {
  assertEquals(parseAuthoringLine("@hide kuu"), { type: "hide", characterId: "kuu" });
  assertEquals(parseAuthoringLine("@hide\tkuu_2-Alt  "), {
    type: "hide",
    characterId: "kuu_2-Alt",
  });
  for (
    const line of [
      "@hide",
      "@hide kuu pom",
      "@hide kuu part^=eye",
      "@hide ../kuu",
      "@hide #kuu",
      `@hide ${"a".repeat(65)}`,
    ]
  ) {
    assertThrows(() => parseAuthoringLine(line), Error, "parse error");
  }
});

Deno.test("parseAuthoringLine: accepts asset paths without inferring aliases or extensions", () => {
  assertEquals(parseAuthoringLine("@char kuu layer^=fg base^=characters/Kuu/Kuu.png eye^=open"), {
    type: "overlay",
    characterId: "kuu",
    layer: "fg",
    parts: [
      { part: "base", src: "characters/Kuu/Kuu.png" },
      { part: "eye", src: "open" },
    ],
  });
});

Deno.test("parseAuthoringLine: validates paths separately from identifiers and settings", () => {
  for (
    const src of [
      "",
      "../Kuu.png",
      "characters/../Kuu.png",
      "/Kuu.png",
      "//host/Kuu.png",
      "https://host/Kuu.png",
      "data:image/png;base64,abc",
      "characters\\Kuu.png",
      "characters//Kuu.png",
      "characters/./Kuu.png",
      "Kuu.png?x=1",
      "%2e%2e/Kuu.png",
      "Kuu.png#base",
      '"Kuu.png"',
      "a".repeat(257),
    ]
  ) {
    assertThrows(() => parseAuthoringLine(`@char kuu base^=${src}`), Error, "parse error");
  }
  for (
    const line of [
      "@char kuu/evil base^=Kuu.png",
      "@char kuu base/path^=Kuu.png",
      "@char kuu layer^=fg.png base^=Kuu.png",
      "@blink kuu eye^=true.png",
      "@char kuu layer^=mid",
      `@char kuu ${Array.from({ length: 33 }, (_, i) => `p${i}^=Kuu.png`).join(" ")}`,
    ]
  ) {
    assertThrows(() => parseAuthoringLine(line), Error, "parse error");
  }
});

Deno.test("parseAuthoringScenario: translates char, blink, and ruby text", () => {
  const input = [
    "@char kuu base^=smile eye^=open",
    "@blink kuu eye^=true",
    "|東京都《とうきょうと》|品川区《しながわく》は今日も晴れだ。",
  ].join("\n");

  assertEquals(parseAuthoringScenario(input), [
    {
      type: "overlay",
      characterId: "kuu",
      layer: "mid",
      parts: [
        { part: "base", src: "smile" },
        { part: "eye", src: "open" },
      ],
    },
    {
      type: "blink",
      characterId: "kuu",
      part: "eye",
      enabled: true,
    },
    {
      type: "text",
      segments: [
        { text: "東京都", ruby: "とうきょうと" },
        { text: "品川区", ruby: "しながわく" },
        { text: "は今日も晴れだ。" },
      ],
    },
  ]);
});

Deno.test("parseAuthoringLine: accepts char layer attribute without turning it into a part", () => {
  assertEquals(parseAuthoringLine("@char kuu layer^=fg base^=smile"), {
    type: "overlay",
    characterId: "kuu",
    layer: "fg",
    parts: [
      { part: "base", src: "smile" },
    ],
  });
});

Deno.test("parseAuthoringLine: rejects malformed assignment tokens", () => {
  assertThrows(
    () => parseAuthoringLine("@char kuu base=bad eye^=open"),
    Error,
    "parse error",
  );
  assertThrows(
    () => parseAuthoringLine("@char kuu base:smile"),
    Error,
    "parse error",
  );
});

Deno.test("parseAuthoringLine: treats indented at mark as text", () => {
  assertEquals(parseAuthoringLine("  @char kuu base^=smile"), {
    type: "text",
    segments: [
      { text: "  @char kuu base^=smile" },
    ],
  });
});

Deno.test("parseRubyText: leaves malformed ruby markup as plain text", () => {
  assertEquals(parseRubyText("|東京都品川区《とうきょうとしながわく"), [
    { text: "|東京都品川区《とうきょうとしながわく" },
  ]);
});

Deno.test("parseAuthoringLine: rejects unsafe tokens and invalid commands", () => {
  assertThrows(
    () => parseAuthoringLine("@char kuu/evil base^=smile"),
    Error,
    "parse error",
  );
  assertThrows(
    () => parseAuthoringLine(`@char ${"a".repeat(65)} base^=smile`),
    Error,
    "parse error",
  );
  assertThrows(
    () => parseAuthoringLine("@char kuu base^=smile eye^=open eye^=closed"),
    Error,
    "parse error",
  );
  assertThrows(
    () => parseAuthoringLine("@blink kuu eye^=maybe"),
    Error,
    "parse error",
  );
  assertThrows(
    () => parseAuthoringLine("@unknown kuu base^=smile"),
    Error,
    "parse error",
  );
});
