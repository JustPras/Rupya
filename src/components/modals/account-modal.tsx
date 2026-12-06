import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TextInput,
  Pressable,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '../common/icon';
import { InstitutionLogo } from '../common/institution-logo';
import { INSTITUTION_CATALOG, InstitutionSpec } from '../../constants/institutions';
import { AccountType } from '../../types';
import { useWealth } from '../../store/wealth-context';
import { triggerHaptic } from '../../utils/haptics';
import {
  useTheme,
  isDarkTheme,
  space,
  radius,
  shadow,
  font,
  fontSansSemiBold,
  fontSansExtraBold,
} from '../../theme/tokens';

interface AccountModalProps {
  visible: boolean;
  onClose: () => void;
}

const CUSTOM_OPTION_ID = '__custom__';

export const AccountModal: React.FC<AccountModalProps> = ({ visible, onClose }) => {
  const theme = useTheme();
  const isDark = isDarkTheme(theme);
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const { addAccount } = useWealth();

  const [type, setType] = useState<AccountType>('BANK');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [customName, setCustomName] = useState('');
  const [showCustomRename, setShowCustomRename] = useState(false);
  const [accountNumber, setAccountNumber] = useState('');
  const [balance, setBalance] = useState('');

  const filteredInstitutions = useMemo(
    () => INSTITUTION_CATALOG.filter((item) => item.type === type),
    [type]
  );

  const selectedInstitution: InstitutionSpec | undefined = useMemo(
    () => filteredInstitutions.find((item) => item.id === selectedId),
    [filteredInstitutions, selectedId]
  );

  const isCustomMode = selectedId === CUSTOM_OPTION_ID;
  const resolvedAccountName = isCustomMode
    ? customName.trim()
    : showCustomRename && customName.trim()
      ? customName.trim()
      : selectedInstitution?.defaultAccountName || '';

  const canSubmit = Boolean(resolvedAccountName);

  const resetForm = () => {
    setType('BANK');
    setSelectedId(null);
    setCustomName('');
    setShowCustomRename(false);
    setAccountNumber('');
    setBalance('');
  };

  const handleClose = () => {
    triggerHaptic('light');
    onClose();
  };

  const handleSelectType = (nextType: AccountType) => {
    triggerHaptic('selection');
    setType(nextType);
    setSelectedId(null);
    setCustomName('');
    setShowCustomRename(false);
  };

  const handleSelectInstitution = (item: InstitutionSpec) => {
    triggerHaptic('selection');
    setSelectedId(item.id);
    if (!showCustomRename) {
      setCustomName(item.defaultAccountName);
    }
  };

  const handleSelectCustom = () => {
    triggerHaptic('selection');
    setSelectedId(CUSTOM_OPTION_ID);
    setCustomName('');
    setShowCustomRename(false);
  };

  const handleSubmit = async () => {
    if (!canSubmit) return;
    const numBalance = parseFloat(balance.replace(/\D/g, '')) || 0;

    await addAccount({
      name: resolvedAccountName,
      type,
      accountNumber: accountNumber.trim() || undefined,
      balance: numBalance,
      color:
        selectedInstitution?.bgColor ||
        (type === 'BANK' ? theme.asset.stock : type === 'RDN' ? theme.gain : theme.asset.crypto),
      icon: type === 'BANK' ? 'landmark' : type === 'RDN' ? 'trending-up' : 'smartphone',
    });

    triggerHaptic('success');
    resetForm();
    onClose();
  };

  // Explicit bounded sheet + scroll ratios so header & sticky CTA never clip off-screen
  const maxSheetHeight = Math.max(420, Math.round(windowHeight * 0.88) - insets.top);
  const footerBottomPad = Platform.OS === 'web' ? space.lg : Math.max(insets.bottom, 16) + 6;
  const maxScrollHeight = Math.max(220, maxSheetHeight - 140 - footerBottomPad);
  const sheetBg = Platform.OS === 'android' ? (isDark ? '#1C1C1E' : '#FFFFFF') : theme.card;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={handleClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={[
          styles.overlay,
          { backgroundColor: isDark ? 'rgba(0, 0, 0, 0.76)' : 'rgba(0, 0, 0, 0.42)' },
        ]}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={handleClose} />

        <View
          style={[
            styles.sheetFrame,
            shadow.e2,
            {
              maxHeight: maxSheetHeight,
              backgroundColor: sheetBg,
              borderColor: isDark ? 'rgba(255, 255, 255, 0.12)' : theme.cardBorder,
            },
          ]}
        >
          {/* Pinned Header */}
          <View style={[styles.header, { borderBottomColor: theme.hairline }]}>
            <Text style={[styles.title, { color: theme.text }]}>Tambah Rekening Baru</Text>
            <Pressable
              accessibilityLabel="Tutup modal"
              accessibilityRole="button"
              onPress={handleClose}
              hitSlop={10}
              style={[styles.closeBtn, { backgroundColor: theme.segBg }]}
            >
              <Icon name="X" size={18} color={theme.textMuted} />
            </Pressable>
          </View>

          {/* Scrollable Body with Strict Height Cap */}
          <ScrollView
            style={{ maxHeight: maxScrollHeight }}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.scrollBody}
          >
            {/* 1. Account Type Tabs */}
            <Text style={[styles.inputLabel, { color: theme.textMuted, marginTop: 2 }]}>
              Tipe akun
            </Text>
            <View style={styles.typeRow}>
              {(['BANK', 'RDN', 'E-WALLET'] as AccountType[]).map((t) => {
                const isActive = type === t;
                const label = t === 'BANK' ? 'Bank' : t === 'RDN' ? 'RDN' : 'E-Wallet';
                return (
                  <Pressable
                    key={t}
                    onPress={() => handleSelectType(t)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isActive }}
                    style={[
                      styles.typeButton,
                      {
                        backgroundColor: isActive ? theme.tintSoft : theme.cardElevated,
                        borderColor: isActive ? theme.tint : theme.hairline,
                      },
                    ]}
                  >
                    <Icon
                      name={t === 'BANK' ? 'Landmark' : t === 'RDN' ? 'TrendingUp' : 'Smartphone'}
                      size={15}
                      color={isActive ? theme.tintText : theme.textMuted}
                    />
                    <Text
                      style={[
                        styles.typeText,
                        {
                          color: isActive ? theme.tintText : theme.textMuted,
                          fontFamily: isActive ? fontSansSemiBold : font.ui,
                        },
                      ]}
                    >
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* 2. Balanced 2-Column Institution Picker with Official Logos */}
            <View style={styles.pickerHeaderRow}>
              <Text style={[styles.inputLabel, { color: theme.textMuted, marginTop: 0, marginBottom: 0 }]}>
                Pilih {type === 'BANK' ? 'Bank' : type === 'RDN' ? 'Sekuritas / RDN' : 'E-Wallet'}
              </Text>
              {selectedInstitution ? (
                <Pressable
                  onPress={() => {
                    triggerHaptic('selection');
                    setShowCustomRename((prev) => {
                      if (!prev) setCustomName(selectedInstitution.defaultAccountName);
                      return !prev;
                    });
                  }}
                  hitSlop={8}
                >
                  <Text style={[styles.renameLink, { color: theme.tintText }]}>
                    {showCustomRename ? 'Pakai nama standar' : 'Ubah label'}
                  </Text>
                </Pressable>
              ) : null}
            </View>

            <View style={styles.logoGrid}>
              {filteredInstitutions.map((item) => {
                const isSelected = selectedId === item.id;
                return (
                  <Pressable
                    key={item.id}
                    onPress={() => handleSelectInstitution(item)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isSelected }}
                    accessibilityLabel={`Pilih ${item.defaultAccountName}`}
                    style={({ pressed }) => [
                      styles.institutionCard,
                      {
                        backgroundColor: isSelected ? theme.tintSoft : theme.cardElevated,
                        borderColor: isSelected ? theme.tint : theme.hairline,
                        opacity: pressed ? 0.8 : 1,
                      },
                    ]}
                  >
                    <InstitutionLogo institution={item} size={28} />
                    <Text
                      style={[
                        styles.institutionLabel,
                        {
                          color: isSelected ? theme.tintText : theme.text,
                          fontFamily: isSelected ? fontSansSemiBold : font.ui,
                        },
                      ]}
                      numberOfLines={1}
                    >
                      {item.shortName}
                    </Text>
                  </Pressable>
                );
              })}

              {/* Custom / Other institution option */}
              <Pressable
                onPress={handleSelectCustom}
                accessibilityRole="button"
                accessibilityState={{ selected: isCustomMode }}
                accessibilityLabel="Pilih bank atau rekening lainnya"
                style={({ pressed }) => [
                  styles.institutionCard,
                  {
                    backgroundColor: isCustomMode ? theme.tintSoft : theme.cardElevated,
                    borderColor: isCustomMode ? theme.tint : theme.hairline,
                    opacity: pressed ? 0.8 : 1,
                  },
                ]}
              >
                <View style={[styles.customPlusBadge, { backgroundColor: theme.segBg }]}>
                  <Icon
                    name="Plus"
                    size={15}
                    color={isCustomMode ? theme.tintText : theme.textMuted}
                  />
                </View>
                <Text
                  style={[
                    styles.institutionLabel,
                    {
                      color: isCustomMode ? theme.tintText : theme.textMuted,
                      fontFamily: isCustomMode ? fontSansSemiBold : font.ui,
                    },
                  ]}
                  numberOfLines={1}
                >
                  Lainnya
                </Text>
              </Pressable>
            </View>

            {/* Manual input shown ONLY for 'Lainnya' or when user clicks 'Ubah label' */}
            {(isCustomMode || showCustomRename) && (
              <>
                <Text style={[styles.inputLabel, { color: theme.textMuted }]}>
                  {isCustomMode ? 'Nama rekening' : 'Label khusus rekening (opsional)'}
                </Text>
                <TextInput
                  style={[
                    styles.input,
                    {
                      backgroundColor: theme.cardElevated,
                      borderColor: theme.hairline,
                      color: theme.text,
                    },
                  ]}
                  placeholder="Contoh: Bank Syariah Indonesia, BRI Gaji"
                  placeholderTextColor={theme.textFaint}
                  value={customName}
                  onChangeText={setCustomName}
                />
              </>
            )}

            {/* Account Number */}
            <Text style={[styles.inputLabel, { color: theme.textMuted }]}>
              Nomor rekening (opsional, cukup 4 digit terakhir)
            </Text>
            <TextInput
              style={[
                styles.input,
                {
                  backgroundColor: theme.cardElevated,
                  borderColor: theme.hairline,
                  color: theme.text,
                },
              ]}
              placeholder="Contoh: 8509 atau 8220194821"
              placeholderTextColor={theme.textFaint}
              keyboardType="number-pad"
              value={accountNumber}
              onChangeText={setAccountNumber}
            />

            {/* Initial Balance */}
            <Text style={[styles.inputLabel, { color: theme.textMuted }]}>Saldo awal (Rp)</Text>
            <TextInput
              style={[
                styles.input,
                {
                  backgroundColor: theme.cardElevated,
                  borderColor: theme.hairline,
                  color: theme.text,
                },
              ]}
              placeholder="0"
              placeholderTextColor={theme.textFaint}
              keyboardType="number-pad"
              value={balance}
              onChangeText={setBalance}
            />
          </ScrollView>

          {/* Pinned Bottom Footer — Always Visible & Reachable */}
          <View
            style={[
              styles.footer,
              {
                borderTopColor: theme.hairline,
                paddingBottom: footerBottomPad,
              },
            ]}
          >
            <Pressable
              onPress={handleSubmit}
              disabled={!canSubmit}
              accessibilityRole="button"
              accessibilityLabel={
                canSubmit ? `Simpan rekening ${resolvedAccountName}` : 'Pilih bank terlebih dahulu'
              }
              style={({ pressed }) => [
                styles.submitBtn,
                {
                  backgroundColor: theme.tint,
                  opacity: !canSubmit ? 0.45 : pressed ? 0.85 : 1,
                },
              ]}
            >
              <Text style={[styles.submitText, { color: theme.onTint }]}>
                {canSubmit ? `Simpan ${resolvedAccountName}` : 'Pilih Bank / Institusi Dahulu'}
              </Text>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheetFrame: {
    width: '100%',
    maxWidth: 540,
    alignSelf: 'center',
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    borderBottomLeftRadius: Platform.OS === 'web' ? radius.xl : 0,
    borderBottomRightRadius: Platform.OS === 'web' ? radius.xl : 0,
    marginBottom: Platform.OS === 'web' ? space.lg : 0,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    elevation: 20,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    paddingBottom: space.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  title: {
    fontSize: 17,
    fontFamily: fontSansExtraBold,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollBody: {
    paddingHorizontal: space.lg,
    paddingTop: space.sm,
    paddingBottom: space.md,
  },
  inputLabel: {
    fontSize: 13,
    fontFamily: fontSansSemiBold,
    marginBottom: 6,
    marginTop: space.sm,
  },
  pickerHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: space.md,
    marginBottom: 8,
  },
  renameLink: {
    fontSize: 13,
    fontFamily: fontSansSemiBold,
  },
  typeRow: {
    flexDirection: 'row',
    gap: space.sm,
  },
  typeButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 44,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  typeText: {
    fontSize: 13,
  },
  logoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 8,
  },
  institutionCard: {
    width: '48.7%',
    minHeight: 48,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: radius.md,
    borderWidth: 1.25,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  institutionLabel: {
    flex: 1,
    fontSize: 13,
  },
  customPlusBadge: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 15,
    fontFamily: font.ui,
  },
  footer: {
    paddingHorizontal: space.lg,
    paddingTop: space.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  submitBtn: {
    minHeight: 50,
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.md,
  },
  submitText: {
    fontSize: 15,
    fontFamily: fontSansSemiBold,
  },
});
