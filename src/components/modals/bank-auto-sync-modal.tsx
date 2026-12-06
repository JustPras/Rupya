import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  ScrollView,
  Pressable,
  Switch,
  TextInput,
  Share,
  Platform,
  AppState,
} from 'react-native';
import { Icon } from '../common/icon';
import { GlassCard } from '../common/glass-card';
import { LogoSpinner } from '../common/logo-loader';
import { LiquidSegmentControl } from '../common/liquid-segment-control';
import { useWealth } from '../../store/wealth-context';
import {
  MONITORED_BANK_APPS,
  NOTIFICATION_TEST_PRESETS,
  NotificationSyncService,
} from '../../services/notification-sync-service';
import {
  NativeNotificationListener,
  NativeListenerStatus,
} from '../../services/native-notification-listener';
import { formatCurrency, formatDate } from '../../utils/format';
import { triggerHaptic } from '../../utils/haptics';
import { useTheme, space, radius, font } from '../../theme/tokens';
import { generateSyncToken } from '../../services/storage-service';

type ModalTab = 'STATUS' | 'SETUP' | 'SIMULASI' | 'LOGS';

interface BankAutoSyncModalProps {
  visible: boolean;
  onClose: () => void;
}

export const BankAutoSyncModal: React.FC<BankAutoSyncModalProps> = ({
  visible,
  onClose,
}) => {
  const theme = useTheme();
  const {
    notificationConfig,
    updateNotificationConfig,
    notificationLogs,
    clearNotificationLogs,
    processIncomingNotification,
    currency,
    usdRate,
  } = useWealth();

  const [activeTab, setActiveTab] = useState<ModalTab>('STATUS');
  const [customText, setCustomText] = useState('');
  const [isSimulating, setIsSimulating] = useState(false);
  const [copyFeedback, setCopyFeedback] = useState(false);
  const [showAdvancedDeepLink, setShowAdvancedDeepLink] = useState(false);
  const [nativeStatus, setNativeStatus] = useState<NativeListenerStatus>({
    supported: NativeNotificationListener.isSupported(),
    permissionGranted: false,
    serviceConnected: false,
    syncEnabled: notificationConfig.enabled,
    pendingCount: 0,
    monitoredPackageCount: 0,
  });

  const refreshNativeStatus = useCallback(async () => {
    const status = await NativeNotificationListener.getListenerStatus();
    setNativeStatus(status);
  }, []);

  useEffect(() => {
    if (!visible) return;
    refreshNativeStatus();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        refreshNativeStatus();
      }
    });
    return () => sub.remove();
  }, [visible, refreshNativeStatus, notificationConfig.enabled, notificationConfig.monitoredApps]);

  const nativeGuide = NotificationSyncService.getNativeSyncGuide();
  const deepLinkGuide = NotificationSyncService.getDeepLinkGuide(notificationConfig.syncSecretToken);

  const handleOpenNotificationSettings = async () => {
    triggerHaptic('medium');
    await NativeNotificationListener.openNotificationAccessSettings();
  };

  const handleScanActiveNotifications = async () => {
    if (isSimulating) return;
    triggerHaptic('medium');
    setIsSimulating(true);
    try {
      const items = await NativeNotificationListener.scanActiveNotificationsNow();
      for (const item of items) {
        await processIncomingNotification(item.text, item.packageName);
      }
      await refreshNativeStatus();
      triggerHaptic(items.length > 0 ? 'success' : 'light');
    } finally {
      setIsSimulating(false);
    }
  };

  const handleRegenerateToken = () => {
    triggerHaptic('selection');
    const newToken = generateSyncToken();
    updateNotificationConfig({ syncSecretToken: newToken });
  };

  const handleToggleApp = (appId: string) => {
    triggerHaptic('selection');
    const current = notificationConfig.monitoredApps || [];
    const updated = current.includes(appId)
      ? current.filter((id) => id !== appId)
      : [...current, appId];
    updateNotificationConfig({ monitoredApps: updated });
  };

  const handleCopyDeepLink = async () => {
    triggerHaptic('selection');
    try {
      await Share.share({
        message: deepLinkGuide.deepLinkTemplate,
        title: 'Deep Link Template Rupya',
      });
      setCopyFeedback(true);
      setTimeout(() => setCopyFeedback(false), 2500);
    } catch {
      // Ignored
    }
  };

  const handleRunPreset = async (presetText: string, appId: string) => {
    setIsSimulating(true);
    triggerHaptic('medium');
    try {
      await processIncomingNotification(presetText, appId);
    } finally {
      setIsSimulating(false);
    }
  };

  const handleRunTwoLeggedPair = async () => {
    setIsSimulating(true);
    triggerHaptic('medium');
    try {
      // Leg 1: BCA Outflow
      await processIncomingNotification(
        'Transfer keluar Rp 500.000 ke Bank Jago dari rekening BCA Tahapan',
        'bca'
      );
      await new Promise((resolve) => setTimeout(resolve, 800));
      // Leg 2: Jago Inflow (Complementary Leg)
      await processIncomingNotification(
        'Pemberitahuan: Uang masuk Rp 500.000 via BI-FAST dari BCA ke Kantong Utama Bank Jago',
        'jago'
      );
    } finally {
      setIsSimulating(false);
    }
  };

  const handleRunCustom = async () => {
    if (!customText.trim()) return;
    setIsSimulating(true);
    triggerHaptic('medium');
    try {
      await processIncomingNotification(customText);
      setCustomText('');
    } finally {
      setIsSimulating(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View
        style={[
          styles.overlay,
          { backgroundColor: theme.id === 'dark' ? 'rgba(0, 0, 0, 0.72)' : 'rgba(0, 0, 0, 0.36)' },
        ]}
      >
        <View style={styles.modalContent}>
          <GlassCard level="raised" style={styles.cardContainer} noPadding>
            {/* Header */}
            <View style={[styles.header, { borderBottomColor: theme.hairline }]}>
              <View>
                <View style={styles.liveBadgeRow}>
                  <View
                    style={[
                      styles.liveDot,
                      {
                        backgroundColor: notificationConfig.enabled
                          ? theme.gain
                          : theme.textFaint,
                      },
                    ]}
                  />
                  <Text
                    style={[
                      styles.liveBadgeText,
                      {
                        color: notificationConfig.enabled ? theme.gain : theme.textFaint,
                      },
                    ]}
                  >
                    {notificationConfig.enabled ? 'Auto-Sync Aktif' : 'Auto-Sync Nonaktif'}
                  </Text>
                </View>
                <Text style={[styles.title, { color: theme.text }]}>Auto-Sync Bank & E-Wallet</Text>
              </View>

              <Pressable
                accessibilityLabel="Tutup modal"
                accessibilityRole="button"
                onPress={() => {
                  triggerHaptic('light');
                  onClose();
                }}
                hitSlop={10}
                style={[styles.closeBtn, { backgroundColor: theme.segBg }]}
              >
                <Icon name="X" size={18} color={theme.textMuted} />
              </Pressable>
            </View>

            {/* Apple Segmented Control Tabs */}
            <View style={styles.tabWrapper}>
              <LiquidSegmentControl<ModalTab>
                items={[
                  { key: 'STATUS', label: 'Status' },
                  { key: 'SETUP', label: 'Setup 1-Klik' },
                  { key: 'SIMULASI', label: 'Simulasi' },
                  { key: 'LOGS', label: `Log (${notificationLogs.length})` },
                ]}
                activeKey={activeTab}
                onSelect={setActiveTab}
                height={34}
                fontSize={12}
                compact
              />
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.scrollContent}
              keyboardShouldPersistTaps="handled"
            >
              {/* TAB 1: STATUS & TOGGLES */}
              {activeTab === 'STATUS' && (
                <View style={styles.tabBody}>
                  {/* Native Listener Status Card (Android On-Device) */}
                  <View
                    style={[
                      styles.nativeStatusCard,
                      {
                        backgroundColor:
                          nativeStatus.supported && nativeStatus.permissionGranted
                            ? theme.gainBg
                            : theme.tintSoft,
                        borderColor:
                          nativeStatus.supported && nativeStatus.permissionGranted
                            ? theme.gain
                            : theme.tint,
                      },
                    ]}
                  >
                    <View style={styles.nativeStatusHeader}>
                      <Icon
                        name={
                          nativeStatus.supported && nativeStatus.permissionGranted
                            ? 'ShieldCheck'
                            : 'BellRing'
                        }
                        size={18}
                        color={
                          nativeStatus.supported && nativeStatus.permissionGranted
                            ? theme.gain
                            : theme.tint
                        }
                      />
                      <View style={{ flex: 1 }}>
                        <Text
                          style={[
                            styles.nativeStatusTitle,
                            {
                              color:
                                nativeStatus.supported && nativeStatus.permissionGranted
                                  ? theme.gain
                                  : theme.tint,
                            },
                          ]}
                        >
                          {!nativeStatus.supported
                            ? 'Preview Web / Non-Android'
                            : nativeStatus.permissionGranted
                              ? 'Listener Native Aktif (Tanpa MacroDroid)'
                              : 'Aktifkan Listener Native 1-Klik'}
                        </Text>
                        <Text style={[styles.nativeStatusDesc, { color: theme.textMuted }]}>
                          {!nativeStatus.supported
                            ? 'Di APK Android, Rupya mendengarkan notifikasi bank langsung on-device tanpa aplikasi tambahan. Gunakan tab Simulasi untuk menguji parser di web.'
                            : nativeStatus.permissionGranted && nativeStatus.serviceConnected
                              ? `Akses notifikasi terhubung (${nativeStatus.monitoredPackageCount} paket bank/e-wallet dipantau lokal).`
                              : nativeStatus.permissionGranted
                                ? 'Izin aktif, namun layanan latar belakang sedang tertunda oleh penghemat baterai HP (MIUI/HyperOS). Ketuk pindai di bawah atau matikan pembatasan baterai Rupya.'
                                : 'Cukup 1 ketukan untuk mengizinkan Rupya membaca notifikasi mutasi bank langsung di perangkat — tanpa MacroDroid atau server luar.'}
                        </Text>
                      </View>
                    </View>

                    {nativeStatus.supported && !nativeStatus.permissionGranted && (
                      <Pressable
                        onPress={handleOpenNotificationSettings}
                        style={[styles.nativeSetupInlineBtn, { backgroundColor: theme.tint }]}
                      >
                        <Icon name="Settings" size={14} color={theme.onTint} />
                        <Text style={[styles.nativeSetupInlineBtnText, { color: theme.onTint }]}>
                          Aktifkan Akses Notifikasi Sekarang
                        </Text>
                      </Pressable>
                    )}

                    {nativeStatus.supported && nativeStatus.permissionGranted && (
                      <Pressable
                        onPress={handleScanActiveNotifications}
                        style={[
                          styles.nativeSetupInlineBtn,
                          {
                            backgroundColor: nativeStatus.serviceConnected
                              ? theme.tintSoft
                              : theme.tint,
                          },
                        ]}
                      >
                        <Icon
                          name="RefreshCw"
                          size={14}
                          color={nativeStatus.serviceConnected ? theme.tintText : theme.onTint}
                        />
                        <Text
                          style={[
                            styles.nativeSetupInlineBtnText,
                            {
                              color: nativeStatus.serviceConnected ? theme.tintText : theme.onTint,
                            },
                          ]}
                        >
                          {isSimulating
                            ? 'Memindai Tray Notifikasi...'
                            : 'Pindai Notifikasi Bank Aktif Sekarang'}
                        </Text>
                      </Pressable>
                    )}
                  </View>

                  {/* Master Toggle */}
                  <View
                    style={[
                      styles.settingRow,
                      { backgroundColor: theme.cardElevated, borderColor: theme.hairline },
                    ]}
                  >
                    <View style={styles.settingTextContainer}>
                      <Text style={[styles.settingLabel, { color: theme.text }]}>
                        Aktifkan Auto-Sync Notifikasi
                      </Text>
                      <Text style={[styles.settingDesc, { color: theme.textMuted }]}>
                        Tangkap notifikasi transaksi QRIS, debit, dan transfer masuk di latar belakang.
                      </Text>
                    </View>
                    <Switch
                      value={notificationConfig.enabled}
                      onValueChange={(val) => {
                        triggerHaptic('selection');
                        updateNotificationConfig({ enabled: val });
                      }}
                      trackColor={{ false: theme.segBg, true: theme.tint }}
                      thumbColor={theme.onTint}
                    />
                  </View>

                  {/* Auto-Commit Toggle */}
                  <View
                    style={[
                      styles.settingRow,
                      { backgroundColor: theme.cardElevated, borderColor: theme.hairline },
                    ]}
                  >
                    <View style={styles.settingTextContainer}>
                      <Text style={[styles.settingLabel, { color: theme.text }]}>
                        Auto-Commit Langsung ke Saldo
                      </Text>
                      <Text style={[styles.settingDesc, { color: theme.textMuted }]}>
                        Otomatis memperbarui saldo akun kas & buku besar saat notifikasi masuk.
                      </Text>
                    </View>
                    <Switch
                      value={notificationConfig.autoCommit}
                      onValueChange={(val) => {
                        triggerHaptic('selection');
                        updateNotificationConfig({ autoCommit: val });
                      }}
                      trackColor={{ false: theme.segBg, true: theme.gain }}
                      thumbColor={theme.onTint}
                    />
                  </View>

                  {/* Pilar 2: Anti-Duplikat Transfer Toggle */}
                  <View
                    style={[
                      styles.settingRow,
                      { backgroundColor: theme.cardElevated, borderColor: theme.hairline },
                    ]}
                  >
                    <View style={styles.settingTextContainer}>
                      <View style={styles.settingLabelRow}>
                        <Text style={[styles.settingLabel, { color: theme.text }]}>
                          Anti-Duplikat Transfer
                        </Text>
                        <View
                          style={[
                            styles.pilarBadge,
                            { backgroundColor: theme.tintSoft, borderColor: theme.tint },
                          ]}
                        >
                          <Text style={[styles.pilarBadgeText, { color: theme.tint }]}>
                            Pilar 2
                          </Text>
                        </View>
                      </View>
                      <Text style={[styles.settingDesc, { color: theme.textMuted }]}>
                        Mencocokkan mutasi transfer antar rekening sendiri (BCA, Mandiri, Jago, GoPay, RDN) tanpa menduplikasi uang masuk/keluar.
                      </Text>
                    </View>
                    <Switch
                      value={notificationConfig.internalTransferMatching !== false}
                      onValueChange={(val) => {
                        triggerHaptic('selection');
                        updateNotificationConfig({ internalTransferMatching: val });
                      }}
                      trackColor={{ false: theme.segBg, true: theme.tint }}
                      thumbColor={theme.onTint}
                    />
                  </View>

                  {/* Monitored Apps Grid */}
                  <Text style={[styles.sectionHeader, { color: theme.text }]}>
                    Aplikasi Bank & E-Wallet Dipantau
                  </Text>
                  <Text style={[styles.sectionSubDesc, { color: theme.textMuted }]}>
                    Pilih institusi yang ingin disinkronisasikan otomatis ke Rupya:
                  </Text>

                  <View style={styles.appsGrid}>
                    {MONITORED_BANK_APPS.map((app) => {
                      const isMonitored = (notificationConfig.monitoredApps || []).includes(app.id);
                      return (
                        <Pressable
                          key={app.id}
                          onPress={() => handleToggleApp(app.id)}
                          style={[
                            styles.appChip,
                            {
                              backgroundColor: isMonitored ? theme.tintSoft : theme.cardElevated,
                              borderColor: isMonitored ? theme.tint : theme.hairline,
                            },
                          ]}
                        >
                          <View
                            style={[
                              styles.appChipDot,
                              { backgroundColor: isMonitored ? app.color : theme.textFaint },
                            ]}
                          />
                          <Text
                            style={[
                              styles.appChipText,
                              {
                                color: isMonitored ? theme.tint : theme.textMuted,
                                fontWeight: isMonitored ? '600' : '500',
                              },
                            ]}
                          >
                            {app.name}
                          </Text>
                          {isMonitored && <Icon name="Check" size={12} color={theme.tint} />}
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              )}

              {/* TAB 2: SETUP 1-KLIK NATIVE (ON-DEVICE) */}
              {activeTab === 'SETUP' && (
                <View style={styles.tabBody}>
                  <View
                    style={[
                      styles.infoBanner,
                      { backgroundColor: theme.gainBg, borderColor: theme.gain },
                    ]}
                  >
                    <Icon name="ShieldCheck" size={16} color={theme.gain} />
                    <Text style={[styles.infoBannerText, { color: theme.text }]}>
                      100% on-device via Android NotificationListenerService. Rupya hanya membaca notifikasi dari bank/e-wallet yang Anda centang—tanpa MacroDroid, tanpa root, dan tanpa mengirim teks notifikasi ke server mana pun.
                    </Text>
                  </View>

                  <Text style={[styles.sectionHeader, { color: theme.text }]}>
                    {nativeGuide.title}
                  </Text>

                  <View style={styles.stepsList}>
                    {nativeGuide.steps.map((st, idx) => (
                      <View key={idx} style={styles.stepItem}>
                        <View style={[styles.stepNumBadge, { backgroundColor: theme.tintSoft }]}>
                          <Text style={[styles.stepNumText, { color: theme.tint }]}>{idx + 1}</Text>
                        </View>
                        <Text style={[styles.stepText, { color: theme.text }]}>{st}</Text>
                      </View>
                    ))}
                  </View>

                  <Pressable
                    onPress={
                      nativeStatus.supported
                        ? handleOpenNotificationSettings
                        : () => setActiveTab('SIMULASI')
                    }
                    style={[
                      styles.copyBtn,
                      {
                        backgroundColor:
                          nativeStatus.supported && nativeStatus.permissionGranted
                            ? theme.gain
                            : theme.tint,
                      },
                    ]}
                  >
                    <Icon
                      name={
                        nativeStatus.supported && nativeStatus.permissionGranted
                          ? 'Check'
                          : nativeStatus.supported
                            ? 'BellRing'
                            : 'Play'
                      }
                      size={16}
                      color={theme.onTint}
                    />
                    <Text style={[styles.copyBtnText, { color: theme.onTint }]}>
                      {!nativeStatus.supported
                        ? 'Uji Parser di Tab Simulasi'
                        : nativeStatus.permissionGranted
                          ? '✓ Akses Notifikasi Aktif (Buka Pengaturan)'
                          : 'Buka Pengaturan Akses Notifikasi (1-Klik)'}
                    </Text>
                  </Pressable>

                  {/* Optional Collapsible Advanced Local Deep-Link */}
                  <Pressable
                    onPress={() => {
                      triggerHaptic('selection');
                      setShowAdvancedDeepLink((prev) => !prev);
                    }}
                    style={[
                      styles.advancedToggleBtn,
                      { backgroundColor: theme.cardElevated, borderColor: theme.hairline },
                    ]}
                  >
                    <Text style={[styles.advancedToggleText, { color: theme.textMuted }]}>
                      Opsi Lanjutan: Webhook / Deep Link Lokal
                    </Text>
                    <Icon
                      name={showAdvancedDeepLink ? 'ChevronUp' : 'ChevronDown'}
                      size={16}
                      color={theme.textMuted}
                    />
                  </Pressable>

                  {showAdvancedDeepLink && (
                    <View style={{ gap: space.sm }}>
                      <View
                        style={[
                          styles.securityBox,
                          { backgroundColor: theme.gainBg, borderColor: theme.gain },
                        ]}
                      >
                        <View style={styles.securityHeader}>
                          <Icon name="ShieldCheck" size={16} color={theme.gain} />
                          <Text style={[styles.securityTitle, { color: theme.gain }]}>
                            Kunci Rahasia Deep Link (Anti-Replay):
                          </Text>
                        </View>
                        <View
                          style={[
                            styles.tokenRow,
                            { backgroundColor: theme.card, borderColor: theme.hairline },
                          ]}
                        >
                          <Text style={[styles.tokenText, { color: theme.text }]} numberOfLines={1}>
                            {notificationConfig.syncSecretToken || 'Belum diinisialisasi — tekan Ganti Kunci'}
                          </Text>
                          <Pressable
                            onPress={handleRegenerateToken}
                            style={[styles.regenBtn, { backgroundColor: theme.tintSoft }]}
                          >
                            <Icon name="RefreshCw" size={12} color={theme.tint} />
                            <Text style={[styles.regenBtnText, { color: theme.tint }]}>Ganti Kunci</Text>
                          </Pressable>
                        </View>
                        <Text style={[styles.securityDesc, { color: theme.textMuted }]}>
                          Opsional untuk skrip otomasi eksternal: hanya deep link dengan token rahasia &amp; nonce 5 menit yang diterima.
                        </Text>
                      </View>

                      <View
                        style={[
                          styles.codeBox,
                          { backgroundColor: theme.cardElevated, borderColor: theme.hairline },
                        ]}
                      >
                        <Text style={[styles.codeText, { color: theme.text }]}>
                          {deepLinkGuide.deepLinkTemplate}
                        </Text>
                      </View>

                      <Pressable
                        onPress={handleCopyDeepLink}
                        style={[styles.copyBtn, { backgroundColor: theme.segBg }]}
                      >
                        <Icon name="Share2" size={15} color={theme.text} />
                        <Text style={[styles.copyBtnText, { color: theme.text }]}>
                          {copyFeedback ? '✓ Template Tersalin!' : 'Salin / Bagikan Template Deep Link'}
                        </Text>
                      </Pressable>
                    </View>
                  )}
                </View>
              )}

              {/* TAB 3: UJI SIMULASI */}
              {activeTab === 'SIMULASI' && (
                <View style={styles.tabBody}>
                  {/* Interactive Pilar 2 Test Card */}
                  <View
                    style={[
                      styles.pilar2FeatureCard,
                      { backgroundColor: theme.tintSoft, borderColor: theme.tint },
                    ]}
                  >
                    <View style={styles.pilar2CardHeader}>
                      <View style={[styles.pilar2IconCircle, { backgroundColor: theme.card }]}>
                        <Icon name="Repeat" size={16} color={theme.tint} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.pilar2CardTitle, { color: theme.text }]}>
                          Uji Rekonsiliasi Transfer 2 Arah
                        </Text>
                        <Text style={[styles.pilar2CardDesc, { color: theme.textMuted }]}>
                          Simulasikan debit BCA Rp 500k disusul kredit Jago Rp 500k. Aplikasi akan menyatukannya menjadi 1 transaksi Transfer tanpa double-counting.
                        </Text>
                      </View>
                    </View>

                    <Pressable
                      disabled={isSimulating}
                      onPress={handleRunTwoLeggedPair}
                      style={[
                        styles.pilar2RunBtn,
                        { backgroundColor: theme.tint },
                        isSimulating && styles.disabledButton,
                      ]}
                    >
                      {isSimulating ? (
                        <LogoSpinner color={theme.onTint} size={18} />
                      ) : (
                        <>
                          <Icon name="Play" size={13} color={theme.onTint} />
                          <Text style={[styles.pilar2RunBtnText, { color: theme.onTint }]}>
                            Jalankan Simulasi 2 Arah (BCA ➔ Jago)
                          </Text>
                        </>
                      )}
                    </Pressable>
                  </View>

                  <Text style={[styles.sectionHeader, { color: theme.text }]}>
                    Pilih Preset Transaksi Nyata:
                  </Text>
                  <Text style={[styles.sectionSubDesc, { color: theme.textMuted }]}>
                    Sentuh salah satu preset untuk menguji interseptor mutasi & banner secara langsung:
                  </Text>

                  <View style={styles.presetList}>
                    {NOTIFICATION_TEST_PRESETS.map((p) => (
                      <Pressable
                        key={p.id}
                        disabled={isSimulating}
                        onPress={() => handleRunPreset(p.text, p.appId)}
                        style={[
                          styles.presetCard,
                          { backgroundColor: theme.cardElevated, borderColor: theme.hairline },
                        ]}
                      >
                        <View style={styles.presetCardLeft}>
                          <View style={styles.presetHeaderRow}>
                            <Text style={[styles.presetTitle, { color: theme.text }]}>{p.title}</Text>
                            <View style={[styles.presetBadge, { backgroundColor: theme.segBg }]}>
                              <Text style={[styles.presetBadgeText, { color: theme.textMuted }]}>
                                {p.badge}
                              </Text>
                            </View>
                          </View>
                          <Text style={[styles.presetDesc, { color: theme.textMuted }]} numberOfLines={2}>
                            "{p.text}"
                          </Text>
                        </View>
                        <Icon name="Play" size={14} color={theme.tint} />
                      </Pressable>
                    ))}
                  </View>

                  {/* Custom Test */}
                  <Text style={[styles.sectionHeader, { color: theme.text }]}>
                    Ketik atau Tempel Notifikasi Sendiri:
                  </Text>
                  <TextInput
                    style={[
                      styles.customInput,
                      {
                        backgroundColor: theme.cardElevated,
                        borderColor: theme.hairline,
                        color: theme.text,
                      },
                    ]}
                    placeholder="Contoh: Transaksi QRIS Rp 25.000 di Janji Jiwa berhasil..."
                    placeholderTextColor={theme.textFaint}
                    value={customText}
                    onChangeText={setCustomText}
                    multiline
                    numberOfLines={3}
                  />

                  <Pressable
                    disabled={isSimulating || !customText.trim()}
                    onPress={handleRunCustom}
                    style={[
                      styles.runCustomBtn,
                      { backgroundColor: theme.tint },
                      (!customText.trim() || isSimulating) && styles.disabledBtn,
                    ]}
                  >
                    {isSimulating ? (
                      <LogoSpinner size={18} color={theme.onTint} />
                    ) : (
                      <>
                        <Icon name="Send" size={14} color={theme.onTint} />
                        <Text style={[styles.runCustomBtnText, { color: theme.onTint }]}>
                          Uji Notifikasi Kustom
                        </Text>
                      </>
                    )}
                  </Pressable>
                </View>
              )}

              {/* TAB 4: RIWAYAT LOG */}
              {activeTab === 'LOGS' && (
                <View style={styles.tabBody}>
                  <View style={styles.logsHeader}>
                    <Text style={[styles.sectionHeader, { color: theme.text }]}>
                      Riwayat Tangkapan ({notificationLogs.length})
                    </Text>
                    {notificationLogs.length > 0 && (
                      <Pressable onPress={clearNotificationLogs} hitSlop={8}>
                        <Text style={[styles.clearLogsText, { color: theme.loss }]}>Hapus Semua</Text>
                      </Pressable>
                    )}
                  </View>

                  {notificationLogs.length === 0 ? (
                    <View style={styles.emptyLogsBox}>
                      <Icon name="Bell" size={28} color={theme.textFaint} />
                      <Text style={[styles.emptyLogsTitle, { color: theme.textMuted }]}>
                        Belum Ada Notifikasi Ditangkap
                      </Text>
                      <Text style={[styles.emptyLogsDesc, { color: theme.textFaint }]}>
                        Notifikasi yang ditangkap dari m-Banking atau simulasi akan tercatat otomatis di sini.
                      </Text>
                    </View>
                  ) : (
                    <View style={styles.logsList}>
                      {notificationLogs.map((log) => {
                        const isIgnored = log.status === 'IGNORED';
                        const isIncome = log.parsedResult.type === 'INCOME';
                        return (
                          <View
                            key={log.id}
                            style={[
                              styles.logCard,
                              { backgroundColor: theme.cardElevated, borderColor: theme.hairline },
                            ]}
                          >
                            <View style={styles.logTopRow}>
                              <View
                                style={[
                                  styles.logAppBadge,
                                  { backgroundColor: isIgnored ? theme.segBg : theme.tintSoft },
                                ]}
                              >
                                <Text
                                  style={[
                                    styles.logAppText,
                                    { color: isIgnored ? theme.textMuted : theme.tint },
                                  ]}
                                >
                                  {log.sourceApp}
                                </Text>
                              </View>
                              <Text style={[styles.logTime, { color: theme.textFaint }]}>
                                {formatDate(log.timestamp)}
                              </Text>
                            </View>

                            <View style={styles.logDetailRow}>
                              <Text style={[styles.logDesc, { color: theme.text }]} numberOfLines={1}>
                                {isIgnored
                                  ? 'Diabaikan (Promo / Info / OTP)'
                                  : log.parsedResult.merchantOrSender || log.parsedResult.category}
                              </Text>
                              <Text
                                style={[
                                  styles.logAmount,
                                  {
                                    color: isIgnored
                                      ? theme.textMuted
                                      : isIncome
                                        ? theme.gain
                                        : theme.loss,
                                  },
                                ]}
                              >
                                {isIgnored
                                  ? '—'
                                  : `${isIncome ? '+' : '-'}${formatCurrency(log.parsedResult.amount, currency, usdRate)}`}
                              </Text>
                            </View>

                            <Text style={[styles.logRawText, { color: theme.textMuted }]} numberOfLines={2}>
                              "{log.rawText}"
                            </Text>
                          </View>
                        );
                      })}
                    </View>
                  )}
                </View>
              )}
            </ScrollView>
          </GlassCard>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  modalContent: {
    maxHeight: '92%',
    width: '100%',
    maxWidth: 540,
    alignSelf: 'center',
    paddingHorizontal: Platform.OS === 'web' ? space.md : 0,
    paddingBottom: Platform.OS === 'web' ? space.lg : 0,
  },
  cardContainer: {
    padding: space.lg,
    paddingBottom: space.xl,
    borderBottomLeftRadius: Platform.OS === 'web' ? radius.xl : 0,
    borderBottomRightRadius: Platform.OS === 'web' ? radius.xl : 0,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingBottom: space.sm,
    marginBottom: space.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  liveBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  liveBadgeText: {
    fontSize: 12,
    fontFamily: font.uiSemi,
    fontWeight: '600',
  },
  title: {
    fontSize: 17,
    fontFamily: font.uiBold,
    fontWeight: '700',
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabWrapper: {
    marginTop: space.xs,
    marginBottom: space.md,
  },
  scrollContent: {
    paddingBottom: space.xl,
  },
  tabBody: {
    gap: space.md,
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: space.md,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  settingTextContainer: {
    flex: 1,
    paddingRight: space.sm,
  },
  settingLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  settingLabel: {
    fontSize: 14,
    fontFamily: font.uiSemi,
    fontWeight: '600',
    marginBottom: 2,
  },
  settingDesc: {
    fontSize: 12,
    fontFamily: font.ui,
    lineHeight: 17,
  },
  sectionHeader: {
    fontSize: 14,
    fontFamily: font.uiSemi,
    fontWeight: '600',
    marginTop: space.xs,
  },
  sectionSubDesc: {
    fontSize: 12,
    fontFamily: font.ui,
    marginTop: -6,
  },
  appsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  appChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  appChipDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  appChipText: {
    fontSize: 12,
    fontFamily: font.ui,
  },
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.md,
    padding: space.sm,
  },
  infoBannerText: {
    fontSize: 12,
    fontFamily: font.ui,
    flex: 1,
    lineHeight: 18,
  },
  stepsList: {
    gap: 10,
  },
  stepItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.sm,
  },
  stepNumBadge: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  stepNumText: {
    fontSize: 11,
    fontFamily: font.uiBold,
    fontWeight: '700',
  },
  stepText: {
    fontSize: 13,
    fontFamily: font.ui,
    flex: 1,
    lineHeight: 19,
  },
  codeBox: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.md,
    padding: space.sm,
  },
  securityBox: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.md,
    padding: space.sm,
    marginBottom: space.xs,
  },
  securityHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  },
  securityTitle: {
    fontSize: 13,
    fontFamily: font.uiSemi,
    fontWeight: '600',
  },
  tokenRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.sm,
    paddingHorizontal: space.sm,
    paddingVertical: 8,
    marginBottom: 6,
  },
  tokenText: {
    fontFamily: font.mono,
    fontSize: 13,
    fontWeight: '600',
    flex: 1,
  },
  regenBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.pill,
  },
  regenBtnText: {
    fontSize: 11,
    fontFamily: font.uiSemi,
    fontWeight: '600',
  },
  securityDesc: {
    fontSize: 12,
    fontFamily: font.ui,
    lineHeight: 17,
  },
  codeText: {
    fontFamily: font.mono,
    fontSize: 12,
    lineHeight: 18,
  },
  copyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 46,
    borderRadius: radius.pill,
    marginTop: space.xs,
  },
  copyBtnText: {
    fontSize: 14,
    fontFamily: font.uiBold,
    fontWeight: '600',
  },
  presetList: {
    gap: 8,
  },
  presetCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.md,
    padding: space.sm,
  },
  presetCardLeft: {
    flex: 1,
    paddingRight: space.sm,
  },
  presetHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 3,
  },
  presetTitle: {
    fontSize: 13,
    fontFamily: font.uiSemi,
    fontWeight: '600',
  },
  presetBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: radius.pill,
  },
  presetBadgeText: {
    fontSize: 11,
    fontFamily: font.uiSemi,
  },
  presetDesc: {
    fontSize: 12,
    fontFamily: font.ui,
    lineHeight: 16,
  },
  customInput: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.md,
    padding: space.md,
    fontSize: 13,
    fontFamily: font.ui,
    minHeight: 76,
    textAlignVertical: 'top',
  },
  runCustomBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 46,
    borderRadius: radius.pill,
  },
  runCustomBtnText: {
    fontSize: 14,
    fontFamily: font.uiBold,
    fontWeight: '600',
  },
  disabledBtn: {
    opacity: 0.45,
  },
  logsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  clearLogsText: {
    fontSize: 13,
    fontFamily: font.uiSemi,
    fontWeight: '600',
  },
  emptyLogsBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: space.xl,
    gap: 6,
  },
  emptyLogsTitle: {
    fontSize: 14,
    fontFamily: font.uiSemi,
    fontWeight: '600',
  },
  emptyLogsDesc: {
    fontSize: 12,
    fontFamily: font.ui,
    textAlign: 'center',
    paddingHorizontal: space.lg,
  },
  logsList: {
    gap: 8,
  },
  logCard: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.md,
    padding: space.sm,
  },
  logTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  logAppBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.pill,
  },
  logAppText: {
    fontSize: 11,
    fontFamily: font.uiSemi,
    fontWeight: '600',
  },
  logTime: {
    fontSize: 11,
    fontFamily: font.ui,
  },
  logDetailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 2,
  },
  logDesc: {
    fontSize: 13,
    fontFamily: font.uiSemi,
    fontWeight: '600',
    flex: 1,
    paddingRight: 8,
  },
  logAmount: {
    fontSize: 13,
    fontFamily: font.num,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  pilarBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  pilarBadgeText: {
    fontSize: 11,
    fontFamily: font.uiSemi,
    fontWeight: '600',
  },
  pilar2FeatureCard: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.lg,
    padding: space.md,
    marginBottom: space.xs,
  },
  pilar2CardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginBottom: space.sm,
  },
  pilar2IconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pilar2CardTitle: {
    fontSize: 14,
    fontFamily: font.uiSemi,
    fontWeight: '600',
    marginBottom: 2,
  },
  pilar2CardDesc: {
    fontSize: 12,
    fontFamily: font.ui,
    lineHeight: 17,
  },
  pilar2RunBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 42,
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
  },
  pilar2RunBtnText: {
    fontSize: 13,
    fontFamily: font.uiSemi,
    fontWeight: '600',
  },
  disabledButton: {
    opacity: 0.45,
  },
  logRawText: {
    fontSize: 11,
    fontFamily: font.ui,
  },
  nativeStatusCard: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.md,
    padding: space.md,
    gap: space.sm,
  },
  nativeStatusHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.sm,
  },
  nativeStatusTitle: {
    fontSize: 13,
    fontFamily: font.uiSemi,
    fontWeight: '600',
    marginBottom: 2,
  },
  nativeStatusDesc: {
    fontSize: 12,
    fontFamily: font.ui,
    lineHeight: 17,
  },
  nativeSetupInlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 40,
    borderRadius: radius.pill,
  },
  nativeSetupInlineBtnText: {
    fontSize: 13,
    fontFamily: font.uiSemi,
    fontWeight: '600',
  },
  advancedToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    paddingVertical: 12,
    marginTop: space.xs,
  },
  advancedToggleText: {
    fontSize: 12,
    fontFamily: font.uiSemi,
    fontWeight: '600',
  },
});
