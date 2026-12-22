import React from "react";
import { Text, View } from "react-native";
import type { EarnedBadge } from "../types";
import BadgeEmblem, { ROMAN, tierColor } from "./BadgeEmblem";
import { Muted } from "./ui";
import { createStyles } from "../theme";

export default function BadgeShowcase({ badges, emptyText }: { badges: EarnedBadge[]; emptyText: string }) {
  const styles = useStyles();
  if (!badges.length) return <Muted>{emptyText}</Muted>;
  return (
    <View style={styles.grid}>
      {badges.map((badge) => (
        <View key={badge.code} style={[styles.item, { borderColor: tierColor(badge.tier) }]} accessible accessibilityLabel={`${badge.title} ${ROMAN[badge.tier]} rozeti`}>
          <BadgeEmblem icon={badge.icon} tier={badge.tier} size={72} />
          <Text style={styles.title}>{badge.title}</Text>
        </View>
      ))}
    </View>
  );
}

const useStyles = createStyles((colors) => ({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  item: { width: 100, alignItems: "center", backgroundColor: colors.surface, borderRadius: 14, borderWidth: 1, borderColor: colors.border, paddingVertical: 12, paddingHorizontal: 6 },
  title: { fontSize: 12, fontWeight: "800", color: colors.text, textAlign: "center", marginTop: 8 },
}));
