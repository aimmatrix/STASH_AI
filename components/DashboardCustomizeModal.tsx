// components/DashboardCustomizeModal.tsx
// Full-screen modal that lets the user reorder, show/hide, and pin dashboard widgets.
// Design mirrors AddCashModal / the existing dark app palette.

import * as Haptics from 'expo-haptics';
import {
  ArrowUpToLine,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Lock,
  X,
} from 'lucide-react-native';
import React, { type ReactElement } from 'react';
import { Alert, Modal, ScrollView, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { useProStatus } from '../context/ProStatusContext';
import type { UseDashboardLayout } from '../hooks/useDashboardLayout';
import { getWidgetMeta, PINNED_WIDGET_IDS } from '../lib/dashboardWidgets';
import type { DashboardWidgetId } from '../lib/dashboardWidgets';
import { translateUiString } from '../lib/i18n/translationStore';
import { setSafeToSpendColor, useSafeToSpendColor } from '../lib/safeToSpendColor';
import { SafeToSpendColorPicker } from './SafeToSpendColorPicker';

export interface DashboardCustomizeModalProps {
  visible: boolean;
  onClose: () => void;
  // The SAME layout instance the dashboard renders from, so edits reflect live.
  layout: UseDashboardLayout;
}

export function DashboardCustomizeModal({
  visible,
  onClose,
  layout,
}: DashboardCustomizeModalProps): ReactElement {
  const { viewerIsPro, proStatusLoading, openPaywall } = useProStatus();
  const safeToSpendColor = useSafeToSpendColor();

  function handleSafeToSpendColor(hex: string | null) {
    try { Haptics.selectionAsync().catch(() => {}); } catch {}
    void setSafeToSpendColor(hex);
  }

  function handleToggle(id: DashboardWidgetId) {
    try { Haptics.selectionAsync().catch(() => {}); } catch {}
    layout.toggle(id);
  }

  function handleMove(id: DashboardWidgetId, direction: 'up' | 'down') {
    try { Haptics.selectionAsync().catch(() => {}); } catch {}
    layout.move(id, direction);
  }

  function handleMoveToTop(id: DashboardWidgetId) {
    try { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}); } catch {}
    layout.moveToTop(id);
  }

  function handleReset() {
    Alert.alert(
      translateUiString('Reset layout'),
      translateUiString('Restore the default widget order and visibility?'),
      [
        { text: translateUiString('Cancel'), style: 'cancel' },
        {
          text: translateUiString('Reset'),
          style: 'destructive',
          onPress: () => {
            try { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {}); } catch {}
            layout.reset();
          },
        },
      ],
    );
  }

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <View style={styles.container}>
        {/* ── Header ── */}
        <View style={styles.header}>
          <View style={styles.headerText}>
            <Text style={styles.title}>
              {translateUiString('Customize dashboard')}
            </Text>
            <Text style={styles.subtitle}>
              {translateUiString('Show only what matters. Hide, reorder, or pin to the top.')}
            </Text>
          </View>
          <Pressable
            onPress={onClose}
            hitSlop={20}
            style={styles.closeBtn}
            accessibilityLabel={translateUiString('Close')}
            accessibilityRole="button"
          >
            <X size={22} color="#9CA3AF" />
          </Pressable>
        </View>

        {/* ── Widget list ── */}
        <ScrollView
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* Hero colour — device-local, swaps only the healthy emerald
              (lib/safeToSpendColor.ts). Sits first because the Customize
              button lives on the hero itself. */}
          <View style={[styles.groupHeader, styles.groupHeaderFirst]}>
            <Text style={styles.groupHeaderTitle}>
              {translateUiString('Safe-to-spend colour')}
            </Text>
            <Text style={styles.groupHeaderHint}>
              {translateUiString('Pick the colour of your daily figure. It still turns amber and red when you’re running low.')}
            </Text>
          </View>
          <SafeToSpendColorPicker value={safeToSpendColor} onChange={handleSafeToSpendColor} />
          <View style={styles.groupHeader}>
            <Text style={styles.groupHeaderTitle}>
              {translateUiString('Widgets')}
            </Text>
          </View>

          {/* Ordered stack, then the pinned group. `position` is null for a
              pinned widget — it lives at a fixed spot on the dashboard, so it
              gets the eye toggle and no move controls (see `pinnedSection` in
              lib/dashboardWidgets.ts). */}
          {renderRows(layout.order.map((id, index) => ({ id, index })))}

          {PINNED_WIDGET_IDS.length > 0 && (
            <>
              <View style={styles.groupHeader}>
                <Text style={styles.groupHeaderTitle}>
                  {translateUiString('Fixed on the dashboard')}
                </Text>
                <Text style={styles.groupHeaderHint}>
                  {translateUiString('These sit in their own spot and never move. Hide what you don’t use.')}
                </Text>
              </View>
              {renderRows(PINNED_WIDGET_IDS.map((id) => ({ id, index: null })))}
            </>
          )}

          {/* ── Divider + Reset ── */}
          <View style={styles.divider} />
          <Pressable
            onPress={handleReset}
            style={styles.resetBtn}
            accessibilityLabel={translateUiString('Reset dashboard to default')}
            accessibilityRole="button"
          >
            <Text style={styles.resetBtnText}>
              {translateUiString('Reset to default')}
            </Text>
          </Pressable>
        </ScrollView>
      </View>
    </Modal>
  );

  function renderRows(entries: { id: DashboardWidgetId; index: number | null }[]) {
    return entries.map(({ id, index }) => {
            const meta = getWidgetMeta(id);
            if (!meta) return null;

            const Icon = meta.icon;
            const isHidden = layout.isHidden(id);
            const pinned = index === null;
            const isFirst = index === 0;
            const isLast = index === layout.order.length - 1;
            // Only a RESOLVED non-Pro gets the PRO pill — viewerIsPro reads
            // `false` while entitlement is still loading.
            const showProPill = Boolean(meta.proFeature) && !viewerIsPro && !proStatusLoading;
            // Localized widget name, reused for the title + every a11y label below.
            // a11y labels use templated catalog keys ("{name}") so they translate
            // (a `Pin ${title}` literal would never match a translation key).
            const widgetName = translateUiString(meta.title);

            return (
              <View
                key={id}
                style={[styles.row, isHidden && styles.rowDimmed]}
              >
                {/* Icon */}
                <View style={styles.iconWrap}>
                  <Icon
                    size={20}
                    color={isHidden ? '#4B5563' : '#10B981'}
                    strokeWidth={1.8}
                  />
                </View>

                {/* Title + description */}
                <View style={styles.rowText}>
                  <View style={styles.titleRow}>
                    <Text
                      style={[
                        styles.widgetTitle,
                        isHidden && styles.textDimmed,
                      ]}
                      numberOfLines={1}
                    >
                      {widgetName}
                    </Text>
                    {showProPill && (
                      <View style={styles.proPill}>
                        <Text style={styles.proPillText}>PRO</Text>
                      </View>
                    )}
                  </View>
                  <Text
                    style={[styles.widgetDesc, isHidden && styles.textDimmed]}
                    numberOfLines={2}
                  >
                    {translateUiString(meta.description)}
                  </Text>
                </View>

                {/* Controls */}
                <View style={styles.controls}>
                  {/* Move controls — ordered widgets only. A pinned widget has
                      no position to move, so it gets the eye toggle alone. */}
                  {!pinned && (
                  <>
                  {/* Pin to top */}
                  <Pressable
                    onPress={() => handleMoveToTop(id)}
                    style={[styles.controlBtn, isFirst && styles.controlBtnDisabled]}
                    disabled={isFirst}
                    accessibilityLabel={translateUiString('Pin {name} to top').replace('{name}', widgetName)}
                    accessibilityRole="button"
                  >
                    <ArrowUpToLine
                      size={15}
                      color={isFirst ? '#374151' : '#6B7280'}
                      strokeWidth={2}
                    />
                  </Pressable>

                  {/* Move up */}
                  <Pressable
                    onPress={() => handleMove(id, 'up')}
                    style={[styles.controlBtn, isFirst && styles.controlBtnDisabled]}
                    disabled={isFirst}
                    accessibilityLabel={translateUiString('Move {name} up').replace('{name}', widgetName)}
                    accessibilityRole="button"
                  >
                    <ChevronUp
                      size={18}
                      color={isFirst ? '#374151' : '#6B7280'}
                      strokeWidth={2}
                    />
                  </Pressable>

                  {/* Move down */}
                  <Pressable
                    onPress={() => handleMove(id, 'down')}
                    style={[styles.controlBtn, isLast && styles.controlBtnDisabled]}
                    disabled={isLast}
                    accessibilityLabel={translateUiString('Move {name} down').replace('{name}', widgetName)}
                    accessibilityRole="button"
                  >
                    <ChevronDown
                      size={18}
                      color={isLast ? '#374151' : '#6B7280'}
                      strokeWidth={2}
                    />
                  </Pressable>
                  </>
                  )}

                  {/* Eye toggle — or a paywall lock for Pro-gated widgets a free user can't show */}
                  {showProPill ? (
                    <Pressable
                      onPress={() => meta.proFeature && openPaywall(meta.proFeature)}
                      style={styles.controlBtn}
                      accessibilityLabel={translateUiString('Unlock with Pro')}
                      accessibilityRole="button"
                    >
                      <Lock size={17} color="#FBBF24" strokeWidth={2} />
                    </Pressable>
                  ) : (
                    <Pressable
                      onPress={() => handleToggle(id)}
                      style={styles.controlBtn}
                      accessibilityLabel={
                        isHidden
                          ? translateUiString('Show {name}').replace('{name}', widgetName)
                          : translateUiString('Hide {name}').replace('{name}', widgetName)
                      }
                      accessibilityRole="button"
                    >
                      {isHidden ? (
                        <EyeOff size={18} color="#4B5563" strokeWidth={2} />
                      ) : (
                        <Eye size={18} color="#10B981" strokeWidth={2} />
                      )}
                    </Pressable>
                  )}
                </View>
              </View>
            );
    });
  }
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#111827',
  },

  /* ── Header ── */
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#1F2937',
  },
  headerText: {
    flex: 1,
    marginRight: 12,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: '#FFFFFF',
    fontFamily: 'Inter_700Bold',
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 13,
    color: '#9CA3AF',
    fontFamily: 'Inter_400Regular',
    lineHeight: 18,
  },
  closeBtn: {
    marginTop: 2,
    padding: 4,
  },

  /* ── List ── */
  listContent: {
    paddingTop: 8,
    paddingBottom: 40,
  },

  /* ── Pinned group header ── */
  groupHeader: {
    paddingHorizontal: 16,
    paddingTop: 22,
    paddingBottom: 10,
  },
  groupHeaderFirst: {
    paddingTop: 4,
  },
  groupHeaderTitle: {
    fontSize: 12,
    color: '#9CA3AF',
    fontFamily: 'Inter_700Bold',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    marginBottom: 3,
  },
  groupHeaderHint: {
    fontSize: 11.5,
    color: '#6B7280',
    fontFamily: 'Inter_400Regular',
    lineHeight: 16,
  },

  /* ── Widget row ── */
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#1F2937',
    backgroundColor: '#111827',
  },
  rowDimmed: {
    opacity: 0.45,
  },

  /* Icon */
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#1F2937',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
    flexShrink: 0,
  },

  /* Text block */
  rowText: {
    flex: 1,
    marginRight: 8,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 2,
  },
  widgetTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
    fontFamily: 'Inter_600SemiBold',
    flexShrink: 1,
  },
  widgetDesc: {
    fontSize: 12,
    color: '#6B7280',
    fontFamily: 'Inter_400Regular',
    lineHeight: 16,
  },
  textDimmed: {
    color: '#4B5563',
  },

  /* PRO pill */
  proPill: {
    backgroundColor: '#FBBF2420',
    borderWidth: 1,
    borderColor: '#FBBF2455',
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 1,
    flexShrink: 0,
  },
  proPillText: {
    fontSize: 9,
    fontWeight: '700',
    color: '#FBBF24',
    fontFamily: 'Inter_700Bold',
    letterSpacing: 0,
  },

  /* Controls */
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    flexShrink: 0,
  },
  controlBtn: {
    padding: 7,
    borderRadius: 8,
  },
  controlBtnDisabled: {
    opacity: 0.3,
  },

  /* Reset section */
  divider: {
    height: 1,
    backgroundColor: '#1F2937',
    marginTop: 12,
    marginHorizontal: 16,
  },
  resetBtn: {
    marginHorizontal: 16,
    marginTop: 16,
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#374151',
    alignItems: 'center',
    backgroundColor: '#1F2937',
  },
  resetBtnText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#EF4444',
    fontFamily: 'Inter_600SemiBold',
  },
});
