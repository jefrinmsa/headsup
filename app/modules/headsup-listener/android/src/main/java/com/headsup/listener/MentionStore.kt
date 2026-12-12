package com.headsup.listener

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper

/**
 * Local history (FR-L8, FR-C2) and watched tokens (FR-A13). By design there is no column that could hold
 * message text, a title or a conversation name: only tokens, the source app, timings and public token facts.
 */
internal class MentionStore private constructor(ctx: Context) : SQLiteOpenHelper(ctx, DB_NAME, null, DB_VERSION) {
  init {
    // Remove the pre-release scheduler cache. Attempts now share the lifetime of the watch row.
    ctx.deleteSharedPreferences("watch_attempts")
  }

  override fun onCreate(db: SQLiteDatabase) {
    db.execSQL(
      """CREATE TABLE mentions (
           id INTEGER PRIMARY KEY AUTOINCREMENT,
           token TEXT NOT NULL,
           source_package TEXT NOT NULL,
           detected_at INTEGER NOT NULL,
           card_status TEXT NOT NULL,
           card_latency_ms INTEGER)"""
    )
    db.execSQL(
      """CREATE TABLE network_log (
           id INTEGER PRIMARY KEY AUTOINCREMENT,
           at INTEGER NOT NULL,
           method TEXT NOT NULL,
           path TEXT NOT NULL,
           query TEXT NOT NULL,
           status INTEGER NOT NULL)"""
    )
    db.execSQL("CREATE INDEX mentions_detected ON mentions(detected_at DESC)")
    createWatches(db)
  }

  override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) {
    if (oldVersion < 2) createWatches(db)
    else if (oldVersion < 3) db.execSQL("ALTER TABLE watches ADD COLUMN attempted_at INTEGER")
  }

  /**
   * One row per watched mint. `base` is the facts when the user watched (JSON of [WatchFacts]), `last` the
   * latest check, `alerted` the change keys already notified. Public market data only.
   */
  private fun createWatches(db: SQLiteDatabase) {
    db.execSQL(
      """CREATE TABLE IF NOT EXISTS watches (
           mint TEXT PRIMARY KEY,
           symbol TEXT,
           watched_at INTEGER NOT NULL,
           base TEXT,
           last TEXT,
           checked_at INTEGER,
           attempted_at INTEGER,
           data_at INTEGER,
           alerted TEXT NOT NULL DEFAULT '')"""
    )
  }

  fun insertMention(token: String, sourcePackage: String, detectedAt: Long, status: String): Long {
    val id = writableDatabase.insert("mentions", null, ContentValues().apply {
      put("token", token); put("source_package", sourcePackage); put("detected_at", detectedAt); put("card_status", status)
    })
    trim("mentions", id)
    return id
  }

  /** Keep the newest [MAX_ROWS] rows (ARCHITECTURE §2). */
  private fun trim(table: String, lastId: Long) {
    if (lastId > MAX_ROWS) writableDatabase.delete(table, "id <= ?", arrayOf((lastId - MAX_ROWS).toString()))
  }

  fun updateMention(id: Long, status: String, latencyMs: Long?) {
    writableDatabase.update("mentions", ContentValues().apply {
      put("card_status", status); if (latencyMs != null) put("card_latency_ms", latencyMs)
    }, "id = ?", arrayOf(id.toString()))
  }

  /** Latest queued mention for a token (used when the flood queue drains). */
  fun latestQueuedId(token: String): Long? =
    readableDatabase.rawQuery(
      "SELECT id FROM mentions WHERE token = ? AND card_status = 'queued' ORDER BY id DESC LIMIT 1", arrayOf(token)
    ).use { c -> if (c.moveToFirst()) c.getLong(0) else null }

  fun mentions(limit: Int): List<Map<String, Any?>> =
    readableDatabase.rawQuery(
      "SELECT id, token, source_package, detected_at, card_status, card_latency_ms FROM mentions ORDER BY id DESC LIMIT ?",
      arrayOf(limit.coerceIn(1, 500).toString())
    ).use { c ->
      buildList {
        while (c.moveToNext()) add(
          mapOf(
            "id" to c.getLong(0), "token" to c.getString(1), "sourcePackage" to c.getString(2),
            "detectedAt" to c.getLong(3).toDouble(), "cardStatus" to c.getString(4),
            "cardLatencyMs" to (if (c.isNull(5)) null else c.getLong(5).toDouble()),
          )
        )
      }
    }

  fun logRequest(at: Long, method: String, path: String, query: String, status: Int) {
    val id = writableDatabase.insert("network_log", null, ContentValues().apply {
      put("at", at); put("method", method); put("path", path); put("query", query); put("status", status)
    })
    trim("network_log", id)
  }

  fun networkLog(limit: Int): List<Map<String, Any?>> =
    readableDatabase.rawQuery(
      "SELECT id, at, method, path, query, status FROM network_log ORDER BY id DESC LIMIT ?",
      arrayOf(limit.coerceIn(1, 500).toString())
    ).use { c ->
      buildList {
        while (c.moveToNext()) add(
          mapOf(
            "id" to c.getLong(0), "at" to c.getLong(1).toDouble(), "method" to c.getString(2),
            "path" to c.getString(3), "query" to c.getString(4), "status" to c.getInt(5),
          )
        )
      }
    }

  data class Watch(
    val mint: String,
    val symbol: String?,
    val watchedAt: Long,
    val base: WatchFacts?,
    val last: WatchFacts?,
    val checkedAt: Long?,
    val attemptedAt: Long?,
    val dataAt: Long?,
    val alerted: Set<String>,
  )

  /**
   * Adds a watch, or refreshes it when the user watches again. With [base] the comparison restarts from
   * those facts; without it (a watch synced from the app's list) an existing row keeps its own baseline,
   * and a new row takes the first check's facts as its baseline.
   */
  @Synchronized
  fun upsertWatch(mint: String, symbol: String?, watchedAt: Long, base: WatchFacts?) {
    val db = writableDatabase
    val exists = db.rawQuery("SELECT 1 FROM watches WHERE mint = ?", arrayOf(mint)).use { it.moveToFirst() }
    val values = ContentValues().apply {
      put("symbol", symbol)
      put("watched_at", watchedAt)
      if (base != null) {
        put("base", base.toJson())
        put("last", base.toJson())
        putNull("checked_at")
        putNull("data_at")
        putNull("attempted_at")
        put("alerted", "")
      }
    }
    if (exists) {
      db.update("watches", values, "mint = ?", arrayOf(mint))
    } else {
      values.put("mint", mint)
      if (!values.containsKey("alerted")) values.put("alerted", "")
      db.insert("watches", null, values)
    }
  }

  @Synchronized
  fun removeWatch(mint: String) {
    writableDatabase.delete("watches", "mint = ?", arrayOf(mint))
  }

  /** Keeps exactly [mints] (the app's watch list): removes the others. */
  @Synchronized
  fun retainWatches(mints: Set<String>) {
    watches().filter { it.mint !in mints }.forEach { removeWatch(it.mint) }
  }

  /** After a successful check. A row without a baseline takes [now] as its baseline. */
  @Synchronized
  fun recordCheck(mint: String, now: WatchFacts, checkedAt: Long, dataAt: Long?, alerted: Set<String>, setBase: Boolean) {
    writableDatabase.update("watches", ContentValues().apply {
      put("last", now.toJson())
      put("checked_at", checkedAt)
      if (dataAt != null) put("data_at", dataAt) else putNull("data_at")
      put("alerted", WatchRules.encodeKeys(alerted))
      if (setBase) put("base", now.toJson())
    }, "mint = ?", arrayOf(mint))
  }

  /** Newest watch first. */
  fun watches(): List<Watch> =
    readableDatabase.rawQuery(
      "SELECT mint, symbol, watched_at, base, last, checked_at, data_at, alerted, attempted_at FROM watches ORDER BY watched_at DESC",
      null,
    ).use { c ->
      buildList {
        while (c.moveToNext()) add(
          Watch(
            mint = c.getString(0),
            symbol = if (c.isNull(1)) null else c.getString(1),
            watchedAt = c.getLong(2),
            base = WatchFacts.fromJson(if (c.isNull(3)) null else c.getString(3)),
            last = WatchFacts.fromJson(if (c.isNull(4)) null else c.getString(4)),
            attemptedAt = if (c.isNull(8)) null else c.getLong(8),
            checkedAt = if (c.isNull(5)) null else c.getLong(5),
            dataAt = if (c.isNull(6)) null else c.getLong(6),
            alerted = WatchRules.decodeKeys(c.getString(7)),
          )
        )
      }
    }

  fun beginAttempt(watch: Watch, now: Long): Boolean =
    writableDatabase.update("watches", ContentValues().apply { put("attempted_at", now) },
      "mint = ? AND watched_at = ?", arrayOf(watch.mint, watch.watchedAt.toString())) == 1

  /** A token can be removed or watched again while the network request is in flight. */
  @Synchronized
  fun finishIfCurrent(watch: Watch, save: () -> Unit) {
    val current = readableDatabase.rawQuery(
      "SELECT 1 FROM watches WHERE mint = ? AND watched_at = ?",
      arrayOf(watch.mint, watch.watchedAt.toString())
    ).use { it.moveToFirst() }
    if (current) save()
  }

  @Synchronized
  fun clear() {
    writableDatabase.execSQL("DELETE FROM mentions")
    writableDatabase.execSQL("DELETE FROM network_log")
    writableDatabase.execSQL("DELETE FROM watches")
  }

  companion object {
    const val DB_NAME = "headsup.db"
    const val DB_VERSION = 3
    const val MAX_ROWS = 1_000L
    @Volatile private var instance: MentionStore? = null
    fun get(ctx: Context): MentionStore =
      instance ?: synchronized(this) { instance ?: MentionStore(ctx.applicationContext).also { instance = it } }
  }
}
