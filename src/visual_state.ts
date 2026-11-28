import type { RenderCommand, VarValue } from "./types.ts";

type VisualNode = Extract<RenderCommand, { type: "UpsertNode" }>;
const ROOTS = new Set(["fc-layer-bg", "fc-layer-mid", "fc-layer-fg"]);
const RESERVED_IDS = new Set([...ROOTS, "fc-layer-message", "fc-layer-system", "fc-stage"]);

/** Host-owned current visual tree, not a history of executed commands or a DOM snapshot. */
export function reduceVisualState(
  previous: readonly VisualNode[],
  commands: readonly RenderCommand[],
): VisualNode[] {
  const nodes = new Map(previous.map((node) => [node.nodeId, structuredClone(node)]));
  const removeChildren = (id: string) => {
    const pending = [id];
    while (pending.length) {
      const parent = pending.pop()!;
      for (const [key, node] of nodes) {
        if (node.parentId === parent) {
          nodes.delete(key);
          pending.push(key);
        }
      }
    }
  };
  for (const command of commands) {
    if (command.type === "ClearSubtree") {
      removeChildren(command.targetId);
    } else if (command.type === "RemoveNode") {
      removeChildren(command.nodeId);
      nodes.delete(command.nodeId);
    } else if (command.type === "AppendNode" || command.type === "UpsertNode") {
      if (!ROOTS.has(command.parentId) && !nodes.has(command.parentId)) continue;
      if (RESERVED_IDS.has(command.nodeId) || command.nodeId === command.parentId) continue;
      // Reparenting to a descendant would make a cycle (and is invalid in the Renderer too).
      let ancestor = command.parentId;
      while (nodes.has(ancestor)) {
        if (ancestor === command.nodeId) throw new Error("invalid visual tree cycle");
        ancestor = nodes.get(ancestor)!.parentId;
      }
      const old = nodes.get(command.nodeId);
      const replace = command.type === "AppendNode" || old?.tag !== command.tag;
      if (replace) removeChildren(command.nodeId);
      const node: VisualNode = {
        ...(!replace ? old : {}),
        ...structuredClone(command),
        type: "UpsertNode",
      };
      if (!replace && old?.cssVars) node.cssVars = { ...old.cssVars, ...command.cssVars };
      if (command.text !== undefined && command.textSegments === undefined) {
        delete node.textSegments;
      }
      if (command.onClickInput === undefined) delete node.onClickInput;
      if (old?.parentId !== command.parentId) nodes.delete(command.nodeId);
      nodes.set(node.nodeId, node);
    } else if (command.type === "UpdateNodeSrc") {
      const node = nodes.get(command.nodeId);
      if (node) node.src = command.src;
    } else if (command.type === "ToggleClass") {
      const node = nodes.get(command.nodeId);
      if (!node) continue;
      const classes = new Set(node.className?.split(/\s+/).filter(Boolean));
      if (command.force) classes.add(command.className);
      else classes.delete(command.className);
      if (classes.size) node.className = [...classes].join(" ");
      else delete node.className;
    } else if (command.type === "UpdateCSSVar" || command.type === "UpdateCSSVars") {
      const node = nodes.get(command.type === "UpdateCSSVar" ? command.targetId : command.nodeId);
      if (node) {
        node.cssVars = {
          ...node.cssVars,
          ...(command.type === "UpdateCSSVar" ? command.vars : command.cssVars),
        };
      }
    }
  }
  // Parent-first order, preserving sibling insertion order, even after a layer move.
  const result: VisualNode[] = [];
  const visit = (parent: string) => {
    for (const node of nodes.values()) {
      if (node.parentId === parent) {
        result.push(node);
        visit(node.nodeId);
      }
    }
  };
  for (const root of ROOTS) visit(root);
  return result;
}

/** Shape/asset/CSS validation is performed by the session's existing save boundary first. */
export function validateVisualTree(commands: readonly RenderCommand[]): VisualNode[] {
  const seen = new Set(ROOTS);
  const nodes: VisualNode[] = [];
  for (const command of commands) {
    if (
      command.type !== "UpsertNode" || !seen.has(command.parentId) || seen.has(command.nodeId) ||
      RESERVED_IDS.has(command.nodeId)
    ) {
      throw new Error("invalid visual snapshot");
    }
    seen.add(command.nodeId);
    nodes.push(command);
  }
  return nodes;
}

/** Legacy saves have no tree; preserve their existing filename-only layer fallback. */
export function legacyVisualState(vars: Readonly<Record<string, VarValue>>): VisualNode[] {
  const nodes: VisualNode[] = [];
  for (const layer of ["bg", "mid", "fg"]) {
    for (const key of [`current_${layer}`, `last_${layer}_asset`]) {
      const src = vars[key];
      if (
        typeof src !== "string" || !/^[A-Za-z0-9._-]{1,128}$/.test(src) || src.includes("..") ||
        !/\.(png|jpe?g|webp|svg|gif)$/i.test(src)
      ) continue;
      nodes.push({
        type: "UpsertNode",
        parentId: `fc-layer-${layer}`,
        nodeId: `fc-${layer}-restored`,
        tag: "img",
        src,
      });
      break;
    }
  }
  return nodes;
}
