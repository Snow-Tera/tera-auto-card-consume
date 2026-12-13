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
//                       its template id added to cardIds in memory and
//                       printed to the log so you can paste it into
//                       config.json permanently.

const config = require('./config.json');

module.exports = function AutoCardConsume(mod) {
    const cardIds = new Set(config.cardIds || []);
    let enabled = config.enabled !== false;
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

    // --- Inventory tracking -------------------------------------------------
    // S_ITEMLIST arrives in batches (first/more flags). We merge entries;
    // amount 0 means the slot was emptied.
    mod.hook('S_ITEMLIST', versions.S_ITEMLIST, (event) => {
        if (event.container !== 0) return; // 0 = inventory
        for (const item of event.items || []) {
            const key = String(item.dbid);
            if (!item.amount) inventory.delete(key);
            else inventory.set(key, { id: item.id, amount: item.amount });
        }
    });

    // --- The consume hook ---------------------------------------------------
    mod.hook('C_USE_ITEM', versions.C_USE_ITEM, (event) => {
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
            message(`Learned card item id ${event.id}. Add it to cardIds in config.json to keep it after restart.`);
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
            log(`raw C opcode=${code} bytes=${data.length}`);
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
        mod.command.add('autocard', (arg) => {
            switch ((arg || '').toLowerCase()) {
                case 'on':
                    enabled = true;
                    message('Auto Card Consume enabled.');
                    break;
                case 'off':
                    enabled = false;
                    message('Auto Card Consume disabled.');
                    break;
                case 'debug':
                    debug = true;
                    armRawLog(30);
                    break;
                case 'learn':
                    learnNext = true;
                    message('Learn mode: use (consume) one card manually and its item id will be recorded.');
                    break;
                case 'cards':
                    message(`Known card item ids: ${[...cardIds].join(', ') || '(none yet)'}`);
                    break;
                default:
                    message(`Auto Card Consume is ${enabled ? 'enabled' : 'disabled'}. Commands: on, off, debug, learn, cards.`);
            }
        });
    }

    this.destructor = () => disarmRawLog();
};
