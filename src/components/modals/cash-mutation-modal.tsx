import React, { useState } from 'react';
import { View, Text, StyleSheet, Modal, TextInput, Pressable, ScrollView, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '../common/icon';
import { GlassCard } from '../common/glass-card';
import { useWealth } from '../../store/wealth-context';
import { triggerHaptic } from '../../utils/haptics';
import { useTheme, space, radius, font } from '../../theme/tokens';

interface CashMutationModalProps {
  visible: boolean;
  onClose: () => void;
  accountId?: string;
  initialType?: 'INCOME' | 'EXPENSE';
}

export const CashMutationModal: React.FC<CashMutationModalProps> = ({
  visible,
  onClose,
  accountId,
  initialType = 'EXPENSE',
}) => {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { accounts, updateAccountBalance } = useWealth();
  const [selectedAccId, setSelectedAccId] = useState<string>(accountId || accounts[0]?.id || '');
  const [type, setType] = useState<'INCOME' | 'EXPENSE'>(initialType);
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');

  React.useEffect(() => {
    if (accountId) setSelectedAccId(accountId);
    if (initialType) setType(initialType);
  }, [accountId, initialType, visible]);

  const targetAccount = accounts.find((a) => a.id === selectedAccId) || accounts[0];

  const handleSubmit = async () => {
    if (!targetAccount) return;
    const cleanAmount = parseFloat(amount.replace(/\D/g, ''));
    if (!cleanAmount || cleanAmount <= 0) return;

    const delta = type === 'INCOME' ? cleanAmount : -cleanAmount;
    await updateAccountBalance(
      targetAccount.id,
      delta,
      description.trim() || (type === 'INCOME' ? 'Pemasukan' : 'Pengeluaran'),
      type
    );

    triggerHaptic('success');
    setAmount('');
    setDescription('');
    onClose();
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
          <GlassCard
            level="raised"
            style={[
              styles.cardContainer,
              { paddingBottom: Platform.OS === 'web' ? 24 : Math.max(insets.bottom, 20) + 8 },
            ]}
          >
            {/* Header */}
            <View style={[styles.header, { borderBottomColor: theme.hairline }]}>
              <Text style={[styles.title, { color: theme.text }]}>Catat Mutasi Kas</Text>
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

            {/* Income vs Expense Toggle */}
            <View style={styles.typeRow}>
              <Pressable
                onPress={() => {
                  triggerHaptic('selection');
                  setType('EXPENSE');
                }}
                style={[
                  styles.typeButton,
                  {
                    backgroundColor: type === 'EXPENSE' ? theme.lossBg : theme.cardElevated,
                    borderColor: type === 'EXPENSE' ? theme.loss : theme.hairline,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.typeText,
                    { color: type === 'EXPENSE' ? theme.loss : theme.textMuted, fontWeight: type === 'EXPENSE' ? '600' : '500' },
                  ]}
                >
                  Pengeluaran
                </Text>
              </Pressable>

              <Pressable
                onPress={() => {
                  triggerHaptic('selection');
                  setType('INCOME');
                }}
                style={[
                  styles.typeButton,
                  {
                    backgroundColor: type === 'INCOME' ? theme.gainBg : theme.cardElevated,
                    borderColor: type === 'INCOME' ? theme.gain : theme.hairline,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.typeText,
                    { color: type === 'INCOME' ? theme.gain : theme.textMuted, fontWeight: type === 'INCOME' ? '600' : '500' },
                  ]}
                >
                  Pemasukan
                </Text>
              </Pressable>
            </View>

            {/* Select Target Account */}
            <Text style={[styles.inputLabel, { color: theme.textMuted }]}>Pilih rekening</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.accountSelectorScroll}>
              <View style={styles.accountSelectorRow}>
                {accounts.map((acc) => {
                  const isSelected = (selectedAccId || targetAccount?.id) === acc.id;
                  return (
                    <Pressable
                      key={acc.id}
                      onPress={() => {
                        triggerHaptic('selection');
                        setSelectedAccId(acc.id);
                      }}
                      style={[
                        styles.accountChip,
                        {
                          backgroundColor: isSelected ? theme.tintSoft : theme.cardElevated,
                          borderColor: isSelected ? theme.tint : theme.hairline,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.accountChipText,
                          {
                            color: isSelected ? theme.tint : theme.textMuted,
                            fontWeight: isSelected ? '600' : '500',
                          },
                        ]}
                      >
                        {acc.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </ScrollView>

            {/* Nominal Input */}
            <Text style={[styles.inputLabel, { color: theme.textMuted }]}>Nominal mutasi (Rp)</Text>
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
              value={amount}
              onChangeText={setAmount}
            />

            {/* Description Input */}
            <Text style={[styles.inputLabel, { color: theme.textMuted }]}>Keterangan (opsional)</Text>
            <TextInput
              style={[
                styles.input,
                {
                  backgroundColor: theme.cardElevated,
                  borderColor: theme.hairline,
                  color: theme.text,
                },
              ]}
              placeholder="Contoh: Belanja mingguan, makan siang..."
              placeholderTextColor={theme.textFaint}
              value={description}
              onChangeText={setDescription}
            />

            {/* Submit Button */}
            <Pressable
              onPress={handleSubmit}
              disabled={!targetAccount || !(parseFloat(amount.replace(/\D/g, '')) > 0)}
              style={[
                styles.submitBtn,
                {
                  backgroundColor: theme.tint,
                  opacity: targetAccount && parseFloat(amount.replace(/\D/g, '')) > 0 ? 1 : 0.45,
                },
              ]}
            >
              <Text style={[styles.submitText, { color: theme.onTint }]}>Simpan Mutasi</Text>
            </Pressable>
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
    width: '100%',
    maxWidth: 540,
    alignSelf: 'center',
    paddingHorizontal: Platform.OS === 'web' ? space.md : 0,
    paddingBottom: Platform.OS === 'web' ? space.lg : 0,
  },
  cardContainer: {
    padding: space.lg,
    paddingBottom: 34,
    borderBottomLeftRadius: Platform.OS === 'web' ? radius.xl : 0,
    borderBottomRightRadius: Platform.OS === 'web' ? radius.xl : 0,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: space.sm,
    marginBottom: space.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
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
  typeRow: {
    flexDirection: 'row',
    gap: space.sm,
    marginBottom: space.sm,
  },
  typeButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 42,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  typeText: {
    fontSize: 14,
    fontFamily: font.ui,
  },
  inputLabel: {
    fontSize: 13,
    fontFamily: font.uiSemi,
    fontWeight: '600',
    marginBottom: 6,
    marginTop: space.sm,
  },
  accountSelectorScroll: {
    marginBottom: space.xs,
  },
  accountSelectorRow: {
    flexDirection: 'row',
    gap: space.sm,
  },
  accountChip: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  accountChipText: {
    fontSize: 13,
    fontFamily: font.ui,
  },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    paddingVertical: 12,
    fontSize: 15,
    fontFamily: font.ui,
    fontVariant: ['tabular-nums'],
  },
  submitBtn: {
    borderRadius: radius.pill,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: space.lg,
  },
  submitText: {
    fontFamily: font.uiBold,
    fontWeight: '600',
    fontSize: 15,
  },
});
