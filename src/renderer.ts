// @ts-nocheck
import { rendererInputEpoch } from "./input_epoch.ts";
import { assertNoTextEffectVariable } from "./text_reveal.ts";
import { disposeBoxBackgroundsWithin, renderBoxBackground } from "./renderer/box_background.ts";
import { assertNoBackgroundUrlVariable, validateBackgroundNode } from "./say_background.ts";
import { renderRevealingText, renderTextContent } from "./renderer/text.ts";
import { textRevealController } from "./renderer/reveal.ts";
import { validateRevealNode } from "./text_reveal.ts";

/**
 * @typedef {import("./types.ts").RenderCommand} RenderCommand
 */

/**
 * @param {ReadonlyArray<RenderCommand>} commands
 */
export function applyRenderCommands(commands) {
  for (const command of commands) {
    switch (command.type) {
      case "AppendNode":
        appendNode(command);
        break;
      case "UpsertNode":
        upsertNode(command);
        break;
      case "RemoveNode":
        removeNode(command);
        break;
      case "UpdateNodeSrc":
        updateNodeSrc(command);
        break;
      case "ToggleClass":
        toggleClass(command);
        break;
      case "UpdateCSSVar":
        updateCssVars(command);
        break;
      case "UpdateCSSVars":
        updateNodeCssVars(command);
        break;
      case "ClearSubtree":
        clearSubtree(command);
        break;
      default:
        throw new Error("unsupported command");
    }
  }
}

/**
 * @param {Extract<RenderCommand, { type: "AppendNode" }>} command
 */
function appendNode(command) {
  const parent = document.getElementById(command.parentId);
  if (!parent) return;
  if (command.parentId === "fc-layer-message" && command.tag === "span") {
    textRevealController.cancelWithin(parent);
    disposeBoxBackgroundsWithin(parent);
    parent.replaceChildren();
  }

  const node = document.createElement(command.tag);
  node.id = command.nodeId;
  applyNodeFields(node, command);
  parent.appendChild(node);
}

/**
 * @param {Extract<RenderCommand, { type: "UpsertNode" }>} command
 */
function upsertNode(command) {
  const parent = document.getElementById(command.parentId);
  if (!parent) return;

  let node = document.getElementById(command.nodeId);
  if (node && node.tagName.toLowerCase() !== command.tag) {
    textRevealController.cancelWithin(node);
    const replacement = document.createElement(command.tag);
    replacement.id = command.nodeId;
    disposeBoxBackgroundsWithin(node);
    node.replaceWith(replacement);
    node = replacement;
  }
  if (!node) {
    node = document.createElement(command.tag);
    node.id = command.nodeId;
  }

  applyNodeFields(node, command);
  if (node.parentElement !== parent) {
    parent.appendChild(node);
  }
}

/**
 * @param {Element} node
 * @param {Extract<RenderCommand, { type: "AppendNode" | "UpsertNode" }>} command
 */
function applyNodeFields(node, command) {
  if (command.textReveal !== undefined) validateRevealNode(command);
  if (command.boxBackground !== undefined) validateBackgroundNode(command, true);
  if (command.tag === "img" && typeof command.src === "string") {
    node.setAttribute("src", resolveAssetSrc(command.src));
    node.setAttribute("alt", "");
  }
  if (typeof command.className === "string") {
    node.className = command.className;
  }
  if (command.onClickInput !== undefined) {
    node.onclick = () => {
      const inputEpoch = rendererInputEpoch();
      if (inputEpoch === null) return;
      window.parent.postMessage(
        { type: "fcore.input", value: command.onClickInput, inputEpoch },
        "*",
      );
    };
  } else {
    node.onclick = null;
  }
  if (typeof command.text === "string") {
    textRevealController.cancelWithin(node);
    node.classList.remove("fc-text-complete", "fc-text-revealing");
    if (command.textReveal !== undefined) {
      renderRevealingText(node, command.text, command.textSegments, command.textReveal);
    } else {
      renderTextContent(node, command.text, command.textSegments);
    }
  }
  renderBoxBackground(node, command.boxBackground);
  if (command.cssVars) {
    assertNoBackgroundUrlVariable(command.cssVars);
    assertNoTextEffectVariable(command.cssVars);
    for (const [key, value] of Object.entries(command.cssVars)) {
      node.style.setProperty(key, String(value));
    }
  }
}

/**
 * @param {Extract<RenderCommand, { type: "RemoveNode" }>} command
 */
function removeNode(command) {
  const target = document.getElementById(command.nodeId);
  if (!target) return;
  textRevealController.cancelWithin(target);
  disposeBoxBackgroundsWithin(target);
  target.remove();
}

/**
 * @param {Extract<RenderCommand, { type: "UpdateNodeSrc" }>} command
 */
function updateNodeSrc(command) {
  const target = document.getElementById(command.nodeId);
  if (!(target instanceof HTMLImageElement)) return;
  target.setAttribute("src", resolveAssetSrc(command.src));
  target.setAttribute("alt", "");
}

/**
 * @param {Extract<RenderCommand, { type: "ToggleClass" }>} command
 */
function toggleClass(command) {
  const target = document.getElementById(command.nodeId);
  if (!target) return;
  target.classList.toggle(command.className, command.force);
}

/**
 * @param {Extract<RenderCommand, { type: "UpdateCSSVar" }>} command
 */
function updateCssVars(command) {
  assertNoBackgroundUrlVariable(command.vars);
  assertNoTextEffectVariable(command.vars);
  const target = document.getElementById(command.targetId);
  if (!target) return;

  for (const [key, value] of Object.entries(command.vars)) {
    target.style.setProperty(key, String(value));
  }
}

/**
 * @param {Extract<RenderCommand, { type: "UpdateCSSVars" }>} command
 */
function updateNodeCssVars(command) {
  assertNoBackgroundUrlVariable(command.cssVars);
  assertNoTextEffectVariable(command.cssVars);
  const target = document.getElementById(command.nodeId);
  if (!target) return;

  for (const [key, value] of Object.entries(command.cssVars)) {
    target.style.setProperty(key, String(value));
  }
}

/**
 * @param {Extract<RenderCommand, { type: "ClearSubtree" }>} command
 */
function clearSubtree(command) {
  const target = document.getElementById(command.targetId);
  if (!target) return;
  textRevealController.cancelWithin(target);
  disposeBoxBackgroundsWithin(target);
  target.replaceChildren();
}

function resolveAssetSrc(rawSrc) {
  const trimmed = String(rawSrc).trim();
  if (trimmed.length === 0) {
    throw new Error("invalid asset src");
  }

  if (
    trimmed.startsWith("blob:") ||
    trimmed.startsWith("data:") ||
    trimmed.startsWith("asset:") ||
    trimmed.startsWith("tauri:")
  ) {
    return trimmed;
  }

  if (trimmed.startsWith("/assets/")) {
    return trimmed;
  }
  if (trimmed.startsWith("assets/")) {
    return `/${trimmed}`;
  }
  if (trimmed.startsWith("/")) {
    return `/assets/${
      trimmed.slice(1).split("/").map((segment) => encodeURIComponent(segment)).join("/")
    }`;
  }
  return `/assets/${trimmed.split("/").map((segment) => encodeURIComponent(segment)).join("/")}`;
}
