import React, { useState } from 'react';
import { View, Text, StyleSheet, Modal, TextInput, Pressable, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '../common/icon';
import { GlassCard } from '../common/glass-card';
import { LogoSpinner } from '../common/logo-loader';
import { StockAsset } from '../../types';
import { useWealth } from '../../store/wealth-context';
import { triggerHaptic } from '../../utils/haptics';
import { useTheme, space, radius, font } from '../../theme/tokens';

interface StockModalProps {
  visible: boolean;
  onClose: () => void;
  stock?: StockAsset | null;
}

export const StockModal: React.FC<StockModalProps> = ({ visible, onClose, stock }) => {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { saveStock, deleteStock, accounts } = useWealth();

  const [ticker, setTicker] = useState(stock ? stock.ticker : '');
  const [name, setName] = useState(stock ? stock.name : '');
  const [lots, setLots] = useState(stock ? stock.lots.toString() : '');
  const [avgBuyPrice, setAvgBuyPrice] = useState(stock ? stock.avgBuyPrice.toString() : '');
  const [isSubmitting, setIsSubmitting] = useState(false);

  React.useEffect(() => {
    if (stock) {
      setTicker(stock.ticker.replace('.JK', ''));
      setName(stock.name);
      setLots(stock.lots.toString());
      setAvgBuyPrice(stock.avgBuyPrice.toString());
    } else {
      setTicker('');
      setName('');
      setLots('');
      setAvgBuyPrice('');
    }
  }, [stock, visible]);

  const handleSubmit = async () => {
    let cleanTicker = ticker.trim().toUpperCase();
    if (!cleanTicker) return;
    cleanTicker = cleanTicker.replace(/\s*[\/\-]\s*([WR][0-9A-Z]*)/i, '-$1');
    if (!cleanTicker.endsWith('.JK')) cleanTicker += '.JK';

    const numLots = parseFloat(lots) || 0;
    const numAvgPrice = parseFloat(avgBuyPrice.replace(/\D/g, '')) || 0;
    const rdnAcc = accounts.find((a) => a.type === 'RDN') || accounts[0];

    const isWarrant = /-W[0-9A-Z]*\.JK$/i.test(cleanTicker);
    const isRight = /-R[0-9A-Z]*\.JK$/i.test(cleanTicker);
    const assetSuffix = isWarrant ? 'Warrant' : isRight ? 'Right Issue' : 'Asset';

    setIsSubmitting(true);
    try {
      await saveStock(
        {
          ticker: cleanTicker,
          name: name.trim() || `${cleanTicker.replace('.JK', '')} ${assetSuffix}`,
          lots: numLots,
          avgBuyPrice: numAvgPrice,
          currentPrice: stock?.currentPrice || numAvgPrice,
          change24h: stock?.change24h || 0,
          currency: 'IDR',
          rdnAccountId: rdnAcc?.id,
        },
        stock?.id
      );
      triggerHaptic('success');
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (stock) {
      triggerHaptic('warning');
      await deleteStock(stock.id);
      onClose();
    }
  };

  const inputStyle = [
    styles.input,
    {
      backgroundColor: theme.cardElevated,
      borderColor: theme.hairline,
      color: theme.text,
    },
  ];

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
              <Text style={[styles.title, { color: theme.text }]}>
                {stock ? 'Ubah Transaksi Saham' : 'Tambah Saham'}
              </Text>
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

            {/* Kode Saham */}
            <Text style={[styles.inputLabel, { color: theme.textMuted }]}>Kode ticker (IDX)</Text>
            <TextInput
              style={inputStyle}
              placeholder="Contoh: BBCA, GOTO-W, BBRI-R"
              placeholderTextColor={theme.textFaint}
              autoCapitalize="characters"
              value={ticker}
              onChangeText={setTicker}
            />

            {/* Nama Emiten */}
            <Text style={[styles.inputLabel, { color: theme.textMuted }]}>Nama perusahaan</Text>
            <TextInput
              style={inputStyle}
              placeholder="Contoh: Bank Central Asia Tbk"
              placeholderTextColor={theme.textFaint}
              value={name}
              onChangeText={setName}
            />

            {/* Jumlah Lot */}
            <Text style={[styles.inputLabel, { color: theme.textMuted }]}>Jumlah kepemilikan (lot)</Text>
            <TextInput
              style={inputStyle}
              placeholder="0"
              placeholderTextColor={theme.textFaint}
              keyboardType="numeric"
              value={lots}
              onChangeText={setLots}
            />

            {/* Harga Rata-rata Beli */}
            <Text style={[styles.inputLabel, { color: theme.textMuted }]}>Harga beli rata-rata per lembar (Rp)</Text>
            <TextInput
              style={inputStyle}
              placeholder="0"
              placeholderTextColor={theme.textFaint}
              keyboardType="number-pad"
              value={avgBuyPrice}
              onChangeText={setAvgBuyPrice}
            />

            <Text style={[styles.autoPriceNotice, { color: theme.textMuted }]}>
              Harga live pasar akan diperbarui secara otomatis.
            </Text>

            {/* Action Buttons */}
            <View style={styles.buttonRow}>
              {stock && (
                <Pressable
                  onPress={handleDelete}
                  style={[
                    styles.deleteBtn,
                    { backgroundColor: theme.lossBg, borderColor: theme.loss },
                  ]}
                >
                  <Text style={[styles.deleteText, { color: theme.loss }]}>Hapus</Text>
                </Pressable>
              )}
              <Pressable
                onPress={handleSubmit}
                disabled={isSubmitting || !ticker.trim()}
                style={[
                  styles.submitBtn,
                  { backgroundColor: theme.tint },
                  (!ticker.trim() || isSubmitting) && styles.disabledBtn,
                ]}
              >
                {isSubmitting ? (
                  <LogoSpinner color={theme.onTint} size={20} />
                ) : (
                  <Text style={[styles.submitText, { color: theme.onTint }]}>Simpan Transaksi</Text>
                )}
              </Pressable>
            </View>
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
    marginBottom: space.sm,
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
  inputLabel: {
    fontSize: 13,
    fontFamily: font.uiSemi,
    fontWeight: '600',
    marginBottom: 6,
    marginTop: space.sm,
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
  autoPriceNotice: {
    fontSize: 12,
    fontFamily: font.ui,
    marginTop: space.sm,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: space.sm,
    marginTop: space.lg,
  },
  deleteBtn: {
    minHeight: 48,
    paddingHorizontal: 18,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteText: {
    fontFamily: font.uiSemi,
    fontWeight: '600',
    fontSize: 14,
  },
  submitBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabledBtn: {
    opacity: 0.45,
  },
  submitText: {
    fontFamily: font.uiBold,
    fontWeight: '600',
    fontSize: 15,
  },
});
