import * as Haptics from 'expo-haptics';
import { Tabs } from 'expo-router';
import { LayoutDashboard, MessageSquare, Target, User, Users } from 'lucide-react-native';
import React, { Profiler, type ProfilerOnRenderCallback } from 'react';
import Header from '../../components/ui/Header';
import { useTranslation } from '../../context/LanguageContext';
import { usePendingFriendRequestCount } from '../../hooks/usePendingFriendRequestCount';
import { useUnreadChatGroupCount } from '../../hooks/useUnreadChatGroupCount';
import { isRenderStormTripwireEnabled } from '../../lib/featureFlags';
import { reportRenderStormCommit } from '../../lib/renderStorm';

const renderHeader = () => <Header />;

// A tab tap has to acknowledge itself immediately. Even when the destination
// screen takes a moment to settle, the tick of feedback on press is what makes
// the switch feel responsive rather than dropped.
const screenListeners = {
  tabPress: () => {
    Haptics.selectionAsync().catch(() => {});
  },
};

// Entirely static (no component state feeds any of this) — hoisted to module
// scope like `screenListeners` above so <Tabs> gets a stable `screenOptions`
// reference instead of a fresh object literal every TabLayout render
// (dashboard-freeze fix 1e).
const screenOptions = {
  header: renderHeader,
  headerShown: true,
  tabBarStyle: {
    backgroundColor: '#111827',
    borderTopColor: '#1F2937',
  },
  tabBarActiveTintColor: '#10B981', // Emerald
  tabBarInactiveTintColor: '#666666',
};

// Phase 2 dashboard-freeze tripwire — module scope (stable reference, no
// component state involved) so it never itself causes a re-render. Forwards
// every commit to lib/renderStorm.ts's rolling-window detector.
const handleTabLayoutProfilerRender: ProfilerOnRenderCallback = (id, _phase, actualDuration, _baseDuration, _startTime, commitTime) => {
  reportRenderStormCommit(id, { id, actualDuration, commitTime });
};

export default function TabLayout() {
  const { count: pendingFriendRequests } = usePendingFriendRequestCount();
  const { count: unreadChatGroups } = useUnreadChatGroupCount();
  const { t } = useTranslation();
  const tabs = (
    <Tabs
      screenListeners={screenListeners}
      screenOptions={screenOptions}>
      <Tabs.Screen
        name="index"
        options={{
          title: t('tab_dashboard'),
          tabBarIcon: ({ color }) => <LayoutDashboard size={24} color={color} />,
        }}
      />
      <Tabs.Screen
        name="goals"
        options={{
          title: t('tab_goals'),
          tabBarIcon: ({ color }) => <Target size={24} color={color} />,
        }}
      />
      <Tabs.Screen
        name="calendar"
        options={{
          href: null, // Hidden from tab bar - accessible from Header icon
        }}
      />
      <Tabs.Screen
        name="chat"
        options={{
          title: t('tab_chat'),
          tabBarIcon: ({ color }) => <MessageSquare size={24} color={color} />,
          tabBarBadge: unreadChatGroups > 0 ? unreadChatGroups : undefined,
          tabBarBadgeStyle: {
            backgroundColor: '#10B981',
            color: '#0B0F19',
            fontWeight: '700',
            fontSize: 10,
            minWidth: 16,
            height: 16,
            lineHeight: 16,
            borderRadius: 8,
            paddingHorizontal: 4,
            // Sit on the top-right corner of the chat icon.
            transform: [{ translateX: 6 }, { translateY: 2 }],
          },
        }}
      />
      <Tabs.Screen
        name="spending"
        options={{
          href: null, // Pots moved out of the tab bar — accessible from Dashboard
        }}
      />
      <Tabs.Screen
        name="friends"
        options={{
          title: t('tab_friends'),
          tabBarIcon: ({ color }) => <Users size={24} color={color} />,
          tabBarBadge: pendingFriendRequests > 0 ? pendingFriendRequests : undefined,
          tabBarBadgeStyle: { backgroundColor: '#EF4444', color: '#FFFFFF', fontWeight: '700' },
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: t('tab_profile'),
          tabBarIcon: ({ color }) => <User size={24} color={color} />,
        }}
      />
      <Tabs.Screen
        name="import"
        options={{
          href: null, // Hidden from tab bar — accessible from Profile/Dashboard
        }}
      />
      <Tabs.Screen
        name="audit"
        options={{
          href: null, // Hide from tab bar - accessible from Dashboard
        }}
      />
      <Tabs.Screen
        name="two"
        options={{
          href: null, // Hidden — Planner functionality merged into Chat tab
        }}
      />
      <Tabs.Screen
        name="billing"
        options={{
          href: null, // Hide from tab bar — accessible from navigation
        }}
      />
    </Tabs>
  );

  // Zero overhead when the tripwire is off: no <Profiler> instrumentation is
  // mounted at all, `tabs` is returned as-is (dashboard-freeze fix Phase 2).
  return isRenderStormTripwireEnabled() ? (
    <Profiler id="tab-layout" onRender={handleTabLayoutProfilerRender}>
      {tabs}
    </Profiler>
  ) : tabs;
}
