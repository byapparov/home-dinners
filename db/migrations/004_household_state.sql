SET LOCAL search_path = home_cooking, pg_catalog;

-- The household's shared copy of the planner: weekly plans, pantry stock and which pantry rows are
-- still examples. Browsers replace it as a whole. A save names the version it started from, so a
-- browser with an older copy cannot overwrite someone else's newer change.
CREATE TABLE household_state (
    id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    version integer NOT NULL CHECK (version > 0),
    state jsonb NOT NULL CHECK (jsonb_typeof(state) = 'object'),
    saved_at timestamptz NOT NULL DEFAULT now()
);
