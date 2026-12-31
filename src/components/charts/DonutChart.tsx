import { StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { useApp } from '@/context/AppProvider';
import { AppText } from '../ui/AppText';

export interface DonutDatum {
  label: string;
  value: number;
  color: string;
}

interface DonutChartProps {
  data: DonutDatum[];
  selected: number | null;
  onSelect: (index: number | null) => void;
  formatValue: (value: number) => string;
  centerCaption?: string;
  size?: number;
  thickness?: number;
}

/** Interactive donut: tap a slice to highlight it. Selected state is controlled by the parent. */
export function DonutChart({
  data,
  selected,
  onSelect,
  formatValue,
  centerCaption = 'Total',
  size = 190,
  thickness = 24,
}: DonutChartProps) {
  const { colors } = useApp();
  const total = data.reduce((acc, item) => acc + item.value, 0);
  const center = size / 2;
  const radius = (size - thickness - 8) / 2;
  const circumference = 2 * Math.PI * radius;
  const activeIndex = selected != null && selected >= 0 && selected < data.length ? selected : null;
  const active = activeIndex != null ? data[activeIndex] : null;

  let accumulated = 0;

  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size}>
        <Circle cx={center} cy={center} r={radius} stroke={colors.cardAlt} strokeWidth={thickness} fill="none" />
        {total > 0
          ? data.map((item, index) => {
              const fraction = item.value / total;
              const rawLength = fraction * circumference;
              const gap = data.length > 1 ? Math.min(3, rawLength * 0.25) : 0;
              const length = Math.max(rawLength - gap, 0.6);
              const offset = -accumulated;
              accumulated += rawLength;
              const isActive = activeIndex === index;
              return (
                <Circle
                  key={`${item.label}-${index}`}
                  cx={center}
                  cy={center}
                  r={radius}
                  stroke={item.color}
                  fill="none"
                  strokeWidth={isActive ? thickness + 6 : thickness}
                  strokeDasharray={`${length} ${Math.max(circumference - length, 0)}`}
                  strokeDashoffset={offset}
                  transform={`rotate(-90 ${center} ${center})`}
                  onPress={() => onSelect(isActive ? null : index)}
                />
              );
            })
          : null}
      </Svg>
      <View style={[styles.center, { width: size, height: size }]} pointerEvents="none">
        <AppText variant="caption" color={colors.textMuted} numberOfLines={1} style={{ paddingHorizontal: 24 }} align="center">
          {active ? active.label : centerCaption}
        </AppText>
        <AppText
          weight="800"
          numberOfLines={1}
          adjustsFontSizeToFit
          style={{ fontSize: 15, paddingHorizontal: 26 }}
          align="center"
        >
          {formatValue(active ? active.value : total)}
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: {
    position: 'absolute',
    top: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
