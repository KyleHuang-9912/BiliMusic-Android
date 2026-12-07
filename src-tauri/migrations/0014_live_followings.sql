-- The followed-creator list is the expensive part of the live page: every
-- refresh used to walk every page of `x/relation/followings`. The membership
-- changes rarely, so the list is cached per profile and compared with the
-- cloud on a timer; each refresh only re-reads live status for the cached ids.
CREATE TABLE IF NOT EXISTS live_followings(
  mid INTEGER PRIMARY KEY,
  synced_at INTEGER NOT NULL
);

-- One row: when the cached list was last compared with the cloud, the cloud
-- total at that moment, and the account the list belongs to.
CREATE TABLE IF NOT EXISTS live_following_state(
  singleton INTEGER PRIMARY KEY CHECK(singleton = 1),
  synced_at INTEGER NOT NULL,
  total INTEGER NOT NULL,
  uid INTEGER NOT NULL DEFAULT 0
);
