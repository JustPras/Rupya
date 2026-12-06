import React, { ReactNode, useRef } from 'react';
import {
  View,
  StyleSheet,
  ViewStyle,
  StyleProp,
  Pressable,
  Animated,
} from 'react-native';
import { useTheme, radius as rad, shadow, motion, isDarkTheme } from '../../theme/tokens';

export type GlassLevel = 'base' | 'raised' | 'inset' | 'bullion';

interface GlassCardProps {
  children: ReactNode;
  level?: GlassLevel;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  noPadding?: boolean;
  onPress?: () => void;
  radius?: keyof typeof rad | number;
  experimentalDimezis?: boolean;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/**
 * Apple HIG Content Layer Card Surface (Inset Grouped Material)
 * Per liquid-glass.md: "Content layer uses opaque grouped surfaces, never glass or decorative glow."
 * Only 'raised' level carries subtle overlay elevation for floating sheets/modals.
 */
export const GlassCard: React.FC<GlassCardProps> = ({
  children,
  level = 'base',
  style,
  contentStyle,
  noPadding = false,
  onPress,
  radius,
}) => {
  const theme = useTheme();
  const isDark = isDarkTheme(theme);
  const isPressable = typeof onPress === 'function';
  const scaleAnim = useRef(new Animated.Value(1)).current;

  const handlePressIn = () => {
    if (!isPressable) return;
    Animated.spring(scaleAnim, {
      toValue: 0.985,
      tension: motion.spring.press.tension,
      friction: motion.spring.press.friction,
      useNativeDriver: true,
    }).start();
  };

  const handlePressOut = () => {
    if (!isPressable) return;
    Animated.spring(scaleAnim, {
      toValue: 1,
      tension: motion.spring.settle.tension,
      friction: motion.spring.settle.friction,
      useNativeDriver: true,
    }).start();
  };

  const resolvedRadius =
    typeof radius === 'number'
      ? radius
      : radius && rad[radius] !== undefined
      ? rad[radius]
      : level === 'inset'
      ? rad.md
      : rad.lg; // 16pt iOS Inset Grouped standard

  const isInset = level === 'inset';
  const isRaised = level === 'raised';

  const backgroundColor = isInset
    ? theme.cardElevated
    : theme.card;

  const ContainerComponent: React.ComponentType<any> = isPressable ? AnimatedPressable : View;

  return (
    <ContainerComponent
      onPress={onPress}
      onPressIn={isPressable ? handlePressIn : undefined}
      onPressOut={isPressable ? handlePressOut : undefined}
      style={[
        styles.outerContainer,
        {
          borderRadius: resolvedRadius,
          backgroundColor,
          // Subtle 0.5px border in dark mode only for nested elevation separation if needed, none in light flat grouped cards
          borderWidth: isDark && isRaised ? StyleSheet.hairlineWidth : 0,
          borderColor: theme.hairline,
        },
        isRaised && styles.raisedShrink,
        isRaised && shadow.e2,
        isPressable && {
          transform: [{ scale: scaleAnim }],
        },
        style,
      ]}
    >
      <View
        style={[
          styles.innerContent,
          isRaised && styles.raisedShrink,
          noPadding && styles.noPadding,
          contentStyle,
        ]}
      >
        {children}
      </View>
    </ContainerComponent>
  );
};

const styles = StyleSheet.create({
  outerContainer: {
    overflow: 'hidden',
    position: 'relative',
  },
  innerContent: {
    padding: 16,
  },
  noPadding: {
    padding: 0,
  },
  raisedShrink: {
    flexShrink: 1,
  },
});
