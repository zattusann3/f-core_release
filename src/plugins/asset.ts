import type { PluginArgs, PluginContext } from "../types.ts";

type AssetLayer = "bg" | "mid" | "fg";

const ASSET_SRC_RE = /^[A-Za-z0-9._-]{1,128}$/;
const ALLOWED_ASSET_EXTENSIONS = new Set([".png", ".jpg", ".jpeg", ".webp", ".svg", ".gif"]);
const LAYER_IDS: Record<AssetLayer, string> = {
  bg: "fc-layer-bg",
  mid: "fc-layer-mid",
  fg: "fc-layer-fg",
};

export function execute(context: PluginContext, args: PluginArgs): void {
  const assetType = parseAssetType(args["type"]);
  const rawSrc = args["src"];

  if (typeof rawSrc !== "string" || !isSafeAssetSrc(rawSrc)) {
    throw new Error("asset.src must be a safe filename");
  }

  const layerId = LAYER_IDS[assetType];
  const seqKey = `asset_${assetType}_seq`;
  const previousSeq = context.vars.get(seqKey);
  const nextSeq = typeof previousSeq === "number" ? previousSeq + 1 : 1;

  context.vars.set(seqKey, nextSeq);
  context.vars.set(`last_${assetType}_asset`, rawSrc);

  context.ui.dispatch({
    type: "ClearSubtree",
    targetId: layerId,
  });
  context.ui.dispatch({
    type: "AppendNode",
    parentId: layerId,
    nodeId: `fc-${assetType}-asset-${nextSeq}`,
    tag: "img",
    src: rawSrc,
  });
  context.next();
}

function parseAssetType(value: unknown): AssetLayer {
  if (value === "bg" || value === "mid" || value === "fg") {
    return value;
  }
  throw new Error("asset.type must be 'bg', 'mid', or 'fg'");
}

function isSafeAssetSrc(src: string): boolean {
  if (!ASSET_SRC_RE.test(src)) {
    return false;
  }
  if (src.includes("..") || src.includes("/") || src.includes("\\")) {
    return false;
  }
  const lower = src.toLowerCase();
  const dotIndex = lower.lastIndexOf(".");
  if (dotIndex <= 0) {
    return false;
  }
  const ext = lower.slice(dotIndex);
  if (!ALLOWED_ASSET_EXTENSIONS.has(ext)) {
    return false;
  }
  return true;
}
