import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { G, Line, Rect, Text as SvgText } from 'react-native-svg';
import { useApp } from '@/context/AppProvider';
import { AppText } from '../ui/AppText';
import { spacing } from '@/theme/theme';

export interface BarSeries {
  values: number[];
  color: string;
  label?: string;
}

interface BarChartProps {
  labels: string[];
  series: BarSeries[];
  height?: number;
  formatValue: (value: number) => string;
}

/** Grouped bar chart. Tap a column to see its exact values. */
export function BarChart({ labels, series, height = 190, formatValue }: BarChartProps) {
  const { colors } = useApp();
  const [width, setWidth] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);

  const count = labels.length;
  const maxValue = Math.max(1, ...series.flatMap((s) => s.values));
  const topPad = 8;
  const labelArea = 22;
  const chartHeight = height - labelArea;
  const usableHeight = chartHeight - topPad;
  const step = Math.max(1, Math.ceil(count / 7));
  const selectedSafe = selected != null && selected < count ? selected : null;

  const summary =
    selectedSafe != null
      ? `${labels[selectedSafe]}: ${series.map((s) => formatValue(s.values[selectedSafe] ?? 0)).join(' · ')}`
      : '';

  return (
    <View>
      <View style={styles.header}>
        {selectedSafe != null ? (
          <AppText variant="small" weight="700" numberOfLines={1} style={styles.flex} adjustsFontSizeToFit>
            {summary}
          </AppText>
        ) : (
          <View style={[styles.legend, styles.flex]}>
            {series.map((s, index) =>
              s.label ? (
                <View key={index} style={styles.legendItem}>
                  <View style={[styles.dot, { backgroundColor: s.color }]} />
                  <AppText variant="caption" color={colors.textMuted}>{s.label}</AppText>
                </View>
              ) : null,
            )}
          </View>
        )}
      </View>
      <View style={{ width: '100%', height }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {width > 0 && count > 0 ? (
          <Svg width={width} height={height}>
            {[0, 0.5, 1].map((t) => (
              <Line
                key={t}
                x1={0}
                x2={width}
                y1={topPad + usableHeight * t}
                y2={topPad + usableHeight * t}
                stroke={colors.border}
                strokeWidth={1}
                strokeDasharray="3 5"
              />
            ))}
            {labels.map((label, index) => {
              const groupWidth = width / count;
              const groupX = index * groupWidth;
              const innerWidth = groupWidth * 0.62;
              const barWidth = Math.max(2, Math.min(14, innerWidth / Math.max(series.length, 1)));
              const totalBarsWidth = barWidth * series.length;
              const startX = groupX + (groupWidth - totalBarsWidth) / 2;
              const showLabel = index % step === 0 || index === count - 1;
              return (
                <G key={`${label}-${index}`}>
                  {series.map((s, si) => {
                    const value = s.values[index] ?? 0;
                    const barHeight = Math.max(0, (value / maxValue) * usableHeight);
                    return (
                      <Rect
                        key={si}
                        x={startX + si * barWidth}
                        y={topPad + usableHeight - barHeight}
                        width={Math.max(barWidth - 1.5, 1)}
                        height={barHeight}
                        rx={3}
                        fill={s.color}
                        opacity={selectedSafe == null || selectedSafe === index ? 1 : 0.35}
                      />
                    );
                  })}
                  <Rect
                    x={groupX}
                    y={0}
                    width={groupWidth}
                    height={chartHeight}
                    fill={colors.text}
                    fillOpacity={0.001}
                    onPress={() => setSelected(selectedSafe === index ? null : index)}
                  />
                  {showLabel ? (
                    <SvgText
                      x={groupX + groupWidth / 2}
                      y={height - 5}
                      fontSize={10}
                      fill={colors.textFaint}
                      textAnchor="middle"
                    >
                      {label}
                    </SvgText>
                  ) : null}
                </G>
              );
            })}
          </Svg>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 22,
    marginBottom: spacing.xs,
  },
  flex: {
    flex: 1,
  },
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  barKey: {
    width: 10,
    height: 10,
    borderRadius: 3,
    marginLeft: 6,
  },
});
