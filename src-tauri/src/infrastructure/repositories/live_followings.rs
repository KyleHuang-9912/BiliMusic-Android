//! Cached followed-creator list for the live page.
//!
//! Walking every page of `x/relation/followings` on each refresh is the most
//! expensive part of the live screen, and membership changes rarely. The list
//! is stored in the profile database and compared with the cloud on a timer;
//! every live-status refresh then only reads the cached ids.
use rusqlite::{Connection, params};

/// When the cached list was last compared, with the cloud total and account.
pub(crate) type CachedState = (i64, i64, i64);

pub(crate) fn mids(c: &Connection) -> rusqlite::Result<Vec<i64>> {
    let mut statement = c.prepare("SELECT mid FROM live_followings ORDER BY mid")?;
    let rows = statement.query_map([], |row| row.get::<_, i64>(0))?;
    rows.collect()
}

pub(crate) fn state(c: &Connection) -> rusqlite::Result<Option<CachedState>> {
    let mut statement =
        c.prepare("SELECT synced_at,total,uid FROM live_following_state WHERE singleton=1")?;
    let mut rows = statement.query([])?;
    match rows.next()? {
        Some(row) => Ok(Some((row.get(0)?, row.get(1)?, row.get(2)?))),
        None => Ok(None),
    }
}

/// Replaces the whole list after a full walk (only membership changes touch it).
pub(crate) fn replace(
    c: &mut Connection,
    mids: &[i64],
    total: i64,
    uid: i64,
    synced_at: i64,
) -> rusqlite::Result<()> {
    let tx = c.transaction()?;
    tx.execute("DELETE FROM live_followings", [])?;
    {
        let mut insert =
            tx.prepare("INSERT OR REPLACE INTO live_followings(mid,synced_at) VALUES(?1,?2)")?;
        for mid in mids {
            insert.execute(params![mid, synced_at])?;
        }
    }
    tx.execute(
        "INSERT INTO live_following_state(singleton,synced_at,total,uid) VALUES(1,?1,?2,?3)
         ON CONFLICT(singleton) DO UPDATE SET
            synced_at=excluded.synced_at, total=excluded.total, uid=excluded.uid",
        params![synced_at, total, uid],
    )?;
    tx.commit()
}

/// Records that the cached list still matched the cloud (no membership change).
pub(crate) fn touch(c: &Connection, synced_at: i64) -> rusqlite::Result<()> {
    c.execute(
        "UPDATE live_following_state SET synced_at=?1 WHERE singleton=1",
        params![synced_at],
    )?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::infrastructure::migrations::migrate;

    fn database() -> Connection {
        let c = Connection::open_in_memory().unwrap();
        migrate(&c).unwrap();
        c
    }

    #[test]
    fn a_full_walk_replaces_the_cached_membership() {
        let mut c = database();
        replace(&mut c, &[1, 2, 3], 3, 42, 1000).unwrap();
        assert_eq!(mids(&c).unwrap(), vec![1, 2, 3]);
        assert_eq!(state(&c).unwrap(), Some((1000, 3, 42)));
        replace(&mut c, &[2, 4], 3, 42, 2000).unwrap();
        assert_eq!(mids(&c).unwrap(), vec![2, 4]);
        assert_eq!(state(&c).unwrap(), Some((2000, 3, 42)));
    }

    #[test]
    fn a_matching_compare_only_moves_the_sync_time() {
        let mut c = database();
        replace(&mut c, &[7, 8], 2, 42, 1000).unwrap();
        touch(&c, 5000).unwrap();
        assert_eq!(state(&c).unwrap(), Some((5000, 2, 42)));
        assert_eq!(mids(&c).unwrap(), vec![7, 8]);
    }

    #[test]
    fn an_empty_database_has_no_state() {
        let c = database();
        assert!(state(&c).unwrap().is_none());
        assert!(mids(&c).unwrap().is_empty());
    }
}
