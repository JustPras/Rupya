import test from 'node:test';
import assert from 'node:assert';
import { AIParserService } from '../../src/services/ai-parser';
import { NotificationSyncService } from '../../src/services/notification-sync-service';
import { NativeNotificationListener } from '../../src/services/native-notification-listener';

test('1. Ekstraksi Notifikasi Transaksi QRIS BCA Tahapan', () => {
  const text = 'Transaksi QRIS Rp 48.500 di Kopi Kenangan Senopati berhasil dari rekening BCA Tahapan';
  const result = AIParserService.deterministicBankParse(text);

  assert.strictEqual(result.type, 'EXPENSE', 'Tipe harus EXPENSE');
  assert.strictEqual(result.amount, 48500, 'Nominal harus Rp 48.500');
  assert.strictEqual(result.bankName, 'BCA Tahapan', 'Bank harus BCA Tahapan');
  assert.strictEqual(result.category, 'Food & Beverage', 'Kategori harus Food & Beverage');
  assert.strictEqual(result.merchantOrSender, 'Kopi Kenangan Senopati', 'Merchant harus Kopi Kenangan Senopati');
});

test('2. Ekstraksi Notifikasi Transfer Masuk BI-FAST Mandiri Livin (Gaji)', () => {
  const text = 'Transfer masuk BI-FAST Rp 2.500.000 dari PT Karya Digital ke Mandiri Livin';
  const result = AIParserService.deterministicBankParse(text);

  assert.strictEqual(result.type, 'INCOME', 'Tipe harus INCOME');
  assert.strictEqual(result.amount, 2500000, 'Nominal harus Rp 2.500.000');
  assert.strictEqual(result.bankName, "Mandiri Livin'", "Bank harus Mandiri Livin'");
  assert.strictEqual(result.category, 'Salary & Freelance', 'Kategori harus Salary & Freelance');
  assert.strictEqual(result.merchantOrSender, 'PT Karya Digital', 'Pengirim harus PT Karya Digital');
});

test('3. Ekstraksi Notifikasi QRIS BRImo (Groceries Alfamart)', () => {
  const text = 'Transaksi QRIS Rp 35.000 di Alfamart berhasil dari rekening BRImo';
  const result = AIParserService.deterministicBankParse(text);

  assert.strictEqual(result.type, 'EXPENSE', 'Tipe harus EXPENSE');
  assert.strictEqual(result.amount, 35000, 'Nominal harus Rp 35.000');
  assert.strictEqual(result.bankName, 'BRImo', 'Bank harus BRImo');
  assert.strictEqual(result.category, 'Groceries', 'Kategori harus Groceries');
  assert.strictEqual(result.merchantOrSender, 'Alfamart', 'Merchant harus Alfamart');
});

test('4. Ekstraksi Notifikasi E-Wallet GoPay Food & OVO', () => {
  const gopayText = 'Pembayaran GoFood Rp 54.000 dengan GoPay berhasil di Mie Gacoan';
  const gopayRes = AIParserService.deterministicBankParse(gopayText);

  assert.strictEqual(gopayRes.type, 'EXPENSE');
  assert.strictEqual(gopayRes.amount, 54000);
  assert.strictEqual(gopayRes.bankName, 'GoPay Utama');
  assert.strictEqual(gopayRes.category, 'Food & Beverage');

  const ovoText = 'Transaksi OVO Cash Rp 32.000 di Fore Coffee berhasil';
  const ovoRes = AIParserService.deterministicBankParse(ovoText);

  assert.strictEqual(ovoRes.type, 'EXPENSE');
  assert.strictEqual(ovoRes.amount, 32000);
  assert.strictEqual(ovoRes.bankName, 'OVO');
  assert.strictEqual(ovoRes.category, 'Food & Beverage');
});

test('5. Ekstraksi Notifikasi Top Up RDN Saham (Transfer Internal)', () => {
  const text = 'Top up RDN Stockbit BCA sebesar Rp 1.000.000 dari BCA Tahapan berhasil';
  const result = AIParserService.deterministicBankParse(text);

  assert.strictEqual(result.type, 'TRANSFER', 'Harus terdeteksi sebagai TRANSFER');
  assert.strictEqual(result.amount, 1000000, 'Nominal harus 1.000.000');
  assert.strictEqual(result.category, 'Investment Top-Up', 'Kategori harus Investment Top-Up');
});

test('6. Konfigurasi Auto-Sync Native 1-Klik & Paket Bank Indonesia', () => {
  const nativeGuide = NotificationSyncService.getNativeSyncGuide();
  assert.ok(nativeGuide.steps.length >= 3, 'Panduan native 1-klik harus ringkas dan lengkap');
  assert.ok(
    !JSON.stringify(nativeGuide).toLowerCase().includes('macrodroid'),
    'Panduan utama tidak boleh lagi bergantung pada MacroDroid'
  );

  const packages = NotificationSyncService.resolveMonitoredPackages(['bca', 'mandiri', 'gopay']);
  assert.ok(packages.includes('com.bca'), 'Harus menyertakan package BCA Mobile');
  assert.ok(packages.includes('com.bca.mybca.omni.android'), 'Harus menyertakan package myBCA');
  assert.ok(packages.includes('id.co.mandiri.livin'), 'Harus menyertakan package Mandiri Livin');
  assert.ok(packages.includes('com.gojek.app'), 'Harus menyertakan package Gojek/GoPay');

  const deepLink = NotificationSyncService.getDeepLinkUrl(
    'Transaksi QRIS Rp 48.500 di Kopi Kenangan',
    'com.bca'
  );
  assert.ok(deepLink.startsWith('omniwealth://notification?'), 'URL harus menggunakan scheme omniwealth://notification');
  assert.ok(deepLink.includes('text='), 'Harus mengandung parameter text');
  assert.ok(deepLink.includes('app='), 'Harus mengandung parameter app');

  const dlGuide = NotificationSyncService.getDeepLinkGuide('omni_sec_test123');
  assert.ok(dlGuide.deepLinkTemplate.includes('omniwealth://notification'), 'Template deep link opsional harus valid');
});

test('7. Ekstraksi Notifikasi Bank Jago (Uang Keluar Kantong Utama & F&B)', () => {
  const text = 'Pemberitahuan: Uang keluar Rp 62.000 untuk F&B via Kantong Utama';
  const result = AIParserService.deterministicBankParse(text, 'com.jago.digitalbanking');

  assert.strictEqual(result.type, 'EXPENSE', 'Tipe harus EXPENSE');
  assert.strictEqual(result.amount, 62000, 'Nominal harus Rp 62.000');
  assert.strictEqual(result.bankName, 'Bank Jago (Kantong Utama)', 'Bank harus Bank Jago (Kantong Utama)');
  assert.strictEqual(result.category, 'Food & Beverage', 'Kategori harus Food & Beverage');
  assert.strictEqual(result.merchantOrSender, 'F&B', 'Merchant/Tujuan harus F&B');
});

test('8. Ekstraksi Notifikasi Bunga Kantong Nabung Bank Jago', () => {
  const text = 'Pemberitahuan: Bunga kantong Rp 15.200 telah ditambahkan ke Kantong Nabung Bank Jago';
  const result = AIParserService.deterministicBankParse(text);

  assert.strictEqual(result.type, 'INCOME', 'Bunga kantong harus INCOME');
  assert.strictEqual(result.amount, 15200, 'Nominal bunga harus Rp 15.200');
  assert.strictEqual(result.bankName, 'Bank Jago (Kantong Nabung)', 'Harus mendeteksi Kantong Nabung Jago');
  assert.strictEqual(result.category, 'Interest & Dividends', 'Kategori harus Interest & Dividends');
});

test('9. Ekstraksi Notifikasi Top Up RDN Stockbit Jago (Transfer)', () => {
  const text = 'Top up saldo RDN Rp 1.000.000 dari Kantong Utama ke RDN Stockbit Jago berhasil';
  const result = AIParserService.deterministicBankParse(text);

  assert.strictEqual(result.type, 'TRANSFER', 'Top up RDN harus TRANSFER');
  assert.strictEqual(result.amount, 1000000, 'Nominal harus Rp 1.000.000');
  assert.strictEqual(result.bankName, 'RDN Stockbit Jago', 'Bank harus RDN Stockbit Jago');
  assert.strictEqual(result.category, 'Investment Top-Up', 'Kategori harus Investment Top-Up');
});

test('10. Validasi Keamanan Deep Link Secret Token & Proteksi Unauthorized Injection', () => {
  const config = {
    enabled: true,
    autoCommit: true,
    monitoredApps: ['bca'],
    clipboardDetection: false,
    syncSecretToken: 'omni_sec_test123',
  };

  // Skenario A: Valid Handshake Token
  const validUrl = { token: 'omni_sec_test123', text: 'M-Transfer BERHASIL Rp 50.000', app: 'bca' };
  const resValid = NotificationSyncService.validateDeepLink(validUrl, config);
  assert.strictEqual(resValid.isValid, true, 'Valid token harus diterima');

  // Skenario B: Token Salah (Attacker / Rogue App)
  const invalidUrl = { token: 'fake_token', text: 'M-Transfer BERHASIL Rp 100.000.000', app: 'bca' };
  const resInvalid = NotificationSyncService.validateDeepLink(invalidUrl, config);
  assert.strictEqual(resInvalid.isValid, false, 'Invalid token harus ditolak');
  assert.ok(resInvalid.reason?.includes('Kunci rahasia'), 'Alasan penolakan harus jelas');

  // Skenario C: Token Tidak Disertakan (Unauthenticated Caller)
  const missingTokenUrl = { text: 'M-Transfer BERHASIL Rp 100.000.000', app: 'bca' };
  const resMissing = NotificationSyncService.validateDeepLink(missingTokenUrl, config);
  assert.strictEqual(resMissing.isValid, false, 'Missing token harus ditolak');

  // Skenario D: Fitur Dinonaktifkan oleh Pengguna
  const disabledConfig = { ...config, enabled: false };
  const resDisabled = NotificationSyncService.validateDeepLink(validUrl, disabledConfig);
  assert.strictEqual(resDisabled.isValid, false, 'Ketika fitur dimatikan, semua deep link harus ditolak');

  // Skenario E: Token Default Hardcoded Lama Selalu Ditolak
  const legacyConfig = { ...config, syncSecretToken: 'omni_sec_8f2a99' };
  const legacyUrl = { token: 'omni_sec_8f2a99', text: 'M-Transfer BERHASIL Rp 500.000', app: 'bca' };
  const resLegacy = NotificationSyncService.validateDeepLink(legacyUrl, legacyConfig);
  assert.strictEqual(resLegacy.isValid, false, 'Token default lama harus ditolak');

  // Skenario F: Deep Link Kedaluwarsa (ts terlalu lama) Ditolak
  const staleUrl = {
    token: 'omni_sec_test123',
    text: 'M-Transfer BERHASIL Rp 75.000',
    app: 'bca',
    ts: Date.now() - 10 * 60 * 1000, // 10 menit lalu
  };
  const resStale = NotificationSyncService.validateDeepLink(staleUrl, config);
  assert.strictEqual(resStale.isValid, false, 'Deep link kedaluwarsa (>5 menit) harus ditolak');

  // Skenario G: Replay Attack Nonce Duplikat Ditolak
  const freshTs = Date.now().toString();
  const nonceUrl1 = { token: 'omni_sec_test123', text: 'M-Transfer BERHASIL Rp 90.000', app: 'bca', ts: freshTs, nonce: 'n_abc123456789' };
  const nonceUrl2 = { ...nonceUrl1 }; // replay persis
  const resNonce1 = NotificationSyncService.validateDeepLink(nonceUrl1, config);
  const resNonce2 = NotificationSyncService.validateDeepLink(nonceUrl2, config);
  assert.strictEqual(resNonce1.isValid, true, 'Nonce pertama harus diterima');
  assert.strictEqual(resNonce2.isValid, false, 'Replay nonce yang sama harus ditolak');
});

test('11. Generator Nonce Menghasilkan Nilai Unik & URL-Safe', () => {
  const a = NotificationSyncService.getDeepLinkUrl('Teks', 'com.bca', 'omni_sec_test123');
  const b = NotificationSyncService.getDeepLinkUrl('Teks', 'com.bca', 'omni_sec_test123');

  assert.ok(a.startsWith('omniwealth://notification?'), 'Harus scheme omniwealth://notification');
  assert.ok(a.includes('ts='), 'Harus mengandung ts (timestamp)');
  assert.ok(a.includes('nonce='), 'Harus mengandung nonce (anti-replay)');
  assert.notStrictEqual(a, b, 'Dua deep link yang digenerate berturut-turut harus berbeda karena nonce unik');
});

test('12. Expo Config Plugin Native Notification Listener & Bridge Safe Fallback', async () => {
  // Non-Android / Node runtime bridge fallback must never crash
  assert.strictEqual(NativeNotificationListener.isSupported(), false);
  const status = await NativeNotificationListener.getListenerStatus();
  assert.strictEqual(status.supported, false);
  assert.strictEqual(status.permissionGranted, false);
  const drained = await NativeNotificationListener.consumePendingNotifications();
  assert.deepStrictEqual(drained, []);

  // Verify config plugin injects package & NotificationListenerService idempotently
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const plugin = require('../../../plugins/withNativeNotificationSync.js');
  const sampleMainApp = `package com.rupya.nativeapp

class MainApplication {
  override fun getPackages(): List<ReactPackage> {
    val packages = PackageList(this).packages
    return packages
  }
}`;
  const onceApp = plugin.applyNotificationSyncPackage(sampleMainApp);
  const twiceApp = plugin.applyNotificationSyncPackage(onceApp);
  assert.ok(onceApp.includes('OmniNotificationSyncPackage()'), 'MainApplication harus mendaftarkan OmniNotificationSyncPackage');
  assert.strictEqual(onceApp, twiceApp, 'Plugin registrasi MainApplication harus idempoten');

  const manifestObj = { manifest: { application: [{ $: {} }] } };
  plugin.applyNotificationServiceToManifest(manifestObj);
  plugin.applyNotificationServiceToManifest(manifestObj);
  const services = (manifestObj.manifest.application[0] as any).service;
  assert.strictEqual(services.length, 1, 'Service NotificationListenerService hanya boleh didaftarkan 1 kali');
  assert.strictEqual(services[0].$['android:name'], '.notification.OmniNotificationListenerService');
  assert.strictEqual(services[0].$['android:permission'], 'android.permission.BIND_NOTIFICATION_LISTENER_SERVICE');
});

test('13. Ekstraksi Notifikasi Transfer Masuk BRImo Nyata (Dana Rp... Masuk + Pengirim KET)', () => {
  const text =
    'Sobat BRI! Dana Rp25.000 masuk ke rekening 800901001518509 pada 05/12/2026 15:16:21 KET:NBMB MEIRINA SUSANT TO ANDRIAN EKA PRASE';
  const result = AIParserService.deterministicBankParse(text, 'id.co.bri.brimo');

  assert.strictEqual(result.type, 'INCOME', 'Dana masuk BRImo harus INCOME, bukan EXPENSE');
  assert.strictEqual(result.amount, 25000, 'Nominal harus Rp 25.000');
  assert.strictEqual(result.bankName, 'BRImo', 'Bank harus BRImo');
  assert.strictEqual(result.merchantOrSender, 'NBMB MEIRINA SUSANT', 'Pengirim dari KET harus terbaca');

  const pkgs = NotificationSyncService.resolveMonitoredPackages(['bri', 'seabank']);
  assert.ok(pkgs.includes('id.co.bri.brimo'), 'Harus memantau package BRImo');
  assert.ok(pkgs.includes('com.seabank.id'), 'Harus memantau package SeaBank');
});

test('14. Filter Anti-Promo & OTP Menolak Penawaran Bank Tanpa Memengaruhi Mutasi Nyata', async () => {
  let committedCount = 0;
  const onCommit = async () => {
    committedCount++;
  };

  const noisyNotifs = [
    'Promo spesial BCA! Dapatkan cashback hingga Rp 50.000 dengan cicilan 0% di merchant pilihan.',
    'BRImo: Penawaran KTA bunga ringan, ajukan pinjaman hingga Rp 50.000.000 sekarang!',
    'Kode OTP Anda 482910. Jangan berikan kode ini kepada siapapun termasuk pihak bank.',
    'Nikmati gratis biaya admin BI-FAST untuk transaksi spesial untukmu hari ini.',
  ];

  for (const noisy of noisyNotifs) {
    const res = await NotificationSyncService.processNotification(noisy, 'id.co.bri.brimo', onCommit);
    assert.strictEqual(res.success, false, `Notif non-transaksi harus ditolak: ${noisy}`);
    assert.strictEqual(res.ignored, true, 'Status harus ignored');
    assert.strictEqual(res.log?.status, 'IGNORED');
  }
  assert.strictEqual(committedCount, 0, 'Notif promo/OTP tidak boleh pernah masuk ledger saldo');

  // Cashback nyata yang masuk saldo & BRImo transfer nyata tetap diproses
  const realCashback = await NotificationSyncService.processNotification(
    'Cashback Rp 15.000 telah masuk ke Saldo GoPay berhasil',
    'com.gopay.app',
    onCommit
  );
  assert.strictEqual(realCashback.success, true);
  assert.strictEqual(realCashback.result?.type, 'INCOME');
  assert.strictEqual(realCashback.result?.amount, 15000);
  assert.strictEqual(committedCount, 1);
});
