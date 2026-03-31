import { Tabs } from 'expo-router';
import { LayoutDashboard, Lightbulb, Lock, MessageSquare, Target, User } from 'lucide-react-native';
import React from 'react';
import Header from '../../components/ui/Header';

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        header: () => <Header />,
        headerShown: true,
        tabBarStyle: {
          backgroundColor: '#111827',
          borderTopColor: '#1F2937',
        },
        tabBarActiveTintColor: '#10B981', // Emerald
        tabBarInactiveTintColor: '#666666',
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: 'Dashboard',
          tabBarIcon: ({ color }) => <LayoutDashboard size={24} color={color} />,
        }}
      />
      <Tabs.Screen
        name="goals"
        options={{
          title: 'Goals',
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
          title: 'Chat',
          tabBarIcon: ({ color }) => <MessageSquare size={24} color={color} />,
        }}
      />
      <Tabs.Screen
        name="spending"
        options={{
          title: 'Pots',
          tabBarIcon: ({ color }) => <Lock size={24} color={color} />,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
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
        name="simulator"
        options={{
          href: null, // Hidden from tab bar — accessible from Chat/Dashboard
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
