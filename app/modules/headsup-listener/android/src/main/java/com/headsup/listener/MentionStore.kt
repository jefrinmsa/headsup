package com.headsup.listener

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper

/**
 * Local history (FR-L8, FR-C2). By design there is no column that could hold message text,
 * a title or a conversation name: only the token, the source app and timings.
 */
internal class MentionStore private constructor(ctx: Context) : SQLiteOpenHelper(ctx, DB_NAME, null, 1) {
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
  }

  override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) = Unit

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

  fun clear() {
    writableDatabase.execSQL("DELETE FROM mentions")
    writableDatabase.execSQL("DELETE FROM network_log")
  }

  companion object {
    const val DB_NAME = "headsup.db"
    const val MAX_ROWS = 1_000L
    @Volatile private var instance: MentionStore? = null
    fun get(ctx: Context): MentionStore =
      instance ?: synchronized(this) { instance ?: MentionStore(ctx.applicationContext).also { instance = it } }
  }
}
