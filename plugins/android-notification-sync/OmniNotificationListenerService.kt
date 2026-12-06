package com.rupya.nativeapp.notification

import android.app.Notification
import android.content.ComponentName
import android.content.Context
import android.os.Build
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import androidx.core.app.NotificationManagerCompat
import org.json.JSONArray
import org.json.JSONObject
import java.lang.ref.WeakReference
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicInteger

data class CapturedNativeNotification(
  val id: String,
  val packageName: String,
  val title: String,
  val text: String,
  val timestamp: Long
)

/**
 * On-device Android NotificationListenerService for Rupya.
 * Listens exclusively to user-selected bank and e-wallet packages, sweeps unread
 * active tray notifications on connect/drain (resilient to MIUI/HyperOS background kills),
 * and buffers financial mutation notifications locally in SharedPreferences.
 */
class OmniNotificationListenerService : NotificationListenerService() {

  override fun onListenerConnected() {
    super.onListenerConnected()
    isServiceConnected = true
    activeServiceRef = WeakReference(this)
    val captured = syncActiveNotifications(applicationContext, this)
    if (captured > 0) {
      onNewNotificationListener?.invoke()
    }
  }

  override fun onListenerDisconnected() {
    isServiceConnected = false
    activeServiceRef = null
    super.onListenerDisconnected()
  }

  override fun onNotificationPosted(sbn: StatusBarNotification?) {
    if (sbn == null) return
    val ctx = applicationContext
    if (ingestStatusBarNotification(ctx, sbn, markActiveKey = true)) {
      onNewNotificationListener?.invoke()
    }
  }

  companion object {
    private const val PREFS_NAME = "omniwealth_native_notif_sync_v1"
    private const val KEY_SYNC_ENABLED = "sync_enabled"
    private const val KEY_MONITORED_PACKAGES = "monitored_packages"
    private const val KEY_PENDING_QUEUE = "pending_queue"
    private const val KEY_CAPTURED_ACTIVE_KEYS = "captured_active_keys_v1"
    private const val MAX_QUEUE_SIZE = 100
    private const val MAX_ACTIVE_KEYS = 150
    private const val RAPID_DEDUP_WINDOW_MS = 5_000L

    private val queueLock = Any()
    private val seqCounter = AtomicInteger(0)
    private val recentPosts = ConcurrentHashMap<String, Long>()

    @Volatile
    var isServiceConnected: Boolean = false

    @Volatile
    var activeServiceRef: WeakReference<OmniNotificationListenerService>? = null

    @Volatile
    var onNewNotificationListener: (() -> Unit)? = null

    val DEFAULT_MONITORED_PACKAGES: Set<String> = setOf(
      "com.bca",
      "com.bca.mybca.omni.android",
      "id.bmri.livin",
      "id.co.mandiri.livin",
      "id.co.bri.brimo",
      "src.com.bni",
      "id.co.bni.wondr",
      "com.jago.digitalBanking",
      "com.jago.digitalbanking",
      "id.co.bankbkemobile.digitalbank",
      "com.seabank.id",
      "com.gojek.app",
      "com.gojek.gopay",
      "com.gopay.app",
      "ovo.id",
      "id.dana",
      "com.shopee.id",
      "com.shopeepay.id"
    )

    fun isNotificationAccessEnabled(context: Context): Boolean {
      return try {
        NotificationManagerCompat.getEnabledListenerPackages(context).contains(context.packageName)
      } catch (_: Exception) {
        false
      }
    }

    fun requestServiceRebindIfNeeded(context: Context) {
      if (isServiceConnected) return
      if (!isNotificationAccessEnabled(context)) return
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
        try {
          requestRebind(ComponentName(context, OmniNotificationListenerService::class.java))
        } catch (_: Exception) {
          // Best-effort nudge for OS battery managers (MIUI/HyperOS/ColorOS)
        }
      }
    }

    fun isSyncEnabled(context: Context): Boolean {
      val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      return prefs.getBoolean(KEY_SYNC_ENABLED, true)
    }

    fun setSyncEnabled(context: Context, enabled: Boolean) {
      val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      prefs.edit().putBoolean(KEY_SYNC_ENABLED, enabled).apply()
      if (enabled) {
        requestServiceRebindIfNeeded(context)
      }
    }

    fun getMonitoredPackages(context: Context): Set<String> {
      val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      val saved = prefs.getStringSet(KEY_MONITORED_PACKAGES, null)
      return saved?.toSet() ?: DEFAULT_MONITORED_PACKAGES
    }

    fun setMonitoredPackages(context: Context, packages: Set<String>) {
      val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      prefs.edit().putStringSet(KEY_MONITORED_PACKAGES, HashSet(packages)).apply()
    }

    private val NON_TX_NOISE_REGEX = Regex(
      "(?i)(\\bkode\\s*otp\\b|\\botp\\b|kode\\s+verifikasi|jangan\\s+(?:pernah\\s+)?(?:berikan|bagikan)\\s+kode|\\bpromo\\b|\\bdiskon\\b|potongan\\s+harga|\\bpenawaran\\b|\\bdapatkan\\b|\\bajukan\\b|\\bpinjaman\\b|kredit\\s+tanpa\\s+agunan|\\bkta\\b|limit\\s+kredit|\\bcicilan\\b|\\bvoucher\\b|\\bkupon\\b|\\bundian\\b|\\bhadiah\\b|spesial\\s+untuk|klaim\\s+sekarang|daftar\\s+sekarang|bunga\\s+ringan|gratis\\s+biaya|cashback\\s+(?:hingga|sampai|up\\s*to)|(?:up\\s*to|s\\.?d\\.?|s/d|maksimal)\\s*(?:rp|idr)|minimal\\s+(?:transaksi|belanja)|\\bekstra\\s+poin\\b)"
    )

    private fun isLikelyNonTransactionNoise(text: String): Boolean {
      return NON_TX_NOISE_REGEX.containsMatchIn(text)
    }

    private fun extractNotificationText(notification: Notification): Pair<String, String> {
      val extras = notification.extras ?: return Pair("", "")
      val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()?.trim().orEmpty()
      val bigText = extras.getCharSequence(Notification.EXTRA_BIG_TEXT)?.toString()?.trim().orEmpty()
      val shortText = extras.getCharSequence(Notification.EXTRA_TEXT)?.toString()?.trim().orEmpty()
      val subText = extras.getCharSequence(Notification.EXTRA_SUB_TEXT)?.toString()?.trim().orEmpty()

      val linesText = extras.getCharSequenceArray(Notification.EXTRA_TEXT_LINES)
        ?.mapNotNull { it?.toString()?.trim() }
        ?.filter { it.isNotEmpty() }
        ?.joinToString(" ")
        .orEmpty()

      val body = when {
        bigText.isNotEmpty() -> bigText
        shortText.isNotEmpty() -> shortText
        linesText.isNotEmpty() -> linesText
        else -> subText
      }

      val combined = when {
        body.isEmpty() -> title
        title.isEmpty() -> body
        body.contains(title, ignoreCase = true) -> body
        else -> "$title: $body"
      }.trim()

      return Pair(title, combined)
    }

    private fun ingestStatusBarNotification(
      ctx: Context,
      sbn: StatusBarNotification,
      markActiveKey: Boolean
    ): Boolean {
      if (!isSyncEnabled(ctx)) return false

      val notification = sbn.notification ?: return false
      if ((notification.flags and Notification.FLAG_ONGOING_EVENT) != 0) return false
      if ((notification.flags and Notification.FLAG_GROUP_SUMMARY) != 0) return false

      val pkg = sbn.packageName ?: return false
      if (pkg == ctx.packageName) return false

      val monitored = getMonitoredPackages(ctx)
      if (!monitored.contains(pkg)) return false

      val (title, combined) = extractNotificationText(notification)
      if (combined.length < 4 || isLikelyNonTransactionNoise(combined)) return false

      val now = System.currentTimeMillis()
      val postTime = if (sbn.postTime > 0L) sbn.postTime else now
      val activeSignature = "$pkg|$postTime|${combined.hashCode()}"

      synchronized(queueLock) {
        if (markActiveKey && hasActiveSignature(ctx, activeSignature)) {
          return false
        }

        val dedupKey = "$pkg|$combined"
        val lastPosted = recentPosts[dedupKey]
        if (lastPosted != null && now - lastPosted < RAPID_DEDUP_WINDOW_MS) {
          if (markActiveKey) recordActiveSignature(ctx, activeSignature)
          return false
        }
        recentPosts[dedupKey] = now
        if (recentPosts.size > 100) {
          recentPosts.entries.removeIf { now - it.value > RAPID_DEDUP_WINDOW_MS }
        }

        if (markActiveKey) {
          recordActiveSignature(ctx, activeSignature)
        }
        enqueueNotification(ctx, pkg, title, combined, postTime)
        return true
      }
    }

    /**
     * Sweeps unread notifications still present in Android's notification drawer.
     * Recovers missed bank alerts on devices where OEM battery savers (e.g. HyperOS/MIUI)
     * paused background NotificationListenerService delivery.
     */
    fun syncActiveNotifications(
      ctx: Context,
      explicitService: OmniNotificationListenerService? = null
    ): Int {
      if (!isSyncEnabled(ctx) || !isNotificationAccessEnabled(ctx)) return 0
      val service = explicitService ?: activeServiceRef?.get() ?: return 0
      val activeList = try {
        service.activeNotifications
      } catch (_: Exception) {
        null
      } ?: return 0

      var added = 0
      for (sbn in activeList) {
        if (sbn != null && ingestStatusBarNotification(ctx, sbn, markActiveKey = true)) {
          added++
        }
      }
      return added
    }

    private fun hasActiveSignature(context: Context, signature: String): Boolean {
      val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      val raw = prefs.getString(KEY_CAPTURED_ACTIVE_KEYS, "[]") ?: "[]"
      return try {
        val arr = JSONArray(raw)
        for (i in 0 until arr.length()) {
          if (arr.optString(i) == signature) return true
        }
        false
      } catch (_: Exception) {
        false
      }
    }

    private fun recordActiveSignature(context: Context, signature: String) {
      val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      val raw = prefs.getString(KEY_CAPTURED_ACTIVE_KEYS, "[]") ?: "[]"
      val arr = try {
        JSONArray(raw)
      } catch (_: Exception) {
        JSONArray()
      }
      for (i in 0 until arr.length()) {
        if (arr.optString(i) == signature) return
      }
      arr.put(signature)

      val bounded = if (arr.length() > MAX_ACTIVE_KEYS) {
        val trimmed = JSONArray()
        val start = arr.length() - MAX_ACTIVE_KEYS
        for (i in start until arr.length()) {
          trimmed.put(arr.optString(i))
        }
        trimmed
      } else {
        arr
      }
      prefs.edit().putString(KEY_CAPTURED_ACTIVE_KEYS, bounded.toString()).apply()
    }

    fun enqueueNotification(
      context: Context,
      packageName: String,
      title: String,
      text: String,
      timestamp: Long
    ) {
      synchronized(queueLock) {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val raw = prefs.getString(KEY_PENDING_QUEUE, "[]") ?: "[]"
        val arr = try {
          JSONArray(raw)
        } catch (_: Exception) {
          JSONArray()
        }

        val item = JSONObject().apply {
          put("id", "nat-${timestamp}-${seqCounter.incrementAndGet()}")
          put("packageName", packageName)
          put("title", title)
          put("text", text)
          put("timestamp", timestamp)
        }
        arr.put(item)

        val bounded = if (arr.length() > MAX_QUEUE_SIZE) {
          val trimmed = JSONArray()
          val start = arr.length() - MAX_QUEUE_SIZE
          for (i in start until arr.length()) {
            trimmed.put(arr.getJSONObject(i))
          }
          trimmed
        } else {
          arr
        }

        prefs.edit().putString(KEY_PENDING_QUEUE, bounded.toString()).apply()
      }
    }

    fun getPendingCount(context: Context): Int {
      synchronized(queueLock) {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val raw = prefs.getString(KEY_PENDING_QUEUE, "[]") ?: "[]"
        return try {
          JSONArray(raw).length()
        } catch (_: Exception) {
          0
        }
      }
    }

    fun consumePendingNotifications(context: Context): List<CapturedNativeNotification> {
      requestServiceRebindIfNeeded(context)
      syncActiveNotifications(context)

      synchronized(queueLock) {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val raw = prefs.getString(KEY_PENDING_QUEUE, "[]") ?: "[]"
        val arr = try {
          JSONArray(raw)
        } catch (_: Exception) {
          JSONArray()
        }

        if (arr.length() == 0) return emptyList()

        val result = ArrayList<CapturedNativeNotification>(arr.length())
        for (i in 0 until arr.length()) {
          val obj = arr.optJSONObject(i) ?: continue
          result.add(
            CapturedNativeNotification(
              id = obj.optString("id"),
              packageName = obj.optString("packageName"),
              title = obj.optString("title"),
              text = obj.optString("text"),
              timestamp = obj.optLong("timestamp", System.currentTimeMillis())
            )
          )
        }

        prefs.edit().putString(KEY_PENDING_QUEUE, "[]").apply()
        return result
      }
    }
  }
}
