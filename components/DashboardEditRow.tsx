// components/DashboardEditRow.tsx
//
// One editable widget row in the dashboard's live edit mode. Owns three things
// the inline map used to do awkwardly:
//
//  1. A flex HEADER bar (grip handle on the left, remove/add/lock badge on the
//     right) instead of a badge floated absolutely over the card's corner. The
//     old absolute badge collided with the next widget's badge whenever a widget
//     rendered a very short body (its wrapper became shorter than the 28px badge)
//     — a flex header makes badge-over-badge overlap structurally impossible.
//
//  2. Long-press drag-to-reorder. The grip handle carries a Pan gesture
//     (activateAfterLongPress) that lifts THIS row and drives the shared
//     `draggingId`/`dragY` values; the parent reorders the list as the finger
//     crosses neighbours, and every OTHER row slides via LinearTransition. The
//     dragged row keeps `layout` OFF so its gesture transform and a layout
//     animation don't fight (a known Fabric/reanimated conflict).
//
//  3. The ghost dimming for hidden-widget previews.
//
// The re-basing trick (so the row stays glued under the finger after a swap
// changes its flow slot): translateY = dragY − restingY, recomputed every frame.
// dragY is `startRestingY + fingerDelta` (never recomputed from the new index),
// restingY is this row's CURRENT flow position (jumps on each swap), so the
// transform self-corrects with no explicit re-basing step.

import * as Haptics from 'expo-haptics';
import { GripVertical, Lock, Minus, Plus } from 'lucide-react-native';
import React, { useMemo } from 'react';
import { type LayoutChangeEvent, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  LinearTransition,
  runOnJS,
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { Pressable } from './Pressable';
import { translateUiString } from '../lib/i18n/translationStore';

export interface DashboardEditRowProps {
  id: string;
  /** Precomputed widget body (real card, or the ghost placeholder card). */
  content: React.ReactNode;
  /**
   * Shown when `content` mounts but paints nothing — a visible widget that
   * self-hides on no data (FirstWinsCard once every win is done,
   * ReviewTransactionsBtn at zero, a Pro tile a free viewer can't fetch).
   *
   * The parent cannot decide this up front: `renderDashboardWidget` hands back a
   * mounted ELEMENT, which is truthy even when the component's own render
   * returns null. So the row measures its body instead and swaps in this
   * placeholder at height 0, which is what stops edit mode showing a nameless
   * empty dashed box you can't identify or reorder with confidence.
   */
  fallback?: React.ReactNode;
  /** Hidden widget shown as a dimmed ghost preview. */
  isGhost: boolean;
  /** Ghost is Pro-gated and the viewer isn't Pro → badge is a paywall lock. */
  ghostLocked: boolean;
  /** Localized widget name, for a11y labels. */
  widgetName: string;
  /** LinearTransition on siblings; disabled under Reduce Motion. */
  animate: boolean;
  /** True when THIS row is the one being dragged (JS mirror of draggingId). */
  isActive: boolean;

  // ── Shared drag context (one instance, owned by the parent) ──
  draggingId: SharedValue<string | null>;
  dragY: SharedValue<number>;

  // ── Callbacks into the parent's reorder state machine ──
  onMeasure: (id: string, y: number, height: number) => void;
  onDragBegin: (id: string) => void;
  onDragMove: (id: string, centerY: number) => void;
  onDragEnd: () => void;
  onSettleDone: () => void;
  /** Toggle visibility (remove a visible widget / add back a ghost). */
  onToggleHidden: (id: string, hidden: boolean) => void;
  /** Tapped the lock on a Pro-gated ghost. */
  onLockedPress: () => void;
}

function DashboardEditRowInner({
  id,
  content,
  fallback,
  isGhost,
  ghostLocked,
  widgetName,
  animate,
  isActive,
  draggingId,
  dragY,
  onMeasure,
  onDragBegin,
  onDragMove,
  onDragEnd,
  onSettleDone,
  onToggleHidden,
  onLockedPress,
}: DashboardEditRowProps): React.ReactElement {
  // This row's current flow position + size. `restingY` mirrors the layout y so
  // the drag worklet can read it; `height` feeds finger→slot hit-testing.
  const restingY = useSharedValue(0);
  const height = useSharedValue(0);
  const startY = useSharedValue(0);
  const startAbsY = useSharedValue(0);
  // Whether the widget body painted nothing. Starts false so the worst case is
  // today's behaviour rather than a placeholder flashing over a real card.
  const [bodyEmpty, setBodyEmpty] = React.useState(false);

  function handleBodyLayout(e: LayoutChangeEvent) {
    // The body stays mounted underneath the placeholder (at its natural zero
    // height), so this keeps firing and the row recovers on its own the moment
    // the widget has something to show.
    setBodyEmpty(e.nativeEvent.layout.height === 0);
  }

  function handleLayout(e: LayoutChangeEvent) {
    const { y, height: h } = e.nativeEvent.layout;
    restingY.value = y;
    height.value = h;
    onMeasure(id, y, h);
  }

  const pan = useMemo(
    () =>
      Gesture.Pan()
        // Timing gate — a normal vertical scroll swipe never trips it, so the
        // ScrollView keeps scrolling until an intentional long-press starts a drag.
        .activateAfterLongPress(220)
        .onStart((e) => {
          'worklet';
          startY.value = restingY.value;
          dragY.value = restingY.value;
          startAbsY.value = e.absoluteY;
          draggingId.value = id;
          runOnJS(onDragBegin)(id);
        })
        .onUpdate((e) => {
          'worklet';
          // dragY = original slot + how far the finger has moved. NEVER recomputed
          // from the new index, so a swap doesn't perturb it (re-basing is implicit
          // in `translateY = dragY − restingY`, where restingY jumps on swap).
          dragY.value = startY.value + (e.absoluteY - startAbsY.value);
          runOnJS(onDragMove)(id, dragY.value + height.value / 2);
        })
        .onFinalize(() => {
          'worklet';
          if (draggingId.value !== id) return;
          runOnJS(onDragEnd)();
          // Settle the lifted row into its final flow slot, then release so the
          // sibling LinearTransition path takes over again.
          // Clear on BOTH completion and interruption (finished === false) so a
          // cancelled settle can't leave draggingId stuck — but only if this row
          // is still the active one (a new drag may have taken over mid-settle).
          dragY.value = withTiming(restingY.value, { duration: 160 }, () => {
            if (draggingId.value === id) {
              draggingId.value = null;
              runOnJS(onSettleDone)();
            }
          });
        }),
    [id, onDragBegin, onDragMove, onDragEnd, onSettleDone, draggingId, dragY, restingY, startY, startAbsY, height],
  );

  const liftStyle = useAnimatedStyle(() => {
    const active = draggingId.value === id;
    return {
      transform: [
        { translateY: active ? dragY.value - restingY.value : 0 },
        { scale: active ? 1.03 : 1 },
      ],
      zIndex: active ? 999 : 0,
      // Android stacks by elevation independently of zIndex on Fabric.
      elevation: active ? 12 : 0,
      opacity: active ? 0.97 : 1,
      shadowOpacity: active ? 0.35 : 0,
      shadowRadius: active ? 14 : 0,
    };
  });

  function handleBadgePress() {
    if (isGhost) {
      if (ghostLocked) {
        onLockedPress();
        return;
      }
      try { Haptics.selectionAsync().catch(() => {}); } catch {}
      onToggleHidden(id, false);
      return;
    }
    try { Haptics.selectionAsync().catch(() => {}); } catch {}
    onToggleHidden(id, true);
  }

  const badgeLabel = isGhost
    ? ghostLocked
      ? translateUiString('Unlock with Pro')
      : translateUiString('Add widget')
    : translateUiString('Remove widget');

  return (
    <Animated.View
      onLayout={handleLayout}
      // Never animate LAYOUT on the actively-dragged row — its gesture transform
      // and a LinearTransition would both write the native transform and fight.
      layout={animate && !isActive ? LinearTransition.duration(200) : undefined}
      style={[styles.wrap, liftStyle]}
    >
      <View style={styles.header}>
        <GestureDetector gesture={pan}>
          <View
            style={styles.gripHitbox}
            accessibilityRole="adjustable"
            accessibilityLabel={translateUiString('Drag to reorder {name}').replace('{name}', widgetName)}
          >
            <GripVertical size={18} color="#6B7280" strokeWidth={2} />
          </View>
        </GestureDetector>
        <View style={styles.headerSpacer} />
        <Pressable
          onPress={handleBadgePress}
          style={styles.badge}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={badgeLabel}
        >
          {isGhost ? (
            ghostLocked ? (
              <Lock size={14} color="#FBBF24" strokeWidth={2.5} />
            ) : (
              <Plus size={16} color="#10B981" strokeWidth={2.5} />
            )
          ) : (
            <Minus size={16} color="#EF4444" strokeWidth={2.5} />
          )}
        </Pressable>
      </View>

      {/* Widget body is inert while editing — a tap must never navigate away. */}
      <View pointerEvents="none" style={isGhost ? styles.ghostBody : undefined}>
        <View onLayout={handleBodyLayout}>{content}</View>
        {bodyEmpty ? fallback : null}
      </View>
    </Animated.View>
  );
}

export const DashboardEditRow = React.memo(DashboardEditRowInner);

const styles = StyleSheet.create({
  wrap: {
    position: 'relative',
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#374151',
    borderRadius: 16,
    paddingHorizontal: 6,
    paddingBottom: 6,
    marginBottom: 12,
    backgroundColor: '#111827',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 34,
    marginBottom: 4,
  },
  gripHitbox: {
    width: 40,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    marginStart: -4,
  },
  headerSpacer: {
    flex: 1,
  },
  badge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#1F2937',
    borderWidth: 1,
    borderColor: '#374151',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ghostBody: {
    opacity: 0.35,
  },
});
