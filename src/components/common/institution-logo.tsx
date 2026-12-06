import React from 'react';
import { Image, ImageSourcePropType, StyleSheet, View } from 'react-native';
import { AccountType } from '../../types';
import { InstitutionSpec, resolveInstitutionByName } from '../../constants/institutions';
import { Icon } from './icon';
import { useTheme } from '../../theme/tokens';

const INSTITUTION_LOGOS: Record<InstitutionSpec['logoKey'], ImageSourcePropType> = {
  bca: require('../../../assets/logos/bca.png'),
  mandiri: require('../../../assets/logos/mandiri.png'),
  bri: require('../../../assets/logos/bri.png'),
  bni: require('../../../assets/logos/bni.png'),
  jago: require('../../../assets/logos/jago.png'),
  seabank: require('../../../assets/logos/seabank.png'),
  jenius: require('../../../assets/logos/jenius.png'),
  cimb: require('../../../assets/logos/cimb.png'),
  permata: require('../../../assets/logos/permata.png'),
  stockbit: require('../../../assets/logos/stockbit.png'),
  ajaib: require('../../../assets/logos/ajaib.png'),
  mirae: require('../../../assets/logos/mirae.png'),
  gopay: require('../../../assets/logos/gopay.png'),
  ovo: require('../../../assets/logos/ovo.png'),
  dana: require('../../../assets/logos/dana.png'),
  shopeepay: require('../../../assets/logos/shopeepay.png'),
  linkaja: require('../../../assets/logos/linkaja.png'),
};

export interface InstitutionLogoProps {
  institution?: InstitutionSpec;
  accountName?: string;
  accountType?: AccountType;
  size?: number;
}

/**
 * Renders the authentic official app logo bundled offline for Indonesian banks, RDN, and e-wallets.
 */
export const InstitutionLogo: React.FC<InstitutionLogoProps> = ({
  institution,
  accountName,
  accountType,
  size = 36,
}) => {
  const theme = useTheme();
  const resolved =
    institution || (accountName ? resolveInstitutionByName(accountName, accountType) : undefined);

  const cornerRadius = Math.round(size * 0.26);

  if (resolved) {
    const source = INSTITUTION_LOGOS[resolved.logoKey];
    return (
      <View
        style={[
          styles.frame,
          {
            width: size,
            height: size,
            borderRadius: cornerRadius,
            borderColor: theme.hairline,
            backgroundColor: '#FFFFFF',
          },
        ]}
      >
        <Image
          source={source}
          style={{
            width: size,
            height: size,
            borderRadius: cornerRadius,
          }}
          resizeMode="cover"
          accessibilityIgnoresInvertColors
        />
      </View>
    );
  }

  // Fallback icon for custom / Web3 accounts (e.g. Dompet EVM)
  const isCrypto =
    accountType === 'CRYPTO_WALLET' ||
    (accountName || '').toLowerCase().includes('evm') ||
    (accountName || '').toLowerCase().includes('kripto');

  const fallbackBg = isCrypto
    ? theme.warningBg
    : accountType === 'RDN'
      ? theme.gainBg
      : accountType === 'E-WALLET'
        ? theme.tintSoft
        : theme.cardElevated;

  const fallbackColor = isCrypto
    ? theme.warning
    : accountType === 'RDN'
      ? theme.gain
      : accountType === 'E-WALLET'
        ? theme.tintText
        : theme.textMuted;

  const iconName = isCrypto
    ? 'Coins'
    : accountType === 'RDN'
      ? 'TrendingUp'
      : accountType === 'E-WALLET'
        ? 'Smartphone'
        : 'Landmark';

  return (
    <View
      style={[
        styles.frame,
        {
          width: size,
          height: size,
          borderRadius: cornerRadius,
          backgroundColor: fallbackBg,
          borderColor: theme.hairline,
        },
      ]}
    >
      <Icon name={iconName} size={Math.round(size * 0.48)} color={fallbackColor} />
    </View>
  );
};

const styles = StyleSheet.create({
  frame: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
  },
});
