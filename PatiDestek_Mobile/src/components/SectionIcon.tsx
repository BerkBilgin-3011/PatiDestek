import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { paletteFor } from "../theme";
import type { RouteName } from "../types";

/** Kutu, bölümün sakin tonunu taşır; rengi simgenin kendisi verir. */
const icons: Partial<Record<RouteName, string>> = {
  home: "🏡",
  map: "📍",
  tasks: "🐾",
  createPoint: "🥣",
  emergency: "🚨",
  createTask: "📝",
  management: "🛡️",
  rewards: "🏆",
  notifications: "🔔",
  support: "💬",
  manageSupport: "💬",
  profile: "🧑",
  manageTasks: "📋",
  manageCampaigns: "📣",
  manageEmergencies: "🚨",
  users: "🙋",
  managePoints: "📍",
  reports: "⚠️",
  stats: "📊",
  permissions: "🔑",
};

export const sectionIcon = (route: RouteName) => icons[route] ?? "🐾";

export default function SectionIcon({ route, size = 48 }: { route: RouteName; size?: number }) {
  return (
    <View style={[styles.tile, { width: size, height: size, borderRadius: size * 0.32, backgroundColor: paletteFor(route).raised, borderColor: paletteFor(route).border }]}>
      <Text style={{ fontSize: size * 0.5, lineHeight: size * 0.66 }}>{sectionIcon(route)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({ tile: { alignItems: "center", justifyContent: "center", borderWidth: 1 } });
