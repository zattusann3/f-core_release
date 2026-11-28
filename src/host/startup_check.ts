import { verifyManifestSignature } from "../manifest_crypto.ts";
import { PLUGIN_MANIFEST, PLUGIN_MANIFEST_SIGNATURE_BASE64 } from "../plugin_manifest.ts";
import { MANIFEST_VERIFY_KEY_RAW_BASE64 } from "../manifest_trust_anchor.ts";

export type StartupStage =
  | "SCENARIO_LOAD_FAILED"
  | "SCENARIO_PARSE_FAILED"
  | "PLAYBACK_START_FAILED"
  | "DISPLAY_START_FAILED";
export async function startupStage<T>(
  code: StartupStage,
  action: () => T | Promise<T>,
): Promise<T> {
  try {
    return await action();
  } catch {
    throw new StartupCheckError(code);
  }
}
export class StartupCheckError extends Error {
  constructor(readonly code: "ED25519_UNSUPPORTED" | "MANIFEST_CHECK_FAILED" | StartupStage) {
    super(code);
  }
}
/** Diagnose the same signature requirement as runtime; never skip or replace its checks. */
export async function checkStartupSignature(
  verify: () => Promise<boolean> = () =>
    verifyManifestSignature(
      PLUGIN_MANIFEST,
      PLUGIN_MANIFEST_SIGNATURE_BASE64,
      MANIFEST_VERIFY_KEY_RAW_BASE64,
    ),
): Promise<void> {
  let valid: boolean;
  try {
    valid = await verify();
  } catch (error) {
    const unsupported = error instanceof Error && error.name === "NotSupportedError";
    throw new StartupCheckError(unsupported ? "ED25519_UNSUPPORTED" : "MANIFEST_CHECK_FAILED");
  }
  if (!valid) throw new StartupCheckError("MANIFEST_CHECK_FAILED");
}
export function startupFailureMessage(error: unknown): string {
  if (error instanceof StartupCheckError) {
    const messages: Record<StartupCheckError["code"], string> = {
      ED25519_UNSUPPORTED: "署名検証に必要な暗号機能を利用できません（互換処理も失敗）。",
      MANIFEST_CHECK_FAILED: "プラグインの署名確認に失敗しました。",
      SCENARIO_LOAD_FAILED: "シナリオを読み込めませんでした。",
      SCENARIO_PARSE_FAILED: "シナリオを解析できませんでした。",
      PLAYBACK_START_FAILED: "シナリオの初期実行に失敗しました。",
      DISPLAY_START_FAILED: "初期画面を描画できませんでした。",
    };
    return `開始できません：${messages[error.code]} [${error.code}]`;
  }
  return "開始処理に失敗しました。再試行するにはクリックしてください。 [START_FAILED]";
}
