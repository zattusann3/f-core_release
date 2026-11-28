import { assert, assertEquals, assertFalse, assertRejects } from "jsr:@std/assert";
import { base64ToBytes, canonicalizeManifest, verifyEd25519 } from "../src/manifest_crypto.ts";
import { PLUGIN_MANIFEST, PLUGIN_MANIFEST_SIGNATURE_BASE64 } from "../src/plugin_manifest.ts";
import { MANIFEST_VERIFY_KEY_RAW_BASE64 } from "../src/manifest_trust_anchor.ts";

const signature = base64ToBytes(PLUGIN_MANIFEST_SIGNATURE_BASE64);
const publicKey = base64ToBytes(MANIFEST_VERIFY_KEY_RAW_BASE64);
const payload = new TextEncoder().encode(canonicalizeManifest(PLUGIN_MANIFEST));
const unsupported = {
  importKey: async () => {
    throw new DOMException("unsupported", "NotSupportedError");
  },
  verify: async () => {
    throw Error("not reached");
  },
} as unknown as SubtleCrypto;
Deno.test("Ed25519 compatibility: unsupported native import verifies actual manifest and rejects tampering", async () => {
  assert(await verifyEd25519(signature, payload, publicKey, unsupported));
  const changedPayload = payload.slice();
  changedPayload[20] ^= 1;
  const changedSignature = signature.slice();
  changedSignature[0] ^= 1;
  const otherKey = publicKey.slice();
  otherKey[0] ^= 1;
  assertFalse(await verifyEd25519(signature, changedPayload, publicKey, unsupported));
  assertFalse(await verifyEd25519(changedSignature, payload, publicKey, unsupported));
  assertFalse(await verifyEd25519(signature, payload, otherKey, unsupported));
  assertFalse(await verifyEd25519(signature, payload, new Uint8Array(32), unsupported));
  assertFalse(await verifyEd25519(signature.slice(1), payload, publicKey, unsupported));
  assertFalse(await verifyEd25519(signature, payload, publicKey.slice(1), unsupported));
});
Deno.test("Ed25519 compatibility: unsupported verify falls back but native rejection and other errors do not", async () => {
  const native = {
    importKey: async () => ({}),
    verify: async () => {
      throw new DOMException("unsupported", "NotSupportedError");
    },
  } as unknown as SubtleCrypto;
  assert(await verifyEd25519(signature, payload, publicKey, native));
  const rejecting = { ...native, verify: async () => false } as unknown as SubtleCrypto;
  // A known-valid signature must remain rejected if the native verifier rejects it.
  assertFalse(await verifyEd25519(signature, payload, publicKey, rejecting));
  for (const name of ["OperationError", "DataError", "SecurityError"]) {
    const failing = {
      ...native,
      verify: async () => {
        throw new DOMException("failed", name);
      },
    } as unknown as SubtleCrypto;
    await assertRejects(
      () => verifyEd25519(signature, payload, publicKey, failing),
      DOMException,
      "failed",
    );
  }
});
Deno.test("Ed25519 compatibility: RFC8032 empty-message vector works on both backends, noncanonical S fails", async () => {
  const hex = (s: string) => new Uint8Array(s.match(/../g)!.map((x) => parseInt(x, 16)));
  const key = hex("d75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a");
  const sig = hex(
    "e5564300c360ac729086e2cc806e828a84877f1eb8e5d974d873e065224901555fb8821590a33bacc61e39701cf9b46bd25bf5f0595bbe24655141438e7a100b",
  );
  const msg = new Uint8Array();
  assertEquals(await verifyEd25519(sig, msg, key), true);
  assertEquals(await verifyEd25519(sig, msg, key, unsupported), true);
  sig.fill(255, 32);
  assertFalse(await verifyEd25519(sig, msg, key, unsupported));
});

Deno.test("Ed25519 compatibility: startup and first asset execute with native Ed25519 disabled", async () => {
  const { checkStartupSignature } = await import("../src/host/startup_check.ts");
  const { ScenarioSession } = await import("../src/session.ts");
  const subtle = crypto.subtle;
  const descriptor = Object.getOwnPropertyDescriptor(subtle, "importKey");
  const original = subtle.importKey;
  let unsupportedCalls = 0;
  const session = new ScenarioSession();
  try {
    Object.defineProperty(subtle, "importKey", {
      configurable: true,
      value: (...args: unknown[]) => {
        const algorithm = args[2] as string | { name: string };
        if ((typeof algorithm === "string" ? algorithm : algorithm.name) === "Ed25519") {
          unsupportedCalls++;
          return Promise.reject(new DOMException("unsupported", "NotSupportedError"));
        }
        return Reflect.apply(original, subtle, args);
      },
    });
    await checkStartupSignature();
    await session.loadScenario({
      start: [
        { op: "asset", args: { type: "bg", src: "sample.jpg" } },
        { op: "say", args: { text: "起動しました" } },
      ],
    }, "start");
    assert((await session.step())!.length > 0);
    assert((await session.step())!.length > 0);
    assert(unsupportedCalls >= 2);
  } finally {
    session.close();
    if (descriptor) Object.defineProperty(subtle, "importKey", descriptor);
    else Reflect.deleteProperty(subtle, "importKey");
  }
});
