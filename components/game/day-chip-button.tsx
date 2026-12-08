import type { LucideIcon } from 'lucide-react-native';
import { Pressable, StyleSheet } from 'react-native';

import { Text } from '@/components/text';
import { colors } from '@/theme/colors';

const cardColors = colors.dayCard;

type DayChipButtonProps = {
  /** Shown before the label, or after it with `iconAfter`. */
  icon: LucideIcon;
  iconAfter?: boolean;
  disabled?: boolean;
  label: string;
  /** gold: the main action; outline: gold border; ghost: quiet. */
  variant: 'ghost' | 'gold' | 'outline';
  onPress: () => void;
};

/** A small rounded button on the Day card, such as End day, Today or Undo. */
export function DayChipButton({
  icon: Icon,
  iconAfter,
  disabled,
  label,
  variant,
  onPress,
}: DayChipButtonProps) {
  const color = disabled
    ? cardColors.buttonTextDisabled
    : variant === 'gold'
      ? cardColors.todayButtonText
      : variant === 'outline'
        ? cardColors.badgeText
        : cardColors.buttonText;
  const icon = <Icon color={color} size={13} strokeWidth={2.8} />;

  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      hitSlop={6}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        variantStyles[variant],
        disabled && styles.disabled,
        pressed && styles.pressed,
      ]}
    >
      {iconAfter ? null : icon}
      <Text
        numberOfLines={1}
        style={[styles.label, labelStyles[variant], disabled && styles.disabledLabel]}
      >
        {label}
      </Text>
      {iconAfter ? icon : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    alignItems: 'center',
    borderRadius: 999,
    borderWidth: 1.5,
    flexDirection: 'row',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  disabled: { borderColor: cardColors.border },
  disabledLabel: { color: cardColors.buttonTextDisabled },
  label: { fontSize: 12, fontWeight: '800' },
  pressed: { opacity: 0.65 },
});

const variantStyles = StyleSheet.create({
  ghost: { backgroundColor: cardColors.buttonBackground, borderColor: cardColors.buttonBorder },
  gold: { backgroundColor: cardColors.currentDot, borderColor: cardColors.currentDot },
  outline: { backgroundColor: cardColors.badgeBackground, borderColor: cardColors.currentDot },
});

const labelStyles = StyleSheet.create({
  ghost: { color: cardColors.buttonText },
  gold: { color: cardColors.todayButtonText },
  outline: { color: cardColors.badgeText },
});
