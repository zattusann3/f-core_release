# Opaque Command Envelope Spec (EN/JA)

This document defines the current `OpaqueCommandEnvelope` contract used at runtime boundaries.\
このドキュメントは、ランタイム境界で使用される現行 `OpaqueCommandEnvelope` 契約を定義します。

## Purpose / 目的

- EN: Keep core-side command transport generic while allowing adapter-side domain-specific behavior.
- JA: コア側のコマンド搬送を汎用化しつつ、アダプタ側でドメイン固有の挙動を実装できるようにする。

- EN: Avoid coupling core type definitions to every future command variation.
- JA: 将来のコマンド追加のたびにコア型定義を肥大化させない。

## Type Definition / 型定義

Source: [`src/types.ts`](../src/types.ts)

```ts
export interface OpaqueCommandEnvelope {
  namespace: string;
  action: string;
  payload: unknown;
  requestId?: string;
}
```

## Field Semantics / フィールド意味

- `namespace`
  - EN: Routing namespace (for example `audio`).
  - JA: ルーティング用名前空間（例: `audio`）。

- `action`
  - EN: Command verb interpreted by adapter implementation.
  - JA: アダプタ実装側で解釈されるコマンド種別。

- `payload`
  - EN: Opaque payload for adapter-specific schema.
  - JA: アダプタ固有スキーマを持つ不透明ペイロード。

- `requestId` (optional)
  - EN: Correlation identifier for logs/error tracing.
  - JA: ログ・エラー相関のための識別子。

## Current Runtime Adoption / 現在の採用状況

- EN: The envelope is currently used by the audio boundary as `AudioCommandEnvelope` alias.
- JA: 現在は音声境界で `AudioCommandEnvelope`（alias）として採用されている。

- EN: Entry points:
  - `AudioPort.dispatch(envelope)` in [`src/audio/types.ts`](../src/audio/types.ts)
  - `StandardAudioAdapter.dispatch(...)` in
    [`src/audio/standardAdapter.ts`](../src/audio/standardAdapter.ts)
- JA: エントリポイント:
  - [`src/audio/types.ts`](../src/audio/types.ts) の `AudioPort.dispatch(envelope)`
  - [`src/audio/standardAdapter.ts`](../src/audio/standardAdapter.ts) の
    `StandardAudioAdapter.dispatch(...)`

- EN: Public re-export: [`src/mod.ts`](../src/mod.ts)
- JA: 公開再エクスポート: [`src/mod.ts`](../src/mod.ts)

## Validation Responsibility / 検証責務

- EN: Core transports envelope shape but does not validate domain payload schema.
- JA: コアは封筒（envelope）形状を運搬するが、ドメイン固有の payload スキーマは検証しない。

- EN: Each adapter must validate:
  - allowed `namespace`
  - supported `action`
  - payload schema for each action
- JA: 各アダプタは以下を検証する:
  - 許可 `namespace`
  - 対応 `action`
  - action ごとの payload スキーマ

- EN: Invalid data must fail fast with domain errors (for audio, `AudioError` codes).
- JA: 不正データはドメインエラーで即時失敗させる（audio では `AudioError` コード）。

## Example (Audio) / 例（Audio）

```ts
await audioAdapter.dispatch({
  namespace: "audio",
  action: "play_bgm",
  payload: { src: "/assets/bgm/opening.ogg", volume: 0.8 },
  requestId: crypto.randomUUID(),
});
```

## Compatibility Notes / 互換性注記

- EN: This spec defines transport shape, not domain semantics.
- JA: 本仕様は搬送形状を定義し、ドメイン意味論自体は定義しない。

- EN: New domains (image/video/live2d/etc.) can reuse this envelope by introducing their own adapter
  and validation.
- JA: 新規ドメイン（image/video/live2d
  等）は独自アダプタと検証を実装することで同Envelopeを再利用できる。
