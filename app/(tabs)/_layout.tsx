import * as Haptics from 'expo-haptics';
import { Tabs } from 'expo-router';
import { LayoutDashboard, MessageSquare, Target, User } from 'lucide-react-native';
import React, { useEffect } from 'react';
import Header from '../../components/ui/Header';
import { StashDockTabBar } from '../../components/StashDockTabBar';
import { useAuth } from '../../context/AuthContext';
import { useTranslation } from '../../context/LanguageContext';
import { usePendingFriendRequestCount } from '../../hooks/usePendingFriendRequestCount';
import { useUnreadChatGroupCount } from '../../hooks/useUnreadChatGroupCount';
import { useStashProDaily } from '../../hooks/useStashProDaily';
import { HOME_WIDE_MIN_WIDTH, useWideLayout } from '../../hooks/useWideLayout';
import { primeScreenSeeds } from '../../lib/screenSeeds';

const renderHeader = () => <Header />;
// Floating dock with Stash Bot in the middle (components/StashDockTabBar.tsx).
const renderTabBar = (props: Parameters<typeof StashDockTabBar>[0]) => <StashDockTabBar {...props} />;

// A tab tap has to acknowledge itself immediately. Even when the destination
// screen takes a moment to settle, the tick of feedback on press is what makes
// the switch feel responsive rather than dropped.
const screenListeners = {
  tabPress: () => {
    Haptics.selectionAsync().catch(() => {});
  },
};

export default function TabLayout() {
  const { user } = useAuth();
  const userId = user?.id;
  // Before any tab but Home has mounted: each opens on what it last showed.
  useEffect(() => { if (userId) primeScreenSeeds(userId); }, [userId]);
  const { count: pendingFriendRequests } = usePendingFriendRequestCount();
  const { count: unreadChatGroups } = useUnreadChatGroupCount();
  useStashProDaily(); // Pro: Stash Bot's +5 for opening the app today
  const { t } = useTranslation();
  // Unfolded foldable or iPad: the dock becomes a rail down the right edge, beside the screen rather than over it.
  const wide = useWideLayout(HOME_WIDE_MIN_WIDTH);
  return (
    <Tabs
      screenListeners={screenListeners}
      tabBar={renderTabBar}
      screenOptions={{
        header: renderHeader,
        headerShown: true,
        tabBarPosition: wide ? 'right' : 'bottom',
      }}>
      <Tabs.Screen
        name="index"
        options={{
          // Captured as attr__testID on the tab tap (PostHog autocapture).
          tabBarButtonTestID: 'tab.home',
          title: t('tab_dashboard'),
          tabBarIcon: ({ color }) => <LayoutDashboard size={24} color={color} />,
        }}
      />
      <Tabs.Screen
        name="goals"
        options={{
          // Captured as attr__testID on the tab tap (PostHog autocapture).
          tabBarButtonTestID: 'tab.goals',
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
          // Captured as attr__testID on the tab tap (PostHog autocapture).
          tabBarButtonTestID: 'tab.chat',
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
          href: null, // Hidden from tab bar — accessible from Profile's Friends row
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          // Captured as attr__testID on the tab tap (PostHog autocapture).
          tabBarButtonTestID: 'tab.profile',
          title: t('tab_profile'),
          tabBarIcon: ({ color }) => <User size={24} color={color} />,
          tabBarBadge: pendingFriendRequests > 0 ? pendingFriendRequests : undefined,
          tabBarBadgeStyle: { backgroundColor: '#EF4444', color: '#FFFFFF', fontWeight: '700' },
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
}
