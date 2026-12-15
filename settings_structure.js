// Settings UI structure for tera-mod-ui (Toolbox GUI mode).
module.exports = [
    { key: 'enabled', name: 'Mod enabled', type: 'bool' },
    { key: 'autoEat', name: 'Auto-consume card stacks (/8 eat)', type: 'bool' },
    { key: 'confirmRare', name: 'Ask before consuming rare stacks', type: 'bool' },
    { key: 'collectionExport', name: 'Export collection to Toolbox log at login', type: 'bool' },
    { key: 'leftoverReporting', name: 'Report leftover stacks', type: 'bool' },
    { key: 'quietMode', name: 'Quiet mode (hide Consumed lines in chat)', type: 'bool' },
    { key: 'loginMessage', name: 'Show auto-consume state at login', type: 'bool' },
    { key: 'chatColors', name: 'Chat colors (rarity, Yes/No, Enable/Disable)', type: 'bool' },
    { key: 'debugLogging', name: 'Debug logging', type: 'bool' },
];
