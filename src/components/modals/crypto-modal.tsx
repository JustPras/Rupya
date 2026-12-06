import React, { useState } from 'react';
import { View, Text, StyleSheet, Modal, TextInput, Pressable, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '../common/icon';
import { GlassCard } from '../common/glass-card';
import { LogoSpinner } from '../common/logo-loader';
import { CryptoAsset } from '../../types';
import { useWealth } from '../../store/wealth-context';
import { triggerHaptic } from '../../utils/haptics';
import { useTheme, space, radius, font } from '../../theme/tokens';

interface CryptoModalProps {
  visible: boolean;
  onClose: () => void;
  crypto?: CryptoAsset | null;
}

export const CryptoModal: React.FC<CryptoModalProps> = ({ visible, onClose, crypto }) => {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { saveCrypto, deleteCrypto } = useWealth();

  const [symbol, setSymbol] = useState(crypto ? crypto.symbol : '');
  const [name, setName] = useState(crypto ? crypto.name : '');
  const [holdings, setHoldings] = useState(crypto ? crypto.holdings.toString() : '');
  const [avgBuyPriceIdr, setAvgBuyPriceIdr] = useState(
    crypto ? crypto.avgBuyPriceIdr.toString() : ''
  );
  const [isSubmitting, setIsSubmitting] = useState(false);

  React.useEffect(() => {
    if (crypto) {
      setSymbol(crypto.symbol);
      setName(crypto.name);
      setHoldings(crypto.holdings.toString());
      setAvgBuyPriceIdr(crypto.avgBuyPriceIdr.toString());
    } else {
      setSymbol('');
      setName('');
      setHoldings('');
      setAvgBuyPriceIdr('');
    }
  }, [crypto, visible]);

  const handleSubmit = async () => {
    const cleanSymbol = symbol.trim().toUpperCase();
    if (!cleanSymbol) return;

    const numHoldings = parseFloat(holdings) || 0;
    const numAvgPrice = parseFloat(avgBuyPriceIdr.replace(/\D/g, '')) || 0;

    let coingeckoId = cleanSymbol.toLowerCase();
    if (cleanSymbol === 'BTC') coingeckoId = 'bitcoin';
    else if (cleanSymbol === 'ETH') coingeckoId = 'ethereum';
    else if (cleanSymbol === 'SOL') coingeckoId = 'solana';

    setIsSubmitting(true);
    try {
      await saveCrypto(
        {
          symbol: cleanSymbol,
          name: name.trim() || cleanSymbol,
          coingeckoId,
          holdings: numHoldings,
          avgBuyPriceIdr: numAvgPrice,
          currentPriceIdr: crypto?.currentPriceIdr || numAvgPrice,
          change24h: crypto?.change24h || 0,
        },
        crypto?.id
      );
      triggerHaptic('success');
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (crypto) {
      triggerHaptic('warning');
      await deleteCrypto(crypto.id);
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
                {crypto ? 'Ubah Aset Kripto' : 'Tambah Kripto'}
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

            {/* Simbol Kripto */}
            <Text style={[styles.inputLabel, { color: theme.textMuted }]}>Simbol koin (kripto)</Text>
            <TextInput
              style={inputStyle}
              placeholder="Contoh: BTC, ETH, SOL"
              placeholderTextColor={theme.textFaint}
              autoCapitalize="characters"
              value={symbol}
              onChangeText={setSymbol}
            />

            {/* Nama Aset */}
            <Text style={[styles.inputLabel, { color: theme.textMuted }]}>Nama koin</Text>
            <TextInput
              style={inputStyle}
              placeholder="Contoh: Bitcoin, Ethereum"
              placeholderTextColor={theme.textFaint}
              value={name}
              onChangeText={setName}
            />

            {/* Jumlah Koin */}
            <Text style={[styles.inputLabel, { color: theme.textMuted }]}>Jumlah kepemilikan koin</Text>
            <TextInput
              style={inputStyle}
              placeholder="0.00"
              placeholderTextColor={theme.textFaint}
              keyboardType="numeric"
              value={holdings}
              onChangeText={setHoldings}
            />

            {/* Harga Rata-rata Beli */}
            <Text style={[styles.inputLabel, { color: theme.textMuted }]}>Harga beli rata-rata (IDR)</Text>
            <TextInput
              style={inputStyle}
              placeholder="0"
              placeholderTextColor={theme.textFaint}
              keyboardType="number-pad"
              value={avgBuyPriceIdr}
              onChangeText={setAvgBuyPriceIdr}
            />

            <Text style={[styles.autoPriceNotice, { color: theme.textMuted }]}>
              Harga live pasar akan diperbarui secara otomatis.
            </Text>

            {/* Action Buttons */}
            <View style={styles.buttonRow}>
              {crypto && (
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
                disabled={isSubmitting || !symbol.trim()}
                style={[
                  styles.submitBtn,
                  { backgroundColor: theme.tint },
                  (!symbol.trim() || isSubmitting) && styles.disabledBtn,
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
