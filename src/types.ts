export type VarValue = string | number | boolean | null;
export type PluginArgs = Record<string, unknown>;
export type SafeToken = string;
export type SafeCSSVarKey = `--fc-${string}`;
export type SafeTag = "div" | "span" | "img" | "p" | "button";
export type SafeClassName = `fc-${string}`;

export interface TextSegment {
  text: string;
  ruby?: string;
}

/**
 * Generic opaque command envelope for runtime boundaries.
 * The core can forward this envelope without understanding its payload shape.
 */
export interface OpaqueCommandEnvelope {
  namespace: string;
  action: string;
  payload: unknown;
  requestId?: string;
}

export type RenderCommand =
  | {
    type: "AppendNode";
    parentId: string;
    nodeId: string;
    tag: SafeTag;
    text?: string;
    textSegments?: TextSegment[];
    textReveal?: import("./text_reveal.ts").TextReveal;
    boxBackground?: import("./say_background.ts").SayBackground;
    src?: string;
    className?: string;
    onClickInput?: string | number;
    cssVars?: Record<SafeCSSVarKey, string | number>;
  }
  | {
    type: "UpsertNode";
    parentId: string;
    nodeId: string;
    tag: SafeTag;
    text?: string;
    textSegments?: TextSegment[];
    textReveal?: import("./text_reveal.ts").TextReveal;
    boxBackground?: import("./say_background.ts").SayBackground;
    src?: string;
    className?: string;
    onClickInput?: string | number;
    cssVars?: Record<SafeCSSVarKey, string | number>;
  }
  | {
    type: "RemoveNode";
    nodeId: string;
  }
  | {
    type: "UpdateNodeSrc";
    nodeId: string;
    src: string;
  }
  | {
    type: "ToggleClass";
    nodeId: string;
    className: SafeClassName;
    force: boolean;
  }
  | {
    type: "UpdateCSSVar";
    targetId: string;
    vars: Record<SafeCSSVarKey, string | number>;
  }
  | {
    type: "UpdateCSSVars";
    nodeId: string;
    cssVars: Record<SafeCSSVarKey, string | number>;
  }
  | {
    type: "ClearSubtree";
    targetId: string;
  };

export interface VarsApi {
  get(name: string): VarValue | undefined;
  set(name: string, value: VarValue): void;
  snapshot(): Readonly<Record<string, VarValue>>;
}

export interface PluginContext {
  vars: VarsApi;
  ui: {
    dispatch(command: RenderCommand): void;
  };
  jump(label: string): void;
  next(): void;
  suspend(): void;
}

export interface PluginModule {
  execute(context: PluginContext, args: PluginArgs): unknown | Promise<unknown>;
}
