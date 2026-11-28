import { assertEquals, assertThrows } from "jsr:@std/assert";
import { parseScenario } from "../src/parser.ts";

Deno.test("parseScenario: clear lowers inside labels and preserves literal text", () => {
  assertEquals(
    parseScenario([
      "@clear invalid_outside_label",
      "{{# label: start }}",
      "@clear bg",
      "@clear mid",
      "@clear fg",
      "  @clear mid",
      "@clearance",
      "{{ end }}",
    ].join("\n")),
    {
      start: [
        { op: "clear", args: { layer: "bg" } },
        { op: "clear", args: { layer: "mid" } },
        { op: "clear", args: { layer: "fg" } },
        { op: "say", args: { text: "  @clear mid" } },
        { op: "say", args: { text: "@clearance" } },
      ],
    },
  );
  for (const line of ["@clear", "@clear message", "@clear mid fg", "@clear mid part^=eye"]) {
    assertThrows(
      () => parseScenario(`{{# label: start }}\n${line}\n{{ end }}`),
      Error,
      "parse error",
    );
  }
});

Deno.test("parseScenario: hide lowers to a character command and preserves literal text", () => {
  assertEquals(
    parseScenario([
      "@hide ../ignored",
      "{{# label: start }}",
      "@hide kuu",
      "  @hide kuu",
      "@hideaway",
      "{{ end }}",
    ].join("\n")),
    {
      start: [
        { op: "hide", args: { characterId: "kuu" } },
        { op: "say", args: { text: "  @hide kuu" } },
        { op: "say", args: { text: "@hideaway" } },
      ],
    },
  );
  for (const line of ["@hide", "@hide kuu extra", "@hide kuu part^=lip", "@hide ../kuu"]) {
    assertThrows(
      () => parseScenario(`{{# label: start }}\n${line}\n{{ end }}`),
      Error,
      "parse error",
    );
  }
});

Deno.test("parseScenario: mixes authoring commands with existing scenario syntax", () => {
  const parsed = parseScenario([
    "@char ignored base^=../ignored.png",
    "{{# label: start }}",
    "@char kuu base^=characters/Kuu/Kuu.png eye^=characters/Kuu/Kuu_blink.png",
    "@blink kuu eye^=true",
    '{{ @effect type="color" targetId="fc-layer-message" value="#ffffff" }}',
    "```fcore:set",
    '{"target":"hp","expression":"1"}',
    "```",
    "@release old.png",
    "|東京都品川区《とうきょうとしながわく》",
    "  @char this is literal text",
    "@someone hello",
    "@character hello",
    "{{# choice}}",
    "- 次へ -> end",
    "{{ end }}",
    "{{ end }}",
    "{{# label: end }}",
    "Done.",
    "{{ end }}",
  ].join("\n"));
  assertEquals(parsed.start, [
    {
      op: "overlay",
      args: {
        characterId: "kuu",
        layer: "mid",
        parts: [
          { part: "base", src: "characters/Kuu/Kuu.png" },
          { part: "eye", src: "characters/Kuu/Kuu_blink.png" },
        ],
      },
    },
    { op: "blink", args: { characterId: "kuu", part: "eye", enabled: true } },
    { op: "effect", args: { type: "color", targetId: "fc-layer-message", value: "#ffffff" } },
    { op: "set", args: { target: "hp", expression: "1" } },
    { op: "release_assets", args: { ids: ["old.png"] } },
    {
      op: "say",
      args: {
        text: "東京都品川区",
        segments: [{ text: "東京都品川区", ruby: "とうきょうとしながわく" }],
      },
    },
    { op: "say", args: { text: "  @char this is literal text" } },
    { op: "say", args: { text: "@someone hello" } },
    { op: "say", args: { text: "@character hello" } },
    { op: "menu", args: { choices: [{ text: "次へ", to: "end" }] } },
  ]);
  assertEquals(parsed.end, [{ op: "say", args: { text: "Done." } }]);
});

Deno.test("parseScenario: rejects malformed recognized authoring commands", () => {
  for (
    const line of [
      "@char",
      "@char kuu",
      "@char kuu base=Kuu.png",
      "@char kuu base^=../Kuu.png",
      "@char kuu base^=a.png base^=b.png",
      "@blink",
      "@blink kuu eye^=maybe",
    ]
  ) {
    assertThrows(
      () => parseScenario(`{{# label: start }}\n${line}\n{{ end }}`),
      Error,
      "parse error",
    );
  }
});

Deno.test("parseScenario: parses label, say, and choice blocks into IR", () => {
  const markdown = `
ここにあるテキストは全て無視される（コメント扱い）

{{# label: start }}
Hello from ui channel.

{{# choice}}
- Go -> end_label
- Stay -> start
{{ end }}

{{ end }}

{{# label: end_label }}
Done.
{{ end }}
`;

  const parsed = parseScenario(markdown);

  assertEquals(parsed, {
    start: [
      { op: "say", args: { text: "Hello from ui channel." } },
      {
        op: "menu",
        args: {
          choices: [
            { text: "Go", to: "end_label" },
            { text: "Stay", to: "start" },
          ],
        },
      },
    ],
    end_label: [
      { op: "say", args: { text: "Done." } },
    ],
  });
});

Deno.test("parseScenario: ignores text outside label blocks", () => {
  const markdown = `
outside A
outside B

{{# label: only }}
inside
{{ end }}

outside C
`;

  const parsed = parseScenario(markdown);

  assertEquals(parsed, {
    only: [
      { op: "say", args: { text: "inside" } },
    ],
  });
});

Deno.test("parseScenario: parses generic inline command tags", () => {
  const markdown = `
{{# label: start }}
{{ @asset type="bg" src="test.jpg" }}
{{ end }}
`;

  const parsed = parseScenario(markdown);

  assertEquals(parsed, {
    start: [
      {
        op: "asset",
        args: {
          type: "bg",
          src: "test.jpg",
        },
      },
    ],
  });
});

Deno.test("parseScenario: parses fcore JSON command block with native value types", () => {
  const markdown = `
{{# label: start }}
\`\`\`fcore:setup_game
{"key1":"value1","key2":123,"key3":[1,2,3],"nested":{"flag":true}}
\`\`\`
{{ end }}
`;

  const parsed = parseScenario(markdown);

  assertEquals(parsed, {
    start: [
      {
        op: "setup_game",
        args: {
          key1: "value1",
          key2: 123,
          key3: [1, 2, 3],
          nested: { flag: true },
        },
      },
    ],
  });
});

Deno.test("parseScenario: parses fcore wait command block", () => {
  const markdown = `
{{# label: start }}
\`\`\`fcore:wait
{
  "target": "animation",
  "characterId": "kuu",
  "part": "base",
  "timeout": 1000
}
\`\`\`
{{ end }}
`;

  const parsed = parseScenario(markdown);

  assertEquals(parsed, {
    start: [
      {
        op: "wait",
        args: {
          target: "animation",
          characterId: "kuu",
          part: "base",
          timeout: 1000,
        },
      },
    ],
  });
});

Deno.test("parseScenario: parses fcore blink command without blinkAsset", () => {
  const markdown = `
{{# label: start }}
\`\`\`fcore:blink
{
  "baseAsset": "characters/Kuu/Kuu.png",
  "x": 20,
  "mode": "show"
}
\`\`\`
{{ end }}
`;

  const parsed = parseScenario(markdown);

  assertEquals(parsed, {
    start: [
      {
        op: "blink",
        args: {
          baseAsset: "characters/Kuu/Kuu.png",
          x: 20,
          mode: "show",
        },
      },
    ],
  });
});

Deno.test("parseScenario: rejects malformed fcore JSON block", () => {
  const markdown = `
{{# label: start }}
\`\`\`fcore:setup_game
{"key1":}
\`\`\`
{{ end }}
`;

  assertThrows(() => parseScenario(markdown), Error, "parse error");
});

Deno.test("parseScenario: rejects unterminated fcore JSON block", () => {
  const markdown = `
{{# label: start }}
\`\`\`fcore:setup_game
{"key1":"value1"}
{{ end }}
`;

  assertThrows(() => parseScenario(markdown), Error, "parse error");
});

Deno.test("parseScenario: parses @release directive as system command", () => {
  const markdown = `
{{# label: start }}
@release bg/intro.jpg [fg/hero.png],(se/click.ogg)
{{ end }}
`;

  const parsed = parseScenario(markdown);

  assertEquals(parsed, {
    start: [
      {
        op: "release_assets",
        args: {
          ids: ["bg/intro.jpg", "fg/hero.png", "se/click.ogg"],
        },
      },
    ],
  });
});

Deno.test("parseScenario: rejects @release with too many asset ids", () => {
  const ids = Array.from({ length: 33 }, (_, index) => `bg/${index}.png`).join(" ");
  const markdown = `
{{# label: start }}
@release ${ids}
{{ end }}
`;

  assertThrows(() => parseScenario(markdown), Error, "parse error");
});
