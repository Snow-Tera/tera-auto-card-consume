'use strict';

// Settings schema v1: { enabled: boolean, cardIds: number[] }
// Runs when module_settings.json is absent (fromVersion null) or its
// version differs from options.settingsVersion in module.json.
module.exports = function migrate(fromVersion, toVersion, settings) {
    const result = { enabled: true, cardIds: [] };
    if (settings && typeof settings.enabled === 'boolean') {
        result.enabled = settings.enabled;
    }
    if (settings && Array.isArray(settings.cardIds)) {
        result.cardIds = [...new Set(settings.cardIds.filter((id) => Number.isFinite(id)))];
    }
    return result;
};
