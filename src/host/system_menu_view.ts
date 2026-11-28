import type { SystemMenuController } from "./system_menu.ts";
export interface SystemMenuConfig {
  enabled: boolean;
  showButton: boolean;
  shortcuts: { contextMenu: boolean; escape: boolean };
}
/** Official presentation adapter. Owns DOM/listeners; the controller owns behavior. */
export function mountSystemMenu(
  controller: SystemMenuController,
  config: SystemMenuConfig,
  frame: HTMLIFrameElement,
): () => void {
  if (!config.enabled) return () => {};
  const button = document.createElement("button");
  button.className = "fc-system-menu-button";
  button.textContent = "メニュー";
  button.type = "button";
  button.setAttribute("aria-haspopup", "dialog");
  button.hidden = !config.showButton;
  const dialog = document.createElement("dialog");
  dialog.className = "fc-system-menu";
  dialog.setAttribute("aria-labelledby", "fc-system-menu-title");
  const title = document.createElement("h2");
  title.id = "fc-system-menu-title";
  title.textContent = "メニュー";
  const note = document.createElement("p");
  note.textContent = "保存先：スロット1（上書き）";
  const status = document.createElement("p");
  status.setAttribute("role", "status");
  status.setAttribute("aria-live", "polite");
  const save = document.createElement("button"),
    load = document.createElement("button"),
    close = document.createElement("button");
  save.textContent = "保存";
  load.textContent = "ロード";
  close.textContent = "閉じる";
  for (const item of [save, load, close]) item.type = "button";
  dialog.append(title, note, save, load, close, status);
  document.body.append(button, dialog);
  let previousFocus: HTMLElement | null = null;
  const unsubscribe = controller.subscribe(() => {
    if (controller.opened && !dialog.open) {
      previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      dialog.showModal();
      close.focus();
    } else if (!controller.opened && dialog.open) {
      dialog.close();
      if (previousFocus?.isConnected) previousFocus.focus();
      else frame.focus();
    }
    save.disabled = controller.busy || !controller.actions.canSave;
    load.disabled = controller.busy || !controller.actions.canLoad;
    close.disabled = controller.busy;
    button.disabled = controller.busy;
    button.setAttribute("aria-expanded", String(controller.opened));
    status.textContent = controller.busy ? "処理中…" : controller.result;
  });
  const abort = new AbortController();
  const options = { signal: abort.signal };
  button.addEventListener("click", () => controller.toggle(), options);
  save.addEventListener("click", () => {
    void controller.execute("save");
  }, options);
  load.addEventListener("click", () => {
    void controller.execute("load");
  }, options);
  close.addEventListener("click", () => controller.close(), options);
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    if (config.shortcuts.escape) controller.close();
  }, options);
  dialog.addEventListener("click", (event) => event.stopPropagation(), options);
  const keydown = (event: KeyboardEvent) => {
    if (event.key !== "Escape" || !config.shortcuts.escape) return;
    event.preventDefault();
    event.stopPropagation();
    if (!event.repeat) controller.toggle();
  };
  window.addEventListener("keydown", keydown, options);
  const contextmenu = (event: MouseEvent) => {
    if (!config.shortcuts.contextMenu) return;
    event.preventDefault();
    event.stopPropagation();
    controller.toggle();
  };
  window.addEventListener("contextmenu", contextmenu, options);
  const signal = (event: Event) => {
    const source = (event as CustomEvent).detail;
    if (
      (source === "escape" && config.shortcuts.escape) ||
      (source === "contextMenu" && config.shortcuts.contextMenu)
    ) controller.toggle();
  };
  window.addEventListener("fcore:toggle-system-menu", signal, options);
  return () => {
    abort.abort();
    unsubscribe();
    controller.dispose();
    if (dialog.open) dialog.close();
    dialog.remove();
    button.remove();
  };
}
