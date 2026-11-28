import { assertEquals } from "jsr:@std/assert";
import {
  AdvanceGate,
  type AdvanceRequest,
  isAdvanceReply,
  isAdvanceRequest,
  RendererAdvanceGate,
} from "../src/advance_protocol.ts";

Deno.test("advance protocol: first operation reveals, duplicate is stable, next operation advances", async () => {
  const host = new AdvanceGate();
  const renderer = new RendererAdvanceGate();
  const viewId = host.beginView();
  host.commitView(viewId);
  renderer.setView(viewId);
  let revealing = true;
  let lastRequest!: AdvanceRequest;
  const reveal = () => {
    const was = revealing;
    revealing = false;
    return was;
  };
  const first = await host.request((request) => {
    lastRequest = request;
    host.accept(renderer.reply(request, reveal));
  });
  assertEquals(first, "revealed");
  assertEquals(renderer.reply(lastRequest, reveal)?.result, "revealed");
  assertEquals(
    await host.request((request) => host.accept(renderer.reply(request, reveal))),
    "advance",
  );
});

Deno.test("advance protocol: stale, malformed, duplicate, concurrent and lifecycle replies cannot advance", async () => {
  const host = new AdvanceGate();
  host.commitView(host.beginView());
  let request!: AdvanceRequest;
  const pending = host.request((value) => request = value);
  assertEquals(
    await host.request(() => {
      throw new Error("must not send");
    }),
    null,
  );
  host.accept({ ...request, type: "fcore.advanceResult", result: "advance", extra: true });
  host.accept({ ...request, viewId: "old", type: "fcore.advanceResult", result: "advance" });
  host.reset();
  assertEquals(await pending, null);
  host.accept({ ...request, type: "fcore.advanceResult", result: "advance" });
  assertEquals(host.viewId, null);
  const old = host.beginView();
  host.reset();
  host.commitView(old);
  assertEquals(host.viewId, null);
  const renderer = new RendererAdvanceGate();
  renderer.setView("new");
  assertEquals(
    renderer.reply(request, () => {
      throw new Error("must not reveal");
    })?.result,
    "stale",
  );
  assertEquals(
    isAdvanceRequest({ type: "fcore.advanceRequest", viewId: "x", requestId: {} }),
    false,
  );
  assertEquals(
    isAdvanceReply({ type: "fcore.advanceResult", viewId: "x", requestId: "r", result: "eval" }),
    false,
  );
});

Deno.test("advance protocol: timeout fails closed; a new view cancels preparation and pending input", async () => {
  const host = new AdvanceGate();
  host.commitView(host.beginView());
  assertEquals(await host.request(() => {}, 1), null);
  const pending = host.request(() => {});
  host.beginView();
  assertEquals(await pending, null);
  assertEquals(
    await host.request(() => {
      throw new Error("must not send");
    }),
    null,
  );
});
