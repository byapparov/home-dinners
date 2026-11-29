// The household's shared plan and pantry, kept as one versioned row in Postgres.

export const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);

// Quality preferences: mark codes wanted for all ingredients ('*') or for one ingredient. Optional, so
// plans saved before quality marks still load.
export function validPreferences(preferences) {
  return preferences === undefined || (isRecord(preferences) && Object.values(preferences)
    .every(marks => Array.isArray(marks) && marks.length <= 20 && marks.every(mark => typeof mark === 'string' && mark.length <= 40)));
}

// Weekly plans, pantry stock, which pantry rows are still examples, and quality preferences.
export function validState(state) {
  return isRecord(state) && isRecord(state.weeks) && isRecord(state.pantry) && Array.isArray(state.exampleIds)
    && Object.entries(state.weeks).every(([week, plan]) => /^\d{4}-\d{2}-\d{2}$/.test(week) && isRecord(plan))
    && Object.values(state.pantry).every(amount => typeof amount === 'number' && Number.isFinite(amount) && amount >= 0)
    && state.exampleIds.every(id => typeof id === 'string')
    && validPreferences(state.markPreferences);
}

export async function loadHousehold(db) {
  const { rows } = await db.query('SELECT version, state FROM home_cooking.household_state WHERE id = 1');
  return rows.length ? { version: rows[0].version, state: rows[0].state } : { version: 0, state: null };
}

// Saves only when `expected` is the version the browser started from. Returns { version } after a
// save, or { conflict } holding the current copy when someone else saved first.
export async function saveHousehold(db, expected, state) {
  const { rows } = expected === 0
    ? await db.query(`
        INSERT INTO home_cooking.household_state (id, version, state) VALUES (1, 1, $1)
        ON CONFLICT (id) DO NOTHING RETURNING version`, [JSON.stringify(state)])
    : await db.query(`
        UPDATE home_cooking.household_state SET version = version + 1, state = $2, saved_at = now()
        WHERE id = 1 AND version = $1 RETURNING version`, [expected, JSON.stringify(state)]);
  return rows.length ? { version: rows[0].version } : { conflict: await loadHousehold(db) };
}

// Copies a household file from the earlier file store, keeping its version so open browsers stay in step.
export async function importHousehold(db, { version, state }, { replace = false } = {}) {
  if (!Number.isInteger(version) || version < 1 || !validState(state)) throw new Error('The household file has no valid version and plan.');
  const { rows } = await db.query(`
    INSERT INTO home_cooking.household_state (id, version, state) VALUES (1, $1, $2)
    ON CONFLICT (id) DO UPDATE SET version = excluded.version, state = excluded.state, saved_at = now()
    WHERE $3
    RETURNING version`, [version, JSON.stringify(state), replace]);
  return rows.length > 0;
}
