import {
  BankMutationResult,
  MonitoredBankApp,
  AutoSyncNotificationConfig,
  CapturedNotificationLog,
} from '../types';
import { AIParserService } from './ai-parser';
import { secureRandomHex } from '../utils/crypto';
import { callRustJson } from '../rust-bridge/wasm-runtime';

/**
 * Generate a cryptographically secure nonce for anti-replay deep link protection.
 * Base32-like, URL-safe, derives from CSPRNG. Backed by Web Crypto when available.
 */
export function generateNonce(): string {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  const randomHex = secureRandomHex(16);
  let nonce = '';
  for (let i = 0; i < 16; i++) {
    const byte = parseInt(randomHex.substring(i * 2, i * 2 + 2), 16);
    nonce += chars.charAt(byte % chars.length);
  }
  return `n_${nonce}`;
}

export const MONITORED_BANK_APPS: MonitoredBankApp[] = [
  {
    id: 'bca',
    name: 'BCA (m-BCA & myBCA)',
    type: 'BANK',
    packageName: 'com.bca',
    packageAliases: ['com.bca', 'com.bca.mybca.omni.android'],
    icon: 'landmark',
    color: '#00529C',
    sampleNotification: 'Transaksi QRIS Rp 48.500 di Kopi Kenangan Senopati berhasil dari rekening BCA Tahapan',
  },
  {
    id: 'mandiri',
    name: "Mandiri Livin'",
    type: 'BANK',
    packageName: 'id.bmri.livin',
    packageAliases: ['id.bmri.livin', 'id.co.mandiri.livin'],
    icon: 'landmark',
    color: '#003366',
    sampleNotification: 'Transfer masuk BI-FAST Rp 2.500.000 dari PT Karya Digital ke Mandiri Livin',
  },
  {
    id: 'bri',
    name: 'BRImo (Bank BRI)',
    type: 'BANK',
    packageName: 'id.co.bri.brimo',
    packageAliases: ['id.co.bri.brimo'],
    icon: 'landmark',
    color: '#00529C',
    sampleNotification: 'Transaksi QRIS Rp 35.000 di Alfamart berhasil dari rekening BRImo',
  },
  {
    id: 'bni',
    name: 'BNI Mobile & wondr',
    type: 'BANK',
    packageName: 'src.com.bni',
    packageAliases: ['src.com.bni', 'id.co.bni.wondr'],
    icon: 'landmark',
    color: '#F15A24',
    sampleNotification: 'Debit Rp 75.000 untuk transaksi di Indomaret BNI',
  },
  {
    id: 'jago',
    name: 'Bank Jago',
    type: 'BANK',
    packageName: 'com.jago.digitalBanking',
    packageAliases: ['com.jago.digitalBanking', 'com.jago.digitalbanking'],
    icon: 'smartphone',
    color: '#8B5CF6',
    sampleNotification: 'Pemberitahuan: Uang keluar Rp 62.000 untuk F&B via Kantong Utama Bank Jago',
  },
  {
    id: 'seabank',
    name: 'SeaBank Indonesia',
    type: 'BANK',
    packageName: 'id.co.bankbkemobile.digitalbank',
    packageAliases: ['id.co.bankbkemobile.digitalbank', 'com.seabank.id'],
    icon: 'landmark',
    color: '#F59E0B',
    sampleNotification: 'Transfer masuk Rp 150.000 ke rekening SeaBank Anda berhasil',
  },
  {
    id: 'gopay',
    name: 'GoPay / Gojek',
    type: 'E_WALLET',
    packageName: 'com.gojek.app',
    packageAliases: ['com.gojek.app', 'com.gojek.gopay', 'com.gopay.app'],
    icon: 'wallet',
    color: '#00AED6',
    sampleNotification: 'Pembayaran GoFood Rp 54.000 dengan GoPay berhasil',
  },
  {
    id: 'ovo',
    name: 'OVO',
    type: 'E_WALLET',
    packageName: 'ovo.id',
    packageAliases: ['ovo.id'],
    icon: 'wallet',
    color: '#4C3494',
    sampleNotification: 'Transaksi OVO Cash Rp 32.000 di Fore Coffee berhasil',
  },
  {
    id: 'dana',
    name: 'DANA Indonesia',
    type: 'E_WALLET',
    packageName: 'id.dana',
    packageAliases: ['id.dana'],
    icon: 'wallet',
    color: '#118EEA',
    sampleNotification: 'Pembayaran QRIS DANA Rp 28.000 berhasil',
  },
  {
    id: 'shopeepay',
    name: 'ShopeePay',
    type: 'E_WALLET',
    packageName: 'com.shopee.id',
    packageAliases: ['com.shopee.id', 'com.shopeepay.id'],
    icon: 'wallet',
    color: '#EE4D2D',
    sampleNotification: 'ShopeePay: Pembayaran merchant Rp 45.000 berhasil',
  },
];

export const NOTIFICATION_TEST_PRESETS = [
  {
    id: 'test-transfer-pair-bca',
    title: 'Pilar 2: Transfer Keluar (BCA)',
    badge: 'Leg 1 (BCA ➔ Jago)',
    appId: 'bca',
    text: 'Transfer keluar Rp 500.000 ke Bank Jago dari rekening BCA Tahapan',
  },
  {
    id: 'test-transfer-pair-jago',
    title: 'Pilar 2: Transfer Masuk (Jago)',
    badge: 'Leg 2 (Pair Match)',
    appId: 'jago',
    text: 'Pemberitahuan: Uang masuk Rp 500.000 via BI-FAST dari BCA ke Kantong Utama Bank Jago',
  },
  {
    id: 'test-transfer-single-gopay',
    title: 'Pilar 2: Direct Top Up GoPay',
    badge: 'BCA ➔ GoPay',
    appId: 'bca',
    text: 'Top up GoPay Rp 150.000 dari BCA Tahapan berhasil',
  },
  {
    id: 'test-transfer-jago-pockets',
    title: 'Pilar 2: Pindah Kantong Jago',
    badge: 'Utama ➔ Nabung',
    appId: 'jago',
    text: 'Pindah kantong Rp 200.000 dari Kantong Utama ke Kantong Nabung Bank Jago berhasil',
  },
  {
    id: 'test-jago-fnb',
    title: 'Jago Uang Keluar F&B',
    badge: 'Kantong Utama Jago',
    appId: 'jago',
    text: 'Pemberitahuan: Uang keluar Rp 62.000 untuk F&B via Kantong Utama Bank Jago',
  },
  {
    id: 'test-jago-interest',
    title: 'Jago Bunga Kantong',
    badge: 'Kantong Nabung Jago',
    appId: 'jago',
    text: 'Pemberitahuan: Bunga kantong Rp 15.200 telah ditambahkan ke Kantong Nabung Bank Jago',
  },
  {
    id: 'test-jago-rdn',
    title: 'Jago Top Up RDN Stockbit',
    badge: 'Jago ke RDN',
    appId: 'jago',
    text: 'Top up saldo RDN Rp 1.000.000 dari Kantong Utama ke RDN Stockbit Jago berhasil',
  },
  {
    id: 'test-qris',
    title: 'QRIS Kopi Kenangan',
    badge: 'BCA Tahapan',
    appId: 'bca',
    text: 'Transaksi QRIS Rp 48.500 di Kopi Kenangan Senopati berhasil dari rekening BCA Tahapan',
  },
  {
    id: 'test-salary',
    title: 'Transfer Masuk Gaji',
    badge: "Mandiri Livin'",
    appId: 'mandiri',
    text: 'Transfer masuk BI-FAST Rp 2.500.000 dari PT Karya Digital ke Mandiri Livin',
  },
  {
    id: 'test-rdn',
    title: 'Top Up RDN Saham',
    badge: 'BCA ke RDN',
    appId: 'bca',
    text: 'Top up RDN Stockbit BCA sebesar Rp 1.000.000 dari BCA Tahapan berhasil',
  },
  {
    id: 'test-gofood',
    title: 'GoFood GoPay',
    badge: 'GoPay',
    appId: 'gopay',
    text: 'Pembayaran GoFood Rp 54.000 dengan GoPay berhasil di Mie Gacoan',
  },
  {
    id: 'test-dana',
    title: 'QRIS DANA',
    badge: 'DANA',
    appId: 'dana',
    text: 'Pembayaran QRIS DANA Rp 28.000 di Janji Jiwa berhasil',
  },
  {
    id: 'test-brimo',
    title: 'BRImo Alfamart',
    badge: 'BRImo',
    appId: 'bri',
    text: 'Transaksi QRIS Rp 35.000 di Alfamart berhasil dari rekening BRImo',
  },
];

type NotificationListener = (payload: {
  result: BankMutationResult;
  log: CapturedNotificationLog;
}) => void;

class NotificationSyncServiceImpl {
  private listeners: Set<NotificationListener> = new Set();
  private recentHashes: Map<string, number> = new Map();
  private readonly HASH_COOLDOWN_MS = 5 * 60 * 1000; // 5 minutes duplicate protection

  /**
   * Subscribe to incoming notifications (for in-app Toast banner)
   */
  subscribe(listener: NotificationListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(payload: { result: BankMutationResult; log: CapturedNotificationLog }) {
    this.listeners.forEach((fn) => {
      try {
        fn(payload);
      } catch (err) {
        console.warn('Error in notification listener:', err);
      }
    });
  }

  /**
   * Simple deterministic hash for duplicate detection
   */
  private computeHash(text: string): string {
    const rustHash = callRustJson<string>('computeNotificationHash', { input: text });
    if (rustHash !== undefined) return rustHash;

    const clean = text.toLowerCase().replace(/[^a-z0-9]/g, '');
    let hash = 0;
    for (let i = 0; i < clean.length; i++) {
      hash = (hash << 5) - hash + clean.charCodeAt(i);
      hash |= 0;
    }
    return `hash-${hash}`;
  }

  private isDuplicate(text: string): boolean {
    const hash = this.computeHash(text);
    const now = Date.now();
    const lastSeen = this.recentHashes.get(hash);

    if (lastSeen && now - lastSeen < this.HASH_COOLDOWN_MS) {
      return true;
    }

    this.recentHashes.set(hash, now);

    // Prune stale hashes older than cooldown
    if (this.recentHashes.size > 200) {
      for (const [key, timestamp] of this.recentHashes.entries()) {
        if (now - timestamp > this.HASH_COOLDOWN_MS) {
          this.recentHashes.delete(key);
        }
      }
    }

    return false;
  }

  private inMemoryLogs: CapturedNotificationLog[] = [];

  getRecentLogs(): CapturedNotificationLog[] {
    return this.inMemoryLogs;
  }

  /**
   * Filter out bank promo, loan offers, OTP/security codes, and non-transaction alerts
   * so only genuine financial mutations enter the ledger.
   */
  classifyNotificationRelevance(rawText: string): { isTransaction: boolean; reason?: string } {
    const text = rawText.trim();
    if (text.length < 6) {
      return { isTransaction: false, reason: 'Teks notifikasi terlalu singkat' };
    }

    const lower = text.toLowerCase();

    const promoOrSecurityBlocklist: RegExp[] = [
      /\bkode\s*otp\b/i,
      /\botp\b/i,
      /\bkode\s+verifikasi\b/i,
      /jangan\s+(?:pernah\s+)?(?:berikan|bagikan|sebarkan)\s+kode/i,
      /\blogin\s+baru\b/i,
      /\bperangkat\s+baru\b/i,
      /\bpromo\b/i,
      /\bdiskon\b/i,
      /\bpotongan\s+harga\b/i,
      /\bpenawaran\b/i,
      /\bdapatkan\b/i,
      /\bajukan\b/i,
      /\bpinjaman\b/i,
      /\bkredit\s+tanpa\s+agunan\b/i,
      /\bkta\b/i,
      /\blimit\s+kredit\b/i,
      /\bnaik(?:kan)?\s+limit\b/i,
      /\bcicilan\b/i,
      /\bvoucher\b/i,
      /\bkupon\b/i,
      /\bundian\b/i,
      /\bhadiah\b/i,
      /\bspesial\s+untuk/i,
      /\bkhusus\s+(?:untuk|hari)\b/i,
      /\bklaim\s+sekarang\b/i,
      /\bdaftar\s+sekarang\b/i,
      /\bbunga\s+ringan\b/i,
      /\bgratis\s+biaya\b/i,
      /\bcashback\s+(?:hingga|sampai|up\s*to)\b/i,
      /\b(?:up\s*to|s\.?d\.?|s\/d|maksimal)\s*(?:rp|idr)/i,
      /\bminimal\s+(?:transaksi|belanja)\b/i,
      /\bnikmati\b/i,
      /\bjangan\s+lewatkan\b/i,
      /\bekstra\s+poin\b/i,
    ];

    if (promoOrSecurityBlocklist.some((re) => re.test(lower))) {
      return {
        isTransaction: false,
        reason: 'Diabaikan: terdeteksi sebagai notifikasi promo, penawaran, atau OTP',
      };
    }

    const hasExplicitCurrencyOrAmount =
      /(?:rp\.?|idr|sebesar)\s*[0-9]/i.test(text) ||
      /\b[0-9]{1,3}(?:\.[0-9]{3})+\b/.test(text);

    if (!hasExplicitCurrencyOrAmount) {
      return {
        isTransaction: false,
        reason: 'Diabaikan: tidak ditemukan nominal transaksi Rp/IDR yang valid',
      };
    }

    const hasPositiveTransactionCue =
      /\b(?:berhasil|sukses|masuk\s+ke|dana\s+masuk|uang\s+masuk|transfer\s+masuk|uang\s+keluar|diterima|terpotong|debit|kredit|pembayaran|qris|bi-?fast|top\s*up|topup|bunga\s+(?:kantong|tabungan|simpanan)|telah\s+ditambahkan|m-transfer|mutasi)\b/i.test(
        lower
      ) || /\b(?:dana|uang|saldo|transfer)\b[^\n]{0,40}\bmasuk\b/i.test(lower);

    if (!hasPositiveTransactionCue) {
      return {
        isTransaction: false,
        reason: 'Diabaikan: tidak ada kata kunci bukti mutasi rekening',
      };
    }

    return { isTransaction: true };
  }

  /**
   * Process raw incoming notification text from any source (Deep link, Webhook, or Simulator)
   */
  async processNotification(
    rawText: string,
    sourceAppOrPackage?: string,
    onAutoCommit?: (result: BankMutationResult) => Promise<void>,
    onSaveLog?: (log: CapturedNotificationLog) => Promise<void>
  ): Promise<{
    success: boolean;
    result?: BankMutationResult;
    log?: CapturedNotificationLog;
    isDuplicate?: boolean;
    ignored?: boolean;
    error?: string;
  }> {
    const text = rawText.trim();
    if (!text) {
      return { success: false, error: 'Empty notification text' };
    }

    // Filter out bank promos, loan offers, OTP codes, and non-transaction alerts
    const relevance = this.classifyNotificationRelevance(text);
    if (!relevance.isTransaction) {
      const ignoredLog: CapturedNotificationLog = {
        id: `notif-ign-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        sourceApp: sourceAppOrPackage || 'Android Notification',
        rawText: text,
        parsedResult: {
          type: 'EXPENSE',
          amount: 0,
          bankName: 'Diabaikan',
          category: 'Promo / Info',
          description: text,
        },
        timestamp: new Date().toISOString(),
        status: 'IGNORED',
      };
      this.inMemoryLogs.unshift(ignoredLog);
      if (onSaveLog) await onSaveLog(ignoredLog);
      return {
        success: false,
        ignored: true,
        error: relevance.reason,
        log: ignoredLog,
      };
    }

    // Check duplicate
    if (this.isDuplicate(text)) {
      const duplicateLog: CapturedNotificationLog = {
        id: `notif-dup-${Date.now()}`,
        sourceApp: sourceAppOrPackage || 'Android Notification',
        rawText: text,
        parsedResult: AIParserService.deterministicBankParse(text, sourceAppOrPackage),
        timestamp: new Date().toISOString(),
        status: 'DUPLICATE',
      };
      this.inMemoryLogs.unshift(duplicateLog);
      if (onSaveLog) await onSaveLog(duplicateLog);
      return { success: false, isDuplicate: true, log: duplicateLog };
    }

    try {
      // 1. Parse mutation
      const parsed = await AIParserService.parseBankMutation(text, sourceAppOrPackage);
      if (!Number.isFinite(parsed.amount) || parsed.amount <= 0) {
        const zeroLog: CapturedNotificationLog = {
          id: `notif-zero-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          sourceApp: sourceAppOrPackage || parsed.bankName || 'Android Notification',
          rawText: text,
          parsedResult: { ...parsed, amount: 0 },
          timestamp: new Date().toISOString(),
          status: 'IGNORED',
        };
        this.inMemoryLogs.unshift(zeroLog);
        if (onSaveLog) await onSaveLog(zeroLog);
        return {
          success: false,
          ignored: true,
          error: 'Nominal transaksi 0 — diabaikan',
          log: zeroLog,
        };
      }

      // 2. Determine source app label
      const matchedApp = MONITORED_BANK_APPS.find(
        (a) =>
          a.id === sourceAppOrPackage ||
          a.packageName === sourceAppOrPackage ||
          (a.packageAliases && sourceAppOrPackage ? a.packageAliases.includes(sourceAppOrPackage) : false) ||
          parsed.bankName.toLowerCase().includes(a.id)
      );
      const sourceApp = matchedApp ? matchedApp.name : sourceAppOrPackage || parsed.bankName;

      // 3. Auto-commit to ledger if callback provided
      if (onAutoCommit) {
        await onAutoCommit(parsed);
      }

      // 4. Create and persist capture log
      const log: CapturedNotificationLog = {
        id: `notif-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        sourceApp,
        rawText: text,
        parsedResult: parsed,
        timestamp: new Date().toISOString(),
        status: 'COMMITTED',
      };
      this.inMemoryLogs.unshift(log);
      if (onSaveLog) await onSaveLog(log);

      // 5. Trigger in-app toast notification
      this.notify({ result: parsed, log });

      return {
        success: true,
        result: parsed,
        log,
      };
    } catch (err: any) {
      console.warn('Failed to process incoming bank notification:', err);
      const failedLog: CapturedNotificationLog = {
        id: `notif-err-${Date.now()}`,
        sourceApp: sourceAppOrPackage || 'Android Notification',
        rawText: text,
        parsedResult: {
          type: 'EXPENSE',
          amount: 0,
          bankName: 'Tidak Diketahui',
          category: 'General',
          description: text,
        },
        timestamp: new Date().toISOString(),
        status: 'FAILED',
      };
      this.inMemoryLogs.unshift(failedLog);
      if (onSaveLog) await onSaveLog(failedLog);
      return { success: false, error: err.message || 'Processing failed', log: failedLog };
    }
  }

  /**
   * Resolve monitored app IDs (e.g. ['bca', 'mandiri']) into Android package names
   * for the on-device NotificationListenerService allowlist.
   */
  resolveMonitoredPackages(monitoredAppIds?: string[]): string[] {
    const selectedIds = Array.isArray(monitoredAppIds)
      ? monitoredAppIds
      : MONITORED_BANK_APPS.map((a) => a.id);

    const packages = new Set<string>();
    for (const app of MONITORED_BANK_APPS) {
      if (!selectedIds.includes(app.id)) continue;
      packages.add(app.packageName);
      if (Array.isArray(app.packageAliases)) {
        for (const alias of app.packageAliases) {
          packages.add(alias);
        }
      }
    }
    return Array.from(packages);
  }

  /**
   * Instructions for 1-click Android native notification auto-sync setup (no third-party app).
   */
  getNativeSyncGuide() {
    return {
      title: 'Auto-Sync Native 1-Klik (Langsung di Perangkat)',
      steps: [
        'Ketuk tombol "Aktifkan Akses Notifikasi" di bawah untuk membuka Pengaturan Android.',
        'Cari "Rupya" pada daftar Akses Notifikasi, lalu aktifkan sakelarnya.',
        'Kembali ke Rupya. Mutasi bank & e-wallet pilihan Anda kini otomatis dicatat 100% di perangkat tanpa aplikasi tambahan.',
      ],
    };
  }

  /**
   * Deep Link Generator (Optional local deep-link automation)
   * Format: omniwealth://notification?token={token}&text={url_encoded_text}&app={app_id}&ts={now}&nonce={random}
   * `ts` + `nonce` enable anti-replay validation on the receiving side.
   */
  getDeepLinkUrl(sampleText = '{notification_text}', appId = '{package_name}', secretToken?: string): string {
    const ts = Date.now().toString();
    const nonce = generateNonce();
    const tokenPart = secretToken ? `token=${encodeURIComponent(secretToken)}&` : '';
    return (
      `omniwealth://notification?${tokenPart}` +
      `text=${encodeURIComponent(sampleText)}&app=${encodeURIComponent(appId)}` +
      `&ts=${ts}&nonce=${nonce}`
    );
  }

  /**
   * Optional local deep-link template info for advanced automation users
   */
  getDeepLinkGuide(secretToken?: string) {
    const tokenParam = secretToken ? `token=${secretToken}&` : '';
    const template = `omniwealth://notification?${tokenParam}text=[notif_text]&app=[package_name]&ts=[time_ms]&nonce=[random]`;
    return {
      title: 'Opsi Lanjutan: Deep Link Lokal Terproteksi Nonce',
      deepLinkTemplate: template,
    };
  }

  /**
   * Validates inbound deep link URLs to prevent unauthorized transaction spoofing / CSRF
   * Anti-replay protection: a fresh unique `nonce` + `ts` timestamp are enforced when provided.
   * Known insecure default tokens are always rejected.
   */
  private readonly DEEPLINK_MAX_AGE_MS = 5 * 60 * 1000; // 5 minutes
  private readonly INSECURE_DEFAULT_TOKENS = ['omni_sec_8f2a99', 'omni_sec_default', ''];
  private seenNonces: Set<string> = new Set();

  validateDeepLink(
    queryParams: Record<string, any> | undefined | null,
    config: AutoSyncNotificationConfig
  ): { isValid: boolean; reason?: string } {
    const rustValidation = callRustJson<{
      isValid: boolean;
      reason?: string;
      acceptedNonce?: string;
    }>('validateDeepLink', {
      token: typeof queryParams?.token === 'string' ? queryParams.token : null,
      text: typeof queryParams?.text === 'string' ? queryParams.text : null,
      tsRaw:
        queryParams?.ts !== undefined && queryParams?.ts !== null
          ? String(queryParams.ts)
          : null,
      nonce: typeof queryParams?.nonce === 'string' ? queryParams.nonce : null,
      config: config ?? {
        enabled: false,
        autoCommit: false,
        monitoredApps: [],
        clipboardDetection: false,
      },
      seenNonces: Array.from(this.seenNonces),
      nowMs: Date.now(),
    });
    if (rustValidation !== undefined) {
      if (rustValidation.isValid && rustValidation.acceptedNonce) {
        this.seenNonces.add(rustValidation.acceptedNonce);
        if (this.seenNonces.size > 500) {
          const first = this.seenNonces.values().next().value;
          if (first) this.seenNonces.delete(first);
        }
      }
      return {
        isValid: rustValidation.isValid,
        ...(rustValidation.reason ? { reason: rustValidation.reason } : {}),
      };
    }

    if (!config || !config.enabled) {
      return { isValid: false, reason: 'Sync notifikasi dinonaktifkan oleh pengguna' };
    }

    if (!config.syncSecretToken || this.INSECURE_DEFAULT_TOKENS.includes(config.syncSecretToken)) {
      return { isValid: false, reason: 'Token sinkronisasi belum diinisialisasi dengan aman. Buka menu Auto-Sync dan buat token baru.' };
    }

    const incomingToken = queryParams?.token as string | undefined;
    if (!incomingToken || incomingToken !== config.syncSecretToken) {
      return { isValid: false, reason: 'Kunci rahasia sinkronisasi (token) tidak cocok atau hilang' };
    }

    const text = queryParams?.text as string | undefined;
    if (!text || typeof text !== 'string' || text.trim().length === 0) {
      return { isValid: false, reason: 'Isi teks notifikasi kosong' };
    }

    // Anti-replay: timestamp window (only enforced if provided)
    const tsRaw = queryParams?.ts;
    if (tsRaw !== undefined && tsRaw !== null) {
      const ts = Number(tsRaw);
      if (!Number.isFinite(ts)) {
        return { isValid: false, reason: 'Parameter waktu (ts) tidak valid' };
      }
      if (Math.abs(Date.now() - ts) > this.DEEPLINK_MAX_AGE_MS) {
        return { isValid: false, reason: 'Deep link sudah kedaluwarsa (lebih dari 5 menit)' };
      }
    }

    // Anti-replay: unique nonce enforcement (only enforced if provided)
    const nonce = queryParams?.nonce as string | undefined;
    if (nonce !== undefined && nonce !== null) {
      if (typeof nonce !== 'string' || nonce.length < 8 || nonce.length > 128) {
        return { isValid: false, reason: 'Parameter nonce tidak valid' };
      }
      if (this.seenNonces.has(nonce)) {
        return { isValid: false, reason: 'Deep link ini sudah pernah diproses (anti-replay)' };
      }
      this.seenNonces.add(nonce);
      // Cap memory usage
      if (this.seenNonces.size > 500) {
        const first = this.seenNonces.values().next().value;
        if (first) this.seenNonces.delete(first);
      }
    }

    return { isValid: true };
  }
}

export const NotificationSyncService = new NotificationSyncServiceImpl();
