import { assert, assertEquals, assertRejects } from "jsr:@std/assert";
import {
  checkStartupSignature,
  StartupCheckError,
  startupFailureMessage,
  startupStage,
} from "../src/host/startup_check.ts";
Deno.test("startup check: real signed manifest is verified and unsupported WebCrypto is distinguished", async () => {
  await checkStartupSignature();
  const unsupported = await assertRejects(() =>
    checkStartupSignature(async () => {
      throw new DOMException("private diagnostic", "NotSupportedError");
    }), StartupCheckError);
  assertEquals(unsupported.code, "ED25519_UNSUPPORTED");
  assert(startupFailureMessage(unsupported).includes("[ED25519_UNSUPPORTED]"));
  const invalid = await assertRejects(
    () => checkStartupSignature(async () => false),
    StartupCheckError,
  );
  assertEquals(invalid.code, "MANIFEST_CHECK_FAILED");
  const other = await assertRejects(() =>
    checkStartupSignature(async () => {
      throw Error("private path");
    }), StartupCheckError);
  assertEquals(other.code, "MANIFEST_CHECK_FAILED");
  assert(!startupFailureMessage(other).includes("private"));
  assert(startupFailureMessage(Error("secret")).includes("[START_FAILED]"));
});

Deno.test("startup check: failure stage is visible without exposing the original exception", async () => {
  const error = await assertRejects(() =>
    startupStage("PLAYBACK_START_FAILED", () => {
      throw Error("private path");
    }), StartupCheckError);
  assert(startupFailureMessage(error).includes("[PLAYBACK_START_FAILED]"));
  assert(!startupFailureMessage(error).includes("private"));
});
