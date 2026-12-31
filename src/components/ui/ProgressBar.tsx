import { StyleSheet, View } from 'react-native';
import { useApp } from '@/context/AppProvider';

interface ProgressBarProps {
  /** Ratio from 0 to 1 (values above 1 are clamped). */
  value: number;
  color?: string;
  height?: number;
  trackColor?: string;
}

export function ProgressBar({ value, color, height = 8, trackColor }: ProgressBarProps) {
  const { colors } = useApp();
  const ratio = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
  return (
    <View style={[styles.track, { backgroundColor: trackColor ?? colors.cardAlt, height, borderRadius: height / 2 }]}>
      <View
        style={[
          styles.fill,
          { backgroundColor: color ?? colors.primary, width: `${ratio * 100}%`, height, borderRadius: height / 2 },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    width: '100%',
    overflow: 'hidden',
  },
  fill: {
    minWidth: 0,
  },
});
