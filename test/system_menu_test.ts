import { assert, assertEquals } from "jsr:@std/assert";
import { SessionActions } from "../src/host/session_actions.ts";
import { SystemMenuController } from "../src/host/system_menu.ts";
import { applyInputState, InputEpoch, rendererInputEpoch } from "../src/input_epoch.ts";
import { mountSystemMenu } from "../src/host/system_menu_view.ts";
function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

Deno.test("session actions: one lock for both operations, started/ready gates and failure recovery", async () => {
  let started = false, ready = true, fail = false, loads = 0;
  const pending = deferred();
  const actions = new SessionActions({
    ready: () => ready,
    started: () => started,
    save: () => pending.promise,
    load: async () => {
      loads++;
      if (fail) throw "missing";
    },
    notFound: (e) => e === "missing",
  });
  assertEquals((await actions.save()).status, "notStarted");
  assertEquals((await actions.load()).status, "ok");
  started = true;
  const save = actions.save();
  assert(actions.busy);
  assertEquals((await actions.load()).status, "busy");
  assertEquals((await actions.save()).status, "busy");
  pending.resolve();
  assertEquals((await save).status, "ok");
  assert(!actions.busy);
  fail = true;
  assertEquals((await actions.load()).status, "notFound");
  assert(!actions.busy);
  ready = false;
  assertEquals((await actions.load()).status, "busy");
  assertEquals(loads, 2);
});

Deno.test("session actions: thrown storage errors and broken UI subscriber do not leave the lock stuck", async () => {
  const actions = new SessionActions({
    ready: () => true,
    started: () => true,
    save: async () => {
      throw Error("private path");
    },
    load: async () => {},
    notFound: () => false,
  });
  const unsubscribe = actions.subscribe(() => {
    throw Error("view failed");
  });
  assertEquals(await actions.save(), { status: "failed" });
  assert(!actions.busy);
  unsubscribe();
  assertEquals(await actions.load(), { status: "ok" });
});

Deno.test("menu controller: blocks immediately, waits for active progression and stays open after save/load", async () => {
  const idle = deferred(), save = deferred();
  const blocks: boolean[] = [];
  let saves = 0;
  const actions = new SessionActions({
    ready: () => true,
    started: () => true,
    save: () => {
      saves++;
      return save.promise;
    },
    load: async () => {},
    notFound: () => false,
  });
  const menu = new SystemMenuController(actions, {
    idle: () => idle.promise,
    block: (b) => blocks.push(b),
  });
  const opened = menu.open();
  assert(menu.opened && menu.preparing);
  assertEquals(blocks, [true]);
  await menu.execute("save");
  assertEquals(saves, 0);
  menu.close();
  assert(menu.opened);
  idle.resolve();
  await opened;
  const saving = menu.execute("save");
  assert(menu.busy);
  menu.close();
  assert(menu.opened);
  await menu.execute("load");
  save.resolve();
  await saving;
  assertEquals(menu.result, "保存しました");
  assert(menu.opened);
  await menu.execute("load");
  assertEquals(menu.result, "ロードしました");
  assert(menu.opened);
  menu.close();
  assert(!menu.opened);
  assertEquals(blocks, [true, false]);
  menu.dispose();
});

Deno.test("menu controller: disposal drops stale preparation and results, but action lock survives", async () => {
  const idle = deferred(), save = deferred();
  const blocks: boolean[] = [];
  const actions = new SessionActions({
    ready: () => true,
    started: () => true,
    save: () => save.promise,
    load: async () => {},
    notFound: () => false,
  });
  const first = new SystemMenuController(actions, {
    idle: () => idle.promise,
    block: (b) => blocks.push(b),
  });
  const opening = first.open();
  first.dispose();
  idle.resolve();
  await opening;
  assert(!first.opened);
  const menu = new SystemMenuController(actions, {
    idle: async () => {},
    block: (b) => blocks.push(b),
  });
  await menu.open();
  const saving = menu.execute("save");
  menu.dispose();
  assert(actions.busy);
  save.resolve();
  await saving;
  assert(!actions.busy);
  assertEquals(menu.result, "");
  await menu.open();
  assert(!menu.opened);
});

Deno.test("input epoch: modal boundaries reject queued step/choice; renderer blocks until Host state", () => {
  const host = new InputEpoch();
  const original = { inputEpoch: host.epoch };
  assert(host.accepts(original));
  host.setBlocked(true);
  assert(!host.accepts(original));
  assert(applyInputState(host.message()));
  assertEquals(rendererInputEpoch(), null);
  const during = { inputEpoch: host.epoch };
  host.setBlocked(false);
  assert(!host.accepts(during));
  assert(!host.accepts(original));
  assert(applyInputState(host.message()));
  assertEquals(rendererInputEpoch(), host.epoch);
  assert(host.accepts({ type: "fcore.input", value: "a", inputEpoch: host.epoch }));
  assert(!applyInputState({ ...host.message(), extra: 1 }));
  assert(!applyInputState({ ...host.message(), blocked: "no" }));
});

// Recording DOM checks the adapter's lifecycle without GUI automation.
class Node extends EventTarget {
  children: Node[] = [];
  attributes = new Map<string, string>();
  className = "";
  textContent = "";
  id = "";
  type = "";
  hidden = false;
  disabled = false;
  open = false;
  isConnected = true;
  append(...nodes: Node[]) {
    this.children.push(...nodes);
  }
  setAttribute(k: string, v: string) {
    this.attributes.set(k, v);
  }
  showModal() {
    this.open = true;
  }
  close() {
    this.open = false;
  }
  focus() {
    fakeDocument.activeElement = this;
  }
  remove() {
    this.isConnected = false;
  }
}
const fakeDocument = {
  body: new Node(),
  activeElement: null as Node | null,
  createElement: () => new Node(),
};
Deno.test("official view: optional UI, buttons/results, shortcuts and disposal", async () => {
  const old = new Map<string, PropertyDescriptor | undefined>();
  const set = (key: string, value: unknown) => {
    old.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { configurable: true, value });
  };
  const actions = new SessionActions({
    ready: () => true,
    started: () => true,
    save: async () => {},
    load: async () => {},
    notFound: () => false,
  });
  const menu = new SystemMenuController(actions, { idle: async () => {}, block: () => {} });
  const frame = new Node();
  const win = new EventTarget();
  try {
    fakeDocument.body = new Node();
    fakeDocument.activeElement = frame;
    set("document", fakeDocument);
    set("window", win);
    set("HTMLElement", Node);
    const config = {
      enabled: true,
      showButton: false,
      shortcuts: { contextMenu: true, escape: true },
    };
    const disabled = mountSystemMenu(
      menu,
      { ...config, enabled: false },
      frame as unknown as HTMLIFrameElement,
    );
    disabled();
    assertEquals(fakeDocument.body.children.length, 0);
    const dispose = mountSystemMenu(menu, config, frame as unknown as HTMLIFrameElement);
    const [button, dialog] = fakeDocument.body.children;
    assert(button.hidden);
    await menu.open();
    assert(dialog.open);
    await menu.execute("save");
    assertEquals(dialog.children.at(-1)!.textContent, "保存しました");
    const escape = new Event("keydown", { cancelable: true });
    Object.defineProperties(escape, { key: { value: "Escape" }, repeat: { value: false } });
    win.dispatchEvent(escape);
    assert(!dialog.open);
    assert(escape.defaultPrevented);
    assertEquals(fakeDocument.activeElement, frame);
    win.dispatchEvent(new Event("contextmenu", { cancelable: true }));
    await Promise.resolve();
    assert(dialog.open);
    dispose();
    assert(!dialog.isConnected);
    assert(!dialog.open);
    win.dispatchEvent(new Event("contextmenu"));
    assert(!menu.opened);
  } finally {
    menu.dispose();
    for (const [k, v] of old) {
      if (v) Object.defineProperty(globalThis, k, v);
      else Reflect.deleteProperty(globalThis, k);
    }
  }
});
