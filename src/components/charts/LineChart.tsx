import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import { useApp } from '@/context/AppProvider';
import { AppText } from '../ui/AppText';
import { spacing } from '@/theme/theme';

interface LineChartProps {
  labels: string[];
  values: number[];
  color: string;
  formatValue: (value: number) => string;
  height?: number;
}

/** Line chart with area fill. Tap any point column to see its value. */
export function LineChart({ labels, values, color, formatValue, height = 190 }: LineChartProps) {
  const { colors } = useApp();
  const [width, setWidth] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);

  const count = values.length;
  const selectedSafe = selected != null && selected < count ? selected : count > 0 ? count - 1 : null;

  const min = count > 0 ? Math.min(...values) : 0;
  const max = count > 0 ? Math.max(...values) : 1;
  const pad = (max - min) * 0.12 || Math.max(1, Math.abs(max) * 0.1);
  const lo = min - pad;
  const hi = max + pad;

  const topPad = 10;
  const bottomPad = 22;
  const sidePad = 10;
  const chartHeight = height - topPad - bottomPad;

  const xAt = (index: number) => (count <= 1 ? width / 2 : sidePad + (index * (width - sidePad * 2)) / (count - 1));
  const yAt = (value: number) => topPad + chartHeight - ((value - lo) / (hi - lo)) * chartHeight;

  const points = values.map((value, index) => `${xAt(index)},${yAt(value)}`).join(' ');
  const linePath =
    count > 0
      ? `M ${xAt(0)} ${yAt(values[0])} ` + values.map((value, index) => `L ${xAt(index)} ${yAt(value)}`).join(' ')
      : '';
  const areaPath =
    count > 0 ? `${linePath} L ${xAt(count - 1)} ${topPad + chartHeight} L ${xAt(0)} ${topPad + chartHeight} Z` : '';

  const labelIndexes = count <= 1 ? [0] : [0, Math.floor((count - 1) / 2), count - 1];

  return (
    <View>
      <View style={styles.header}>
        <AppText variant="small" weight="700" numberOfLines={1} adjustsFontSizeToFit>
          {selectedSafe != null ? `${labels[selectedSafe]} · ${formatValue(values[selectedSafe])}` : ' '}
        </AppText>
      </View>
      <View style={{ width: '100%', height }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {width > 0 && count > 0 ? (
          <Svg width={width} height={height}>
            <Line
              x1={0}
              x2={width}
              y1={topPad + chartHeight}
              y2={topPad + chartHeight}
              stroke={colors.border}
              strokeWidth={1}
            />
            <Path d={areaPath} fill={color} fillOpacity={0.14} />
            <Path d={linePath} stroke={color} strokeWidth={2.5} fill="none" strokeLinejoin="round" strokeLinecap="round" />
            {selectedSafe != null ? (
              <>
                <Line
                  x1={xAt(selectedSafe)}
                  x2={xAt(selectedSafe)}
                  y1={topPad}
                  y2={topPad + chartHeight}
                  stroke={colors.border}
                  strokeWidth={1}
                  strokeDasharray="3 4"
                />
                <Circle
                  cx={xAt(selectedSafe)}
                  cy={yAt(values[selectedSafe])}
                  r={5.5}
                  fill={color}
                  stroke={colors.card}
                  strokeWidth={2}
                />
              </>
            ) : null}
            {values.map((value, index) => {
              const colWidth = width / Math.max(count, 1);
              return (
                <Rect
                  key={index}
                  x={index * colWidth}
                  y={0}
                  width={colWidth}
                  height={height}
                  fill={colors.text}
                  fillOpacity={0.001}
                  onPress={() => setSelected(index)}
                />
              );
            })}
            {labelIndexes.map((index) => (
              <SvgText
                key={index}
                x={Math.min(Math.max(xAt(index), 14), width - 14)}
                y={height - 5}
                fontSize={10}
                fill={colors.textFaint}
                textAnchor="middle"
              >
                {labels[index]}
              </SvgText>
            ))}
          </Svg>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    minHeight: 22,
    marginBottom: spacing.xs,
  },
});
