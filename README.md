# Auto Card Consume

TERA Toolbox module: right-click a card stack in your inventory and consume
the whole stack, without picking a quantity every time.

## Status

v0.1.0 — first build, needs in-game verification of two things:

1. Whether right-clicking a card sends `C_USE_ITEM` immediately, or the
   quantity dialog is client-side and the packet only fires on confirm.
2. The correct packet definition versions for your server/patch
   (`C_USE_ITEM` and `S_ITEMLIST`, set in `config.json`).

The module ships with discovery tools for exactly this (see below). If the
packet flow differs from the assumption, the debug log will show it and the
hook gets adapted.

## How it works

The quantity from the dialog lands in the `amount` field of `C_USE_ITEM`.
When the used item is a known card, the module rewrites `amount` to the
full stack size (tracked from `S_ITEMLIST`) before the packet reaches the
server. The game itself blocks consuming cards whose collection is already
complete, so there are no extra guardrails.

## Install

1. Close TERA Toolbox.
2. Copy this folder into `<Toolbox>\mods\` as `auto-card-consume`.
3. Start Toolbox and launch TERA through it.

## First run

Card item ids differ per card, so teach the module once:

1. In game, type `/8 autocard learn`.
2. Consume one card manually (any quantity).
3. The module prints the item id. Paste it into `cardIds` in
   `config.json` so it survives restarts. Repeat per card type, or collect
   ids from the debug log.

After that, using a card stack consumes the entire stack.

## Commands

- `/8 autocard` — status
- `/8 autocard on` / `off` — enable/disable
- `/8 autocard learn` — record the next used item's id as a card
- `/8 autocard cards` — list known card item ids
- `/8 autocard debug` — 30-second raw client-packet log plus full
  `C_USE_ITEM` logging, for diagnosing the right-click flow

## Config

`config.json`:

- `enabled` — start enabled
- `debug` — log every `C_USE_ITEM`
- `cardIds` — item template ids treated as cards
- `versions` — packet definition versions for your patch; if the module
  errors on load or the hooks never fire, these are the first thing to
  check against your Toolbox `data\definitions` folder
