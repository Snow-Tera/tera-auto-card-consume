'use strict';

// Auto Card Consume — TERA Toolbox network module.
//
// Goal: right-click a card stack in your inventory and consume the whole
// stack, without the quantity dialog slowing you down.
//
// How it works (v0.1):
//   The quantity you pick in the dialog ends up in the `amount` field of
//   C_USE_ITEM. This module hooks that packet: when the item is a card
//   (template id listed in config.json -> cardIds), it rewrites `amount`
//   to the full stack size, tracked from S_ITEMLIST. Whatever quantity
//   you confirm, the server receives the whole stack.
//
//   If right-clicking a card sends C_USE_ITEM immediately (before any
//   dialog), the rewrite happens on that first packet and the stack is
//   gone in one click. If the dialog is client-side and C_USE_ITEM only
//   fires after you confirm, use the debug tools below to find out what
//   actually happens on right-click, and we adapt from there.
//
// Discovery tools:
//   /8 autocard debug   Arms a 30-second raw packet log (client packets
//                       only: opcode + length) and logs every C_USE_ITEM
//                       in full. Right-click a card and confirm a
//                       quantity while armed, then check the Toolbox log.
//   /8 autocard learn   Toggles learn mode: the next item you use gets
//                       its template id added to cardIds and saved to
//                       module_settings.json automatically (Toolbox
//                       settings API), so it survives restarts with no
//                       config editing. cardIds in config.json still
//                       work as extra pre-seeded ids.

const config = require('./config.json');
// All 589 Ascendant card fragment item ids, extracted 2026-12-13 from
// https://ascendanttera.com/items/?category=Cards+%26+collectibles&type=Card+fragment
// Baked in so the mod works with zero setup; learn mode remains as a
// fallback for anything not in this list (e.g. complete cards).
const bakedCardIds = require('./card-fragments.json').ids;

module.exports = function AutoCardConsume(mod) {
    // Persistent state lives in Toolbox settings (module_settings.json,
    // enabled via options.settingsVersion in module.json). Fall back to
    // config.json alone if this Toolbox build has no settings API.
    const settings = (mod.settings && typeof mod.settings === 'object') ? mod.settings : null;
    if (settings && !Array.isArray(settings.cardIds)) settings.cardIds = [];
    const cardIds = new Set([...bakedCardIds, ...(config.cardIds || []), ...(settings ? settings.cardIds : [])]);
    let enabled = settings && typeof settings.enabled === 'boolean'
        ? settings.enabled
        : config.enabled !== false;

    function persist() {
        if (!settings) return false;
        settings.enabled = enabled;
        // Only learned/extra ids go to settings; the 589 baked-in
        // fragment ids already ship in card-fragments.json.
        const baked = new Set(bakedCardIds);
        settings.cardIds = [...cardIds].filter((id) => !baked.has(id));
        try {
            if (typeof mod.saveSettings === 'function') mod.saveSettings();
            return true;
        } catch (err) {
            log('Could not save settings:', err && err.message ? err.message : err);
            return false;
        }
    }
    let debug = !!config.debug;
    let learnNext = false;
    let rawHook = null;
    let rawTimer = null;

    // dbid (string) -> { id, amount } for inventory container 0.
    const inventory = new Map();

    const versions = Object.assign(
        { C_USE_ITEM: 3, S_ITEMLIST: 6 },
        config.versions || {}
    );

    function log(...args) {
        mod.log('[autocard]', ...args);
    }

    function message(text) {
        if (mod.command && mod.command.message) mod.command.message(text);
        log(text);
    }

    // Hook with definition-version fallback: private-server Toolbox
    // builds ship different .def versions per patch (Ascendant has no
    // S_ITEMLIST v6, for example). Try the configured version first,
    // then walk down until one sticks, and log which version won.
    function hookAnyVersion(name, preferred, callback) {
        const candidates = [...new Set([preferred, 7, 6, 5, 4, 3, 2, 1])];
        let lastError = null;
        for (const version of candidates) {
            try {
                const handle = mod.hook(name, version, callback);
                log(`Hooked ${name} definition v${version}`);
                return handle;
            } catch (err) {
                lastError = err;
            }
        }
        throw lastError || new Error(`No definition version worked for ${name}`);
    }

    // --- Inventory tracking -------------------------------------------------
    // S_ITEMLIST arrives in batches (first/more flags). We merge entries;
    // amount 0 means the slot was emptied.
    hookAnyVersion('S_ITEMLIST', versions.S_ITEMLIST, (event) => {
        if (event.container !== 0) return; // 0 = inventory
        for (const item of event.items || []) {
            const key = String(item.dbid);
            if (!item.amount) inventory.delete(key);
            else inventory.set(key, { id: item.id, amount: item.amount });
        }
    });

    // --- The consume hook ---------------------------------------------------
    hookAnyVersion('C_USE_ITEM', versions.C_USE_ITEM, (event) => {
        if (debug || learnNext) {
            log('C_USE_ITEM', JSON.stringify({
                id: event.id,
                dbid: String(event.dbid),
                amount: event.amount,
                stack: inventory.get(String(event.dbid)) || null,
            }));
        }

        if (learnNext) {
            learnNext = false;
            cardIds.add(event.id);
            message(persist()
                ? `Learned card item id ${event.id} and saved it. It will still be known after a restart.`
                : `Learned card item id ${event.id} for this session. Settings saving is unavailable, so add it to cardIds in config.json to keep it.`);
            return; // let this first use go through untouched
        }

        if (!enabled) return;
        if (!cardIds.has(event.id)) return;

        const stack = inventory.get(String(event.dbid));
        if (!stack || stack.amount <= event.amount) return;

        if (debug) log(`Rewriting amount ${event.amount} -> ${stack.amount} for item ${event.id}`);
        event.amount = stack.amount;
        return true; // pass modified packet
    });

    // --- Raw packet discovery ----------------------------------------------
    function armRawLog(seconds) {
        disarmRawLog();
        message(`Raw packet log armed for ${seconds}s. Right-click a card stack and confirm a quantity now.`);
        rawHook = mod.hook('*', 'raw', (code, data, incoming, fake) => {
            if (incoming || fake) return; // client -> server only
            // Hex dump lets us identify unknown packets (e.g. the
            // right-click packet that precedes the quantity dialog)
            // and find item id / dbid fields inside them.
            log(`raw C opcode=${code} bytes=${data.length} hex=${data.toString('hex')}`);
        });
        rawTimer = setTimeout(() => {
            disarmRawLog();
            message('Raw packet log disarmed.');
        }, seconds * 1000);
    }

    function disarmRawLog() {
        if (rawHook) { mod.unhook(rawHook); rawHook = null; }
        if (rawTimer) { clearTimeout(rawTimer); rawTimer = null; }
    }

    // --- Commands ------------------------------------------------------------
    if (mod.command) {
        mod.command.add('autocard', (arg, arg2) => {
            switch ((arg || '').toLowerCase()) {
                case 'on':
                    enabled = true;
                    persist();
                    message('Auto Card Consume enabled.');
                    break;
                case 'off':
                    enabled = false;
                    persist();
                    message('Auto Card Consume disabled.');
                    break;
                case 'forget': {
                    // /8 autocard forget <id>  |  /8 autocard forget all
                    const target = String(arg2 || '').toLowerCase();
                    if (target === 'all') {
                        cardIds.clear();
                        for (const id of bakedCardIds) cardIds.add(id);
                        persist();
                        message('Forgot all learned card item ids. Baked-in fragment ids remain.');
                    } else if (cardIds.delete(Number(target))) {
                        persist();
                        message(`Forgot card item id ${target}.`);
                    } else {
                        message(`Card item id ${target || '(missing)'} was not in the known list.`);
                    }
                    break;
                }
                case 'debug':
                    debug = true;
                    armRawLog(30);
                    break;
                case 'learn':
                    learnNext = true;
                    message('Learn mode: use (consume) one card manually and its item id will be recorded.');
                    break;
                case 'cards': {
                    const baked = new Set(bakedCardIds);
                    const learned = [...cardIds].filter((id) => !baked.has(id));
                    message(`Known card item ids: ${bakedCardIds.length} baked-in fragments + ${learned.length} learned${learned.length ? ` (${learned.join(', ')})` : ''}.`);
                    break;
                }
                default:
                    message(`Auto Card Consume is ${enabled ? 'enabled' : 'disabled'}. Commands: on, off, debug, learn, cards, forget <id|all>.`);
            }
        });
    }

    this.destructor = () => disarmRawLog();
};
