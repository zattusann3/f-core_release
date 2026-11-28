import {
  DEFAULT_MESSAGE_COLOR,
  messageStyleCommands,
  reduceMessageColor,
  validateMessageColor,
} from "./message_style.ts";
import { assertNoTextEffectVariable } from "./text_reveal.ts";
import { assertNoBackgroundUrlVariable, validateBackgroundNode } from "./say_background.ts";
import { legacyVisualState, reduceVisualState, validateVisualTree } from "./visual_state.ts";
import type { RuntimeState } from "./context.ts";
import {
  jsonByteLength,
  MAX_RENDER_COMMANDS_BYTES,
  MAX_RENDER_COMMANDS_ENTRIES,
  MAX_VARS_BYTES,
  MAX_VARS_ENTRIES,
  textByteLength,
} from "./runtime_limits.ts";
import { type CommandIR, executeCommand, type ExecuteOptions } from "./runtime.ts";
import type { WaitPayload } from "./system/types.ts";
import type { OpaqueCommandEnvelope, RenderCommand, VarValue } from "./types.ts";
import { WorkerHost } from "./worker_host.ts";
import { validateTextSegments } from "./text_segments.ts";
import { validateRevealNode } from "./text_reveal.ts";

const LABEL_NAME_RE = /^[A-Za-z0-9_]+$/;
const VAR_NAME_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;
const RESERVED_VAR_NAMES = new Set(["__proto__", "constructor", "prototype"]);
const MAX_SAVE_DATA_BYTES = 64 * 1024;
const MAX_SCENARIO_LABELS = 1024;
const MAX_COMMANDS_PER_LABEL = 4096;
const MAX_RELEASE_ASSET_IDS = 32;
const MAX_RELEASE_ARGS_BYTES = 4096;
const DOM_ID_RE = /^[A-Za-z0-9_-]{1,128}$/;
const WAIT_SELECTOR_TOKEN_RE = /^[A-Za-z0-9_-]{1,64}$/;
const CSS_VAR_KEY_RE = /^--fc-[A-Za-z0-9_-]+$/;
const RENDER_ASSET_SRC_RE = /^[A-Za-z0-9._/-]{1,256}$/;
const RENDER_ASSET_ALLOWED_EXTENSIONS = new Set([
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".svg",
  ".gif",
]);
const CONTROL_CHAR_RE = /[\u0000-\u001F\u007F]/;
let waitRequestSequence = 0;

export interface ScenarioSessionHooks {
  onReleaseAssets?: (ids: ReadonlyArray<string>) => void | Promise<void>;
  onSystemCommand?: (envelope: OpaqueCommandEnvelope) => void | Promise<void>;
}

export type ScenarioSessionStatus = "playing" | "waiting";

export class ScenarioSession {
  scenario: Record<string, CommandIR[]> = {};
  runtimeState: RuntimeState = { vars: {} };
  currentLabel: string | null = null;
  currentIndex = 0;
  status: ScenarioSessionStatus = "playing";
  currentWait: WaitPayload | null = null;
  private readonly workerHost: WorkerHost;
  private readonly executeOptions: ExecuteOptions;
  private readonly hooks: ScenarioSessionHooks;
  private readonly stepMutex = createAsyncMutex();
  private messageTextColor = DEFAULT_MESSAGE_COLOR;
  private visualState: ReturnType<typeof reduceVisualState> = [];
  private suspendedRenderCommands: RenderCommand[] | null = null;

  constructor(
    workerHost = new WorkerHost(),
    executeOptions: ExecuteOptions = {},
    hooks: ScenarioSessionHooks = {},
  ) {
    this.workerHost = workerHost;
    this.executeOptions = executeOptions;
    this.hooks = hooks;
  }

  async loadScenario(scenario: Record<string, CommandIR[]>, startLabel: string): Promise<void> {
    const release = await this.stepMutex.acquire();
    try {
      const normalizedScenario = normalizeScenario(scenario);
      if (!LABEL_NAME_RE.test(startLabel) || !(startLabel in normalizedScenario)) {
        throw new Error("invalid scenario");
      }

      this.visualState = [];
      this.messageTextColor = DEFAULT_MESSAGE_COLOR;
      this.scenario = normalizedScenario;
      this.runtimeState = { vars: { _last_input: null } };
      this.currentLabel = startLabel;
      this.currentIndex = 0;
      this.status = "playing";
      this.currentWait = null;
      this.suspendedRenderCommands = null;
    } finally {
      release();
    }
  }

  async step(): Promise<RenderCommand[] | null> {
    const release = await this.stepMutex.acquire();
    let shouldResetLastInput = false;
    try {
      if (this.currentLabel === null) {
        throw new Error("session not started");
      }
      if (this.status === "waiting") {
        throw new Error("session is waiting");
      }
      const commands = this.scenario[this.currentLabel];
      if (!Array.isArray(commands)) {
        throw new Error("invalid session state");
      }

      const command = commands[this.currentIndex];
      if (!command) {
        shouldResetLastInput = true;
        return null;
      }

      shouldResetLastInput = true;
      if (command.op === "release_assets") {
        const ids = parseReleaseAssetIds(command.args);
        await this.hooks.onReleaseAssets?.(ids);
        this.suspendedRenderCommands = null;
        this.currentIndex += 1;
        return [];
      }
      if (command.op === "wait") {
        const waitPayload = validateWaitRequestPayload(command.args);
        if (!isSupportedWaitTarget(waitPayload.target)) {
          console.warn("[f-core] unsupported wait target skipped", { target: waitPayload.target });
          this.currentIndex += 1;
          return [];
        }
        await this.enterWait(waitPayload);
        return [];
      }

      const result = await executeCommand(
        this.runtimeState,
        command,
        this.workerHost,
        this.executeOptions,
      );
      this.visualState = reduceVisualState(this.visualState, result.renderCommands);
      this.messageTextColor = reduceMessageColor(this.messageTextColor, result.renderCommands);
      if (!result.suspended) {
        this.suspendedRenderCommands = null;
        if (result.jumpTo !== null) {
          if (!(result.jumpTo in this.scenario)) {
            throw new Error("invalid session state");
          }
          this.currentLabel = result.jumpTo;
          this.currentIndex = 0;
        } else if (result.requestedNext) {
          this.currentIndex += 1;
        }
      } else {
        this.suspendedRenderCommands = [...result.renderCommands];
      }
      return [...result.renderCommands];
    } finally {
      if (shouldResetLastInput) {
        this.runtimeState.vars["_last_input"] = null;
      }
      release();
    }
  }

  provideInput(value: VarValue): void {
    if (this.currentLabel === null) {
      throw new Error("session not started");
    }
    this.runtimeState.vars["_last_input"] = value;
  }

  async suspend(payload: Omit<WaitPayload, "requestId"> | WaitPayload): Promise<void> {
    const release = await this.stepMutex.acquire();
    try {
      if (this.currentLabel === null) {
        throw new Error("session not started");
      }
      if (this.status === "waiting") {
        throw new Error("session is already waiting");
      }

      const waitPayload = validateWaitRequestPayload(payload);
      if (!isSupportedWaitTarget(waitPayload.target)) {
        console.warn("[f-core] unsupported wait target skipped", { target: waitPayload.target });
        return;
      }
      await this.enterWait(waitPayload);
    } finally {
      release();
    }
  }

  async resume(requestId: string): Promise<void> {
    const release = await this.stepMutex.acquire();
    try {
      if (this.currentLabel === null) {
        throw new Error("session not started");
      }
      if (this.status !== "waiting") {
        throw new Error("session is not waiting");
      }
      if (this.currentWait?.requestId !== requestId) {
        console.warn("[f-core] stale wait completion ignored", {
          currentRequestId: this.currentWait?.requestId ?? null,
          requestId,
        });
        return;
      }

      this.status = "playing";
      this.currentWait = null;
      this.currentIndex += 1;
    } finally {
      release();
    }
  }

  private async enterWait(waitRequest: Omit<WaitPayload, "requestId">): Promise<void> {
    const waitPayload: WaitPayload = {
      ...waitRequest,
      requestId: createWaitRequestId(),
    };
    this.status = "waiting";
    this.currentWait = waitPayload;

    await this.hooks.onSystemCommand?.({
      namespace: "system",
      action: "wait",
      payload: waitPayload,
    });
  }

  close(): void {
    this.workerHost.close();
  }

  getSuspendedRenderCommands(): RenderCommand[] | null {
    if (this.suspendedRenderCommands === null) {
      return null;
    }
    return [...this.suspendedRenderCommands];
  }

  getVisualRenderCommands(): RenderCommand[] {
    return structuredClone(this.visualState);
  }

  getMessageStyleRenderCommands(): RenderCommand[] {
    return messageStyleCommands(this.messageTextColor);
  }

  exportSaveData(): string {
    if (this.currentLabel === null) {
      throw new Error("session not started");
    }

    const payload: SaveData = {
      currentLabel: this.currentLabel,
      currentIndex: this.currentIndex,
      status: this.status,
      currentWait: this.currentWait === null ? null : { ...this.currentWait },
      vars: { ...this.runtimeState.vars },
      suspendedRenderCommands: this.getSuspendedRenderCommands(),
      visualState: this.getVisualRenderCommands(),
      messageTextColor: this.messageTextColor,
    };

    // Validate our own output as well: never produce an unloadable/oversized save.
    validateSaveData(payload, this.scenario);
    const json = JSON.stringify(payload);
    if (textByteLength(json) > MAX_SAVE_DATA_BYTES) throw new Error("save data exceeds size limit");
    return json;
  }

  importSaveData(jsonData: string): void {
    if (Object.keys(this.scenario).length === 0) {
      throw new Error("session not started");
    }
    if (typeof jsonData !== "string" || textByteLength(jsonData) > MAX_SAVE_DATA_BYTES) {
      throw new Error("invalid save data");
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(jsonData);
    } catch {
      throw new Error("invalid save data");
    }

    const saveData = validateSaveData(parsed, this.scenario);
    this.visualState = validateVisualTree(saveData.visualState);
    this.messageTextColor = saveData.messageTextColor;
    this.runtimeState = { vars: { ...saveData.vars, _last_input: null } };
    this.currentLabel = saveData.currentLabel;
    this.currentIndex = saveData.currentIndex;
    this.status = saveData.status;
    this.currentWait = saveData.currentWait === null ? null : { ...saveData.currentWait };
    this.suspendedRenderCommands = saveData.suspendedRenderCommands === null
      ? null
      : [...saveData.suspendedRenderCommands];
  }
}

function parseReleaseAssetIds(args: unknown): string[] {
  if (!isPlainRecord(args)) {
    throw new Error("invalid scenario");
  }
  const ids = args["ids"];
  if (!Array.isArray(ids) || ids.length === 0) {
    throw new Error("invalid scenario");
  }
  if (ids.length > MAX_RELEASE_ASSET_IDS) {
    throw new Error("invalid scenario");
  }
  const normalized = ids.map((id) => {
    if (typeof id !== "string") {
      throw new Error("invalid scenario");
    }
    const trimmed = id.trim();
    if (trimmed.length === 0) {
      throw new Error("invalid scenario");
    }
    return trimmed;
  });
  if (safeJsonByteLength({ ids: normalized }) > MAX_RELEASE_ARGS_BYTES) {
    throw new Error("invalid scenario");
  }
  return normalized;
}

interface SaveData {
  currentLabel: string | null;
  currentIndex: number;
  status: ScenarioSessionStatus;
  currentWait: WaitPayload | null;
  vars: Record<string, VarValue>;
  suspendedRenderCommands: RenderCommand[] | null;
  visualState: RenderCommand[];
  messageTextColor: string;
}

function normalizeScenario(input: Record<string, CommandIR[]>): Record<string, CommandIR[]> {
  if (!isPlainRecord(input)) {
    throw new Error("invalid scenario");
  }
  const entries = Object.entries(input);
  if (entries.length === 0 || entries.length > MAX_SCENARIO_LABELS) {
    throw new Error("invalid scenario");
  }

  const normalized: Record<string, CommandIR[]> = {};
  for (const [label, commands] of entries) {
    if (!LABEL_NAME_RE.test(label)) {
      throw new Error("invalid scenario");
    }
    if (!Array.isArray(commands) || commands.length > MAX_COMMANDS_PER_LABEL) {
      throw new Error("invalid scenario");
    }

    normalized[label] = commands.map(normalizeCommand);
  }
  return normalized;
}

function normalizeCommand(command: CommandIR): CommandIR {
  if (typeof command !== "object" || command === null || Array.isArray(command)) {
    throw new Error("invalid scenario");
  }
  const op = (command as { op?: unknown }).op;
  if (typeof op !== "string" || !/^[a-z0-9_]+$/.test(op)) {
    throw new Error("invalid scenario");
  }

  const args = (command as { args?: unknown }).args;
  if (args === undefined) {
    return { op };
  }
  if (!isPlainRecord(args)) {
    throw new Error("invalid scenario");
  }
  return { op, args: structuredClone(args) as Record<string, unknown> };
}

function validateSaveData(
  value: unknown,
  scenario: Record<string, CommandIR[]>,
): SaveData {
  if (!isPlainRecord(value)) {
    throw new Error("invalid save data");
  }

  const currentLabel = value["currentLabel"];
  const currentIndex = value["currentIndex"];
  const status = value["status"] === undefined ? "playing" : value["status"];
  const currentWait = value["currentWait"] === undefined ? null : value["currentWait"];
  const vars = value["vars"];
  const suspendedRenderCommands = value["suspendedRenderCommands"];

  if (
    !(currentLabel === null ||
      (typeof currentLabel === "string" && LABEL_NAME_RE.test(currentLabel)))
  ) {
    throw new Error("invalid save data");
  }
  if (typeof currentLabel === "string" && !(currentLabel in scenario)) {
    throw new Error("invalid save data");
  }
  if (typeof currentIndex !== "number" || !Number.isInteger(currentIndex) || currentIndex < 0) {
    throw new Error("invalid save data");
  }
  const normalizedIndex = currentIndex;

  const validatedVars = validateVars(vars);
  if (safeJsonByteLength(validatedVars) > MAX_VARS_BYTES) {
    throw new Error("invalid save data");
  }
  const validatedStatus = validateSessionStatus(status);
  const validatedCurrentWait = validateNullableWaitPayload(currentWait);
  if (validatedStatus === "waiting" && validatedCurrentWait === null) {
    throw new Error("invalid save data");
  }
  if (validatedStatus === "playing" && validatedCurrentWait !== null) {
    throw new Error("invalid save data");
  }
  const validatedSuspendedRenderCommands = validateSuspendedRenderCommands(
    suspendedRenderCommands,
  );

  if (currentLabel === null) {
    if (normalizedIndex !== 0) {
      throw new Error("invalid save data");
    }
  } else {
    const commandLength = scenario[currentLabel].length;
    if (normalizedIndex > commandLength) {
      throw new Error("invalid save data");
    }
  }

  let visualState: RenderCommand[];
  if (value["visualState"] === undefined) {
    visualState = legacyVisualState(validatedVars);
  } else {
    const savedVisualCommands = validateSuspendedRenderCommands(value["visualState"]);
    if (savedVisualCommands === null) throw new Error("invalid visual snapshot");
    visualState = validateVisualTree(savedVisualCommands);
  }

  return {
    messageTextColor: value["messageTextColor"] === undefined
      ? DEFAULT_MESSAGE_COLOR
      : validateMessageColor(value["messageTextColor"]),
    visualState,
    currentLabel,
    currentIndex: normalizedIndex,
    status: validatedStatus,
    currentWait: validatedCurrentWait,
    vars: validatedVars,
    suspendedRenderCommands: validatedSuspendedRenderCommands,
  };
}

function validateSessionStatus(value: unknown): ScenarioSessionStatus {
  if (value === "playing" || value === "waiting") {
    return value;
  }
  throw new Error("invalid save data");
}

function validateNullableWaitPayload(value: unknown): WaitPayload | null {
  if (value === null) {
    return null;
  }
  return validateWaitPayload(value);
}

function validateWaitPayload(value: unknown): WaitPayload {
  const payload = validateWaitRequestPayload(value);
  if (!isPlainRecord(value)) {
    throw new Error("invalid wait payload");
  }
  const requestId = value["requestId"];
  if (typeof requestId !== "string" || !/^wait-[A-Za-z0-9_-]{1,96}$/.test(requestId)) {
    throw new Error("invalid wait payload");
  }
  return { ...payload, requestId };
}

function validateWaitRequestPayload(value: unknown): Omit<WaitPayload, "requestId"> {
  if (!isPlainRecord(value)) {
    throw new Error("invalid wait payload");
  }

  const target = value["target"];
  if (!(target === "time" || target === "animation" || target === "audio" || target === "click")) {
    throw new Error("invalid wait payload");
  }

  const timeout = value["timeout"];
  if (
    typeof timeout !== "number" || !Number.isInteger(timeout) || !Number.isFinite(timeout) ||
    timeout < 0
  ) {
    throw new Error("invalid wait payload");
  }

  const payload: Omit<WaitPayload, "requestId"> = { target, timeout };
  if (target === "animation") {
    const characterId = value["characterId"];
    const part = value["part"];
    if (characterId !== undefined || part !== undefined) {
      if (
        typeof characterId !== "string" || !WAIT_SELECTOR_TOKEN_RE.test(characterId) ||
        typeof part !== "string" || !WAIT_SELECTOR_TOKEN_RE.test(part)
      ) {
        throw new Error("invalid wait payload");
      }
      payload.characterId = characterId;
      payload.part = part;
      payload.targetSelector = buildCharacterPartSelector(characterId, part);
    } else if ("targetId" in value) {
      const targetId = value["targetId"];
      if (typeof targetId !== "string" || !DOM_ID_RE.test(targetId)) {
        throw new Error("invalid wait payload");
      }
      console.warn("[f-core] wait.targetId is deprecated; use characterId and part instead");
      payload.targetSelector = `#${targetId}`;
    }
  }
  return payload;
}

function isSupportedWaitTarget(target: WaitPayload["target"]): boolean {
  return target === "time" || target === "animation";
}

function buildCharacterPartSelector(characterId: string, part: string): string {
  return `#fc-char-${characterId} .fc-part-${part}`;
}

function createWaitRequestId(): string {
  waitRequestSequence = (waitRequestSequence + 1) % Number.MAX_SAFE_INTEGER;
  return `wait-${Date.now().toString(36)}-${waitRequestSequence.toString(36)}`;
}

function validateVars(value: unknown): Record<string, VarValue> {
  if (!isPlainRecord(value)) {
    throw new Error("invalid save data");
  }

  const entries = Object.entries(value);
  if (entries.length > MAX_VARS_ENTRIES) {
    throw new Error("invalid save data");
  }

  const vars: Record<string, VarValue> = {};
  for (const [name, raw] of entries) {
    if (!VAR_NAME_RE.test(name)) {
      throw new Error("invalid save data");
    }
    if (RESERVED_VAR_NAMES.has(name)) {
      throw new Error("invalid save data");
    }
    if (name.startsWith("_")) {
      if (name !== "_last_input" || raw !== null) {
        throw new Error("invalid save data");
      }
      vars[name] = null;
      continue;
    }
    if (!isVarValue(raw)) {
      throw new Error("invalid save data");
    }
    vars[name] = raw;
  }
  return vars;
}

function validateSuspendedRenderCommands(value: unknown): RenderCommand[] | null {
  if (value === undefined || value === null) {
    return null;
  }
  if (!Array.isArray(value)) {
    throw new Error("invalid save data");
  }
  if (value.length > MAX_RENDER_COMMANDS_ENTRIES) {
    throw new Error("invalid save data");
  }

  const validated = value.map((entry) => validateRenderCommand(entry));
  if (safeJsonByteLength(validated) > MAX_RENDER_COMMANDS_BYTES) {
    throw new Error("invalid save data");
  }
  return validated;
}

function validateRenderCommand(value: unknown): RenderCommand {
  if (!isPlainRecord(value)) {
    throw new Error("invalid save data");
  }
  const type = value["type"];
  if (type === "ClearSubtree") {
    const targetId = validateDomId(value["targetId"]);
    return { type, targetId };
  }
  if (type === "UpdateCSSVar") {
    const targetId = validateDomId(value["targetId"]);
    const vars = validateCssVars(value["vars"]);
    return { type, targetId, vars };
  }
  if (type === "UpdateCSSVars") {
    const nodeId = validateDomId(value["nodeId"]);
    const cssVars = validateCssVars(value["cssVars"]);
    return { type, nodeId, cssVars };
  }
  if (type === "RemoveNode") {
    const nodeId = validateDomId(value["nodeId"]);
    return { type, nodeId };
  }
  if (type === "UpdateNodeSrc") {
    const nodeId = validateDomId(value["nodeId"]);
    const src = validateRenderAssetSrc(value["src"]);
    return { type, nodeId, src };
  }
  if (type === "ToggleClass") {
    const nodeId = validateDomId(value["nodeId"]);
    const className = validateRenderClassToken(value["className"]);
    const force = value["force"];
    if (typeof force !== "boolean") throw new Error("invalid save data");
    return { type, nodeId, className, force };
  }
  if (type === "AppendNode" || type === "UpsertNode") {
    const parentId = validateDomId(value["parentId"]);
    const nodeId = validateDomId(value["nodeId"]);
    const tag = validateSafeTag(value["tag"]);
    const command: Extract<RenderCommand, { type: "AppendNode" | "UpsertNode" }> = {
      type,
      parentId,
      nodeId,
      tag,
    };

    if ("text" in value) {
      const text = value["text"];
      if (typeof text !== "string") throw new Error("invalid save data");
      command.text = text;
    }
    if ("textReveal" in value) {
      command.textReveal = validateRevealNode({ ...command, textReveal: value["textReveal"] });
    }
    if ("src" in value) {
      command.src = validateRenderAssetSrc(value["src"]);
    }
    if ("textSegments" in value) {
      if (tag !== "span" && tag !== "p") throw new Error("invalid save data");
      command.textSegments = validateTextSegments(value["textSegments"], command.text);
    }
    if ("className" in value) {
      command.className = validateRenderClassName(value["className"]);
    }
    if ("onClickInput" in value) {
      const onClickInput = value["onClickInput"];
      if (!(typeof onClickInput === "string" || typeof onClickInput === "number")) {
        throw new Error("invalid save data");
      }
      command.onClickInput = onClickInput;
    }
    if ("cssVars" in value) {
      command.cssVars = validateCssVars(value["cssVars"]);
    }
    if ("boxBackground" in value) {
      command.boxBackground = validateBackgroundNode({
        ...command,
        boxBackground: value["boxBackground"],
      });
    }
    return command;
  }
  throw new Error("invalid save data");
}

function validateDomId(value: unknown): string {
  if (typeof value !== "string" || !DOM_ID_RE.test(value)) {
    throw new Error("invalid save data");
  }
  return value;
}

function validateSafeTag(value: unknown): "div" | "span" | "img" | "p" | "button" {
  if (
    value === "div" || value === "span" || value === "img" || value === "p" ||
    value === "button"
  ) {
    return value;
  }
  throw new Error("invalid save data");
}

function validateRenderClassName(value: unknown): string {
  if (typeof value !== "string" || value.length === 0 || value.length > 256) {
    throw new Error("invalid save data");
  }
  for (const token of value.split(/\s+/)) {
    if (!/^fc-[A-Za-z0-9_-]{1,64}$/.test(token)) {
      throw new Error("invalid save data");
    }
  }
  return value;
}

function validateRenderClassToken(value: unknown): `fc-${string}` {
  if (typeof value !== "string" || !/^fc-[A-Za-z0-9_-]{1,64}$/.test(value)) {
    throw new Error("invalid save data");
  }
  return value as `fc-${string}`;
}

function validateCssVars(value: unknown): Record<`--fc-${string}`, string | number> {
  if (!isPlainRecord(value)) {
    throw new Error("invalid save data");
  }
  assertNoBackgroundUrlVariable(value);
  assertNoTextEffectVariable(value);
  const vars: Record<`--fc-${string}`, string | number> = {};
  for (const [key, raw] of Object.entries(value)) {
    if (!CSS_VAR_KEY_RE.test(key)) {
      throw new Error("invalid save data");
    }
    if (!(typeof raw === "string" || typeof raw === "number")) {
      throw new Error("invalid save data");
    }
    vars[key as `--fc-${string}`] = raw;
  }
  return vars;
}

function validateRenderAssetSrc(value: unknown): string {
  if (typeof value !== "string") {
    throw new Error("invalid save data");
  }

  const src = value.trim();
  if (
    src.length === 0 ||
    CONTROL_CHAR_RE.test(src) ||
    !RENDER_ASSET_SRC_RE.test(src) ||
    src.includes("..") ||
    src.startsWith("//") ||
    src.includes("\\")
  ) {
    throw new Error("invalid save data");
  }

  const lower = src.toLowerCase();
  const dotIndex = lower.lastIndexOf(".");
  if (dotIndex <= 0) {
    throw new Error("invalid save data");
  }
  const ext = lower.slice(dotIndex);
  if (!RENDER_ASSET_ALLOWED_EXTENSIONS.has(ext)) {
    throw new Error("invalid save data");
  }

  return src;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function isVarValue(value: unknown): value is VarValue {
  return (
    value === null ||
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  );
}

function safeJsonByteLength(value: unknown): number {
  try {
    return jsonByteLength(value);
  } catch {
    throw new Error("invalid save data");
  }
}

function createAsyncMutex(): { acquire: () => Promise<() => void> } {
  let locked = false;
  const waiters: Array<() => void> = [];

  return {
    async acquire(): Promise<() => void> {
      if (locked) {
        await new Promise<void>((resolve) => waiters.push(resolve));
      }
      locked = true;
      return () => {
        const next = waiters.shift();
        if (next) {
          next();
        } else {
          locked = false;
        }
      };
    },
  };
}
