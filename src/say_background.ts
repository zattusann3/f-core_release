export interface SliceInsets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}
export type SayBackground = { kind: "image"; src: string } | {
  kind: "nineSlice";
  src: string;
  slice?: SliceInsets;
  scale?: number;
};

/** Scenario/Worker/save data contains an asset ID; Renderer receives only a Host-created blob URL. */
export function validateSayBackground(value: unknown, resolved = false): SayBackground {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error("invalid say background");
  }
  const record = value as Record<string, unknown>;
  if (
    (record.kind !== "image" && record.kind !== "nineSlice") || typeof record.src !== "string" ||
    Object.keys(record).some((key) =>
      !(record.kind === "image" ? ["kind", "src"] : ["kind", "src", "slice", "scale"]).includes(key)
    )
  ) {
    throw new Error("invalid say background");
  }
  const src = record.src;
  if (resolved) {
    if (src.length > 2048 || !/^blob:[A-Za-z0-9:/._-]+$/.test(src)) {
      throw new Error("invalid background URL");
    }
  } else if (
    src.length > 256 || src.includes("..") ||
    !/^[A-Za-z0-9_-][A-Za-z0-9._-]*(?:\/[A-Za-z0-9_-][A-Za-z0-9._-]*)*\.(png|jpe?g|webp)$/i.test(
      src,
    )
  ) {
    throw new Error("invalid background asset");
  }
  if (record.kind === "image") return { kind: "image", src };
  let slice: SliceInsets | undefined;
  if ("slice" in record) {
    const v = record.slice as Record<string, unknown>;
    if (
      !v || typeof v !== "object" || Array.isArray(v) || Object.keys(v).length !== 4 ||
      !["top", "right", "bottom", "left"].every((k) =>
        Number.isInteger(v[k]) && Number(v[k]) >= 1 && Number(v[k]) <= 4095
      )
    ) {
      throw new Error("invalid background slice");
    }
    slice = {
      top: Number(v.top),
      right: Number(v.right),
      bottom: Number(v.bottom),
      left: Number(v.left),
    };
  }
  if (
    "scale" in record &&
    (typeof record.scale !== "number" || !Number.isFinite(record.scale) || record.scale < 0.5 ||
      record.scale > 4)
  ) {
    throw new Error("invalid background scale");
  }
  return {
    kind: "nineSlice",
    src,
    ...(slice ? { slice } : {}),
    ...("scale" in record ? { scale: record.scale as number } : {}),
  };
}

export function validateBackgroundNode(command: {
  parentId: unknown;
  tag: unknown;
  text?: unknown;
  className?: unknown;
  boxBackground?: unknown;
}, resolved = false): SayBackground {
  const classes = typeof command.className === "string" ? command.className.split(/\s+/) : [];
  if (
    command.parentId !== "fc-layer-message" || (command.tag !== "span" && command.tag !== "p") ||
    typeof command.text !== "string" ||
    (!classes.includes("fc-say-box-main") && !classes.includes("fc-say-box-fit"))
  ) {
    throw new Error("invalid background target");
  }
  return validateSayBackground(command.boxBackground, resolved);
}

/** Internal URL slot is written only after Host resolution and image decoding. */
export function assertNoBackgroundUrlVariable(value: unknown): void {
  if (
    value && typeof value === "object" &&
    Object.keys(value).some((key) =>
      key === "--fc-say-box-image" || key.startsWith("--fc-say-nine-")
    )
  ) {
    throw new Error("reserved background URL variable");
  }
}

/** Resolve source-space insets only after bounded image dimensions are known. */
export function resolveNineSlice(
  background: Extract<SayBackground, { kind: "nineSlice" }>,
  width: number,
  height: number,
): SliceInsets {
  if (
    !Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 ||
    width > 4096 || height > 4096
  ) throw new Error("invalid image dimensions");
  if (!background.slice && (width % 3 !== 0 || height % 3 !== 0)) {
    throw new Error("nine-slice image must divide into thirds");
  }
  const slice = background.slice ??
    { top: height / 3, right: width / 3, bottom: height / 3, left: width / 3 };
  if (slice.left + slice.right >= width || slice.top + slice.bottom >= height) {
    throw new Error("nine-slice center is empty");
  }
  return slice;
}

/** One scale for every corner and edge; null requests the readable CSS fallback. */
export function nineSliceScale(
  slice: SliceInsets,
  preferred: number,
  width: number,
  height: number,
): number | null {
  if (width <= 0 || height <= 0) return null;
  const scale = Math.min(
    preferred,
    (width - 1) / (slice.left + slice.right),
    (height - 1) / (slice.top + slice.bottom),
  );
  return scale >= 0.5 ? scale : null;
}
