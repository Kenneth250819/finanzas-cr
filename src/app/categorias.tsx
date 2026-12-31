import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useApp } from '@/context/AppProvider';
import { useQuery } from '@/hooks/useQuery';
import { createCategory, deleteCategory, listCategories, updateCategory } from '@/db/categories';
import type { Category } from '@/db/types';
import { CATEGORY_COLORS, CATEGORY_ICONS } from '@/constants/categories';
import {
  AppInput,
  AppModal,
  AppText,
  Button,
  Card,
  Icon,
  ScreenHeader,
  SegmentedControl,
  type IconName,
} from '@/components/ui';
import { errorMessage } from '@/utils/errors';
import { spacing } from '@/theme/theme';

export default function CategoriasScreen() {
  const { colors, refresh } = useApp();
  const [kind, setKind] = useState<'expense' | 'income'>('expense');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Category | null>(null);
  const [name, setName] = useState('');
  const [icon, setIcon] = useState<IconName>('pricetag');
  const [color, setColor] = useState(CATEGORY_COLORS[0]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const { data } = useQuery<Category[]>(async () => listCategories(), []);
  const visible = data.filter((c) => c.kind === kind);

  const openNew = () => {
    setEditing(null);
    setName('');
    setIcon('pricetag');
    setColor(CATEGORY_COLORS[visible.length % CATEGORY_COLORS.length]);
    setError(null);
    setModalOpen(true);
  };

  const openEdit = (category: Category) => {
    setEditing(category);
    setName(category.name);
    setIcon(category.icon as IconName);
    setColor(category.color);
    setError(null);
    setModalOpen(true);
  };

  const save = async () => {
    setError(null);
    if (!name.trim()) {
      setError('Escribe un nombre para la categoría.');
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        await updateCategory(editing.id, { name, icon, color });
      } else {
        await createCategory({ name, kind, icon, color });
      }
      refresh();
      setModalOpen(false);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const remove = (category: Category) => {
    Alert.alert(
      'Eliminar categoría',
      `¿Seguro que quieres eliminar "${category.name}"? Solo se puede eliminar si no tiene movimientos ni presupuestos.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteCategory(category.id);
              refresh();
            } catch (e) {
              Alert.alert('No se pudo eliminar', errorMessage(e));
            }
          },
        },
      ],
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader
        title="Categorías"
        subtitle="Personaliza cómo clasificas tus movimientos"
        back
        right={
          <Pressable onPress={openNew} accessibilityLabel="Nueva categoría" style={[styles.addButton, { backgroundColor: colors.primary }]}>
            <Icon name="add" size={24} color="#FFFFFF" />
          </Pressable>
        }
      />

      <View style={styles.switchWrap}>
        <SegmentedControl
          options={[
            { label: 'Gastos', value: 'expense', color: colors.expense },
            { label: 'Ingresos', value: 'income', color: colors.income },
          ]}
          value={kind}
          onChange={(value) => setKind(value as 'expense' | 'income')}
        />
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Card padded={false} style={{ paddingVertical: spacing.xs }}>
          {visible.map((category, index) => (
            <View
              key={category.id}
              style={[
                styles.row,
                index < visible.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
              ]}
            >
              <View style={[styles.iconWrap, { backgroundColor: category.color + '26' }]}>
                <Icon name={category.icon as IconName} size={18} color={category.color} />
              </View>
              <View style={styles.flex}>
                <AppText variant="body" weight="600" numberOfLines={1}>{category.name}</AppText>
                <AppText variant="caption" color={colors.textMuted}>
                  {category.is_custom ? 'Personalizada' : 'Predeterminada'}
                </AppText>
              </View>
              {category.is_custom ? (
                <>
                  <Pressable onPress={() => openEdit(category)} hitSlop={10} style={styles.action} accessibilityLabel="Editar categoría">
                    <Icon name="create-outline" size={19} color={colors.info} />
                  </Pressable>
                  <Pressable onPress={() => remove(category)} hitSlop={10} style={styles.action} accessibilityLabel="Eliminar categoría">
                    <Icon name="trash-outline" size={19} color={colors.expense} />
                  </Pressable>
                </>
              ) : (
                <Icon name="lock-closed-outline" size={16} color={colors.textFaint} />
              )}
            </View>
          ))}
        </Card>
        <AppText variant="caption" color={colors.textFaint} align="center">
          Las categorías predeterminadas no se pueden editar ni eliminar. Puedes crear tus propias categorías personalizadas.
        </AppText>
      </ScrollView>

      <AppModal
        visible={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Editar categoría' : kind === 'expense' ? 'Nueva categoría de gasto' : 'Nueva categoría de ingreso'}
        footer={<Button title={editing ? 'Guardar cambios' : 'Crear categoría'} onPress={save} loading={saving} icon="checkmark" />}
      >
        <AppInput
          label="Nombre"
          value={name}
          onChangeText={(text) => {
            setName(text);
            if (error) setError(null);
          }}
          placeholder="Ej. Mascotas"
          icon="pricetag-outline"
          error={error}
          maxLength={40}
        />
        <AppText variant="label" style={{ marginBottom: 8 }}>ICONO</AppText>
        <View style={styles.grid}>
          {CATEGORY_ICONS.map((item) => {
            const active = icon === item;
            return (
              <Pressable
                key={item}
                onPress={() => setIcon(item as IconName)}
                style={[
                  styles.iconOption,
                  { backgroundColor: active ? color : colors.cardAlt, borderColor: active ? color : colors.border },
                ]}
              >
                <Icon name={item as IconName} size={20} color={active ? '#FFFFFF' : colors.textMuted} />
              </Pressable>
            );
          })}
        </View>
        <AppText variant="label" style={{ marginTop: spacing.lg, marginBottom: 8 }}>COLOR</AppText>
        <View style={styles.grid}>
          {CATEGORY_COLORS.map((item) => {
            const active = color === item;
            return (
              <Pressable
                key={item}
                onPress={() => setColor(item)}
                style={[styles.colorOption, { backgroundColor: item, borderColor: active ? colors.text : 'transparent' }]}
              >
                {active ? <Icon name="checkmark" size={16} color="#FFFFFF" /> : null}
              </Pressable>
            );
          })}
        </View>
        <View style={{ height: spacing.md }} />
      </AppModal>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  addButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  switchWrap: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
  },
  content: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxl,
    gap: spacing.md,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
  },
  iconWrap: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  action: {
    padding: 4,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  iconOption: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  colorOption: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
