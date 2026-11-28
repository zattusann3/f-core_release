export const PLUGIN_ALLOWLIST = [
  "asset",
  "choice",
  "clear",
  "effect",
  "hide",
  "menu",
  "overlay",
  "say",
  "set",
  "blink",
] as const;

export type AllowlistedPluginOp = (typeof PLUGIN_ALLOWLIST)[number];
