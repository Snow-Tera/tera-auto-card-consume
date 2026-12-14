# Auto Card Consume

TERA Toolbox module: right-click a card stack in your inventory and consume
the whole stack, without picking a quantity every time.

## Status

v0.3.1 — verified working in game on TERA Ascendant (2026-12-13).

All 589 Ascendant card fragment item ids are baked in
(`card-fragments.json`, extracted 2026-12-13 from the Ascendant item
database), so no setup or learning is needed for fragments. Packet
definition versions are auto-detected at load (Ascendant: `S_ITEMLIST`
v4, `C_USE_ITEM` v3).

The quantity dialog is purely client-side — right-click sends no packet
(the 62-byte opcode 30152 in debug logs is the hover tooltip request) —
so the dialog cannot be intercepted. Instead, `eat`/`auto` bypass it
entirely by replaying your last real `C_USE_ITEM` as a template.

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

Consume one card manually once per session (right-click + OK; the whole
stack is consumed regardless of the quantity you confirm). That captures
the packet template. Then:

- `/8 autocard eat` — consume every card stack in inventory, no dialogs
- `/8 autocard auto on` — consume card stacks automatically as they
  appear in inventory (persists across restarts)

`/8 autocard learn` remains as a fallback for anything not in the baked
list (for example complete cards): type it, consume one manually, and
the id is saved to `module_settings.json` automatically.

## Commands

- `/8 autocard` — status
- `/8 autocard eat` — consume all card stacks in inventory now (alias: `/8 eatcards`)
- `/8 autocard auto on` / `auto off` — auto-consume stacks as they appear (alias: `/8 autoeatcards`, `/8 autoeatcards off`)
- `/8 autocard on` / `off` — enable/disable
- `/8 autocard learn` — record the next used item's id as a card
- `/8 autocard cards` — list known card item ids
- `/8 autocard forget <id>` / `forget all` — remove learned card ids
- `/8 autocard debug` — 30-second raw client-packet log plus full
  `C_USE_ITEM` logging, for diagnosing the right-click flow

## Config

`config.json`:

- `enabled` — start enabled (only used until the on/off command saves a
  preference to `module_settings.json`)
- `debug` — log every `C_USE_ITEM`
- `cardIds` — optional pre-seeded item template ids treated as cards;
  ids learned in game are saved separately in `module_settings.json`
- `versions` — packet definition versions for your patch; if the module
  errors on load or the hooks never fire, these are the first thing to
  check against your Toolbox `data\definitions` folder
