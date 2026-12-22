import React, { useState } from "react";
import { Modal, Pressable, ScrollView, Text, useWindowDimensions, View } from "react-native";
import Avatar from "../components/Avatar";
import BadgeEmblem, { ROMAN, tierColor } from "../components/BadgeEmblem";
import { Button, LoadState } from "../components/ui";
import { apiRequest } from "../services/api";
import { formatDate } from "../utils/labels";
import { useLoad } from "../utils/useLoad";
import { createStyles, useColors } from "../theme";

type Achievement = {
  key: string; category: string; title: string; icon: string; description: string; tier: number;
  progress: number; target: number; reward: number; completed: boolean;
  tiers: { tier: number; target: number; stars: number; earned_at: string | null }[];
};
type Overview = {
  stars: number; max_stars: number; badge_count: number; badge_total: number; position: number; players: number;
  rank: { name: string; level: number; min_stars: number; next_name: string | null; next_stars: number | null };
  categories: { key: string; title: string }[];
  achievements: Achievement[];
};
type Leader = { rank: number; user_id: number; full_name: string; avatar: string; stars: number; title: string; is_me: boolean };

const ALL = "all";
const LEADERS = "leaders";

function Progress({ value, max, color }: { value: number; max: number; color?: string }) {
  const colors = useColors();
  const styles = useStyles();
  return (
    <View style={styles.track}>
      <View style={[styles.fill, { width: `${Math.min(100, (value / Math.max(1, max)) * 100)}%`, backgroundColor: color ?? colors.accent }]} />
    </View>
  );
}

export default function RewardsScreen() {
  const colors = useColors();
  const styles = useStyles();
  const { width } = useWindowDimensions();
  const { data, loading, error, reload } = useLoad<Overview>(() => apiRequest("/achievements"), []);
  const [tab, setTab] = useState(ALL);
  const [open, setOpen] = useState<Achievement | null>(null);
  const [visible, setVisible] = useState(false);

  if (!data) {
    return <View style={styles.loading}><LoadState loading={loading} error={error} onRetry={reload} /></View>;
  }

  const { rank } = data;
  const items = data.achievements.filter((a) => tab === ALL || a.category === tab);
  const columns = Math.min(width, 760) >= 620 ? 4 : Math.min(width, 760) >= 460 ? 3 : 2;

  return (
    <View style={styles.screen}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabs} contentContainerStyle={styles.tabsContent}>
        {[{ key: ALL, title: "Tümü" }, ...data.categories, { key: LEADERS, title: "Sıralama" }].map((c) => (
          <Pressable key={c.key} onPress={() => setTab(c.key)} accessibilityRole="button" accessibilityState={{ selected: tab === c.key }}
            style={[styles.tab, tab === c.key && styles.tabActive]}>
            <Text style={[styles.tabText, tab === c.key && styles.tabTextActive]}>{c.title}</Text>
          </Pressable>
        ))}
      </ScrollView>

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.rankBar}>
          <BadgeEmblem icon="🐾" tier={rank.level} size={78} />
          <View style={{ flex: 1 }}>
            <Text style={styles.rankName}>{rank.name}</Text>
            <Text style={styles.rankInfo}>{data.players} kişi arasında {data.position}. sıra · {data.badge_count}/{data.badge_total} rozet</Text>
            <View style={styles.starRow}>
              <Text style={styles.stars}>⭐ {data.stars}{rank.next_stars ? ` / ${rank.next_stars}` : ""}</Text>
              <Text style={styles.rankInfo}>{rank.next_name ? `Sonraki: ${rank.next_name}` : "En yüksek rütbe"}</Text>
            </View>
            <Progress value={rank.next_stars ? data.stars - rank.min_stars : 1} max={rank.next_stars ? rank.next_stars - rank.min_stars : 1} />
          </View>
        </View>

        {tab === LEADERS ? <Leaders /> : (
          <View style={styles.grid}>
            {items.map((a) => (
              <Pressable key={a.key} onPress={() => { setOpen(a); setVisible(true); }} accessibilityRole="button"
                accessibilityLabel={`${a.title}, kademe ${a.tier}, ${a.completed ? "tamamlandı" : `${a.progress} / ${a.target}`}`}
                style={({ pressed }) => [styles.card, { width: `${100 / columns - 2}%`, borderColor: a.tier ? tierColor(a.tier) : colors.border }, pressed && { opacity: 0.8 }]}>
                <BadgeEmblem icon={a.icon} tier={a.tier} />
                <Text style={styles.cardTitle}>{a.title}{a.tier ? ` ${ROMAN[a.tier]}` : ""}</Text>
                <Text style={styles.cardDesc} numberOfLines={2}>{a.description}</Text>
                <Progress value={a.progress} max={a.target} color={a.tier ? tierColor(a.tier) : colors.accent} />
                <View style={styles.cardFooter}>
                  <Text style={styles.count}>{a.completed ? "Tamamlandı" : `${Math.min(a.progress, a.target)}/${a.target}`}</Text>
                  {a.completed ? null : <Text style={styles.reward}>⭐ {a.reward}</Text>}
                </View>
              </Pressable>
            ))}
          </View>
        )}
      </ScrollView>

      <Modal visible={visible} transparent animationType="fade" onRequestClose={() => setVisible(false)}>
        <View style={styles.overlay}>
          <View style={styles.dialog}>
            {open ? (
              <ScrollView contentContainerStyle={{ alignItems: "center" }}>
                <BadgeEmblem icon={open.icon} tier={open.tier} size={112} />
                <Text style={styles.dialogTitle}>{open.title}</Text>
                <Text style={styles.cardDesc}>{open.description} · şu an {open.progress}</Text>
                {open.tiers.map((t) => (
                  <View key={t.tier} style={styles.tierRow}>
                    <Text style={[styles.tierName, { color: tierColor(t.earned_at ? t.tier : 0) }]}>{ROMAN[t.tier]}</Text>
                    <Text style={styles.tierText}>{t.target} kez{t.earned_at ? ` · ${formatDate(t.earned_at)}` : ""}</Text>
                    <Text style={styles.reward}>{t.earned_at ? "✓" : ""} ⭐ {t.stars}</Text>
                  </View>
                ))}
              </ScrollView>
            ) : null}
            <Button label="Kapat" kind="secondary" onPress={() => setVisible(false)} />
          </View>
        </View>
      </Modal>
    </View>
  );
}

function Leaders() {
  const styles = useStyles();
  const { data, loading, error, reload } = useLoad<Leader[]>(() => apiRequest("/leaderboard?limit=20"), []);
  return (
    <View style={{ marginTop: 14 }}>
      <LoadState loading={loading && !data} error={error} onRetry={reload} />
      {data?.map((row) => (
        <View key={row.user_id} style={[styles.leader, row.is_me && styles.leaderMe]}>
          <Text style={styles.leaderRank}>{["🥇", "🥈", "🥉"][row.rank - 1] ?? row.rank}</Text>
          <Avatar name={row.avatar} size={42} />
          <View style={{ flex: 1 }}>
            <Text style={styles.leaderName}>{row.full_name}{row.is_me ? " (sen)" : ""}</Text>
            <Text style={styles.rankInfo}>{row.title}</Text>
          </View>
          <Text style={styles.stars}>⭐ {row.stars}</Text>
        </View>
      ))}
    </View>
  );
}

const useStyles = createStyles((colors) => ({
  loading: { flex: 1, padding: 18, justifyContent: "center" },
  screen: { flex: 1, backgroundColor: colors.background },
  tabs: { flexGrow: 0, flexShrink: 0, minHeight: 51, backgroundColor: colors.bar },
  tabsContent: { paddingHorizontal: 8 },
  tab: { paddingHorizontal: 16, minHeight: 48, justifyContent: "center", borderBottomWidth: 3, borderBottomColor: "transparent" },
  tabActive: { borderBottomColor: colors.accent, backgroundColor: colors.surface },
  tabText: { color: colors.muted, fontWeight: "700", fontSize: 14 },
  tabTextActive: { color: colors.text },
  content: { padding: 14, paddingBottom: 30 },
  rankBar: { flexDirection: "row", alignItems: "center", gap: 14, backgroundColor: colors.raised, borderRadius: 18, borderWidth: 1, borderColor: colors.border, padding: 14 },
  rankName: { color: colors.text, fontSize: 21, fontWeight: "900" },
  rankInfo: { color: colors.muted, fontSize: 12, marginTop: 3 },
  starRow: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", columnGap: 10, marginTop: 8 },
  stars: { color: colors.accentText, fontWeight: "900", fontSize: 15 },
  track: { height: 7, borderRadius: 4, backgroundColor: colors.backdrop, overflow: "hidden", marginTop: 8, width: "100%" },
  fill: { height: 7, borderRadius: 4 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 14, justifyContent: "center" },
  card: { alignItems: "center", backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1.5, paddingVertical: 14, paddingHorizontal: 10 },
  cardTitle: { color: colors.text, fontWeight: "800", fontSize: 14, textAlign: "center", marginTop: 10 },
  cardDesc: { color: colors.muted, fontSize: 12, lineHeight: 17, textAlign: "center", marginTop: 4, minHeight: 34 },
  cardFooter: { flexDirection: "row", justifyContent: "space-between", width: "100%", marginTop: 8 },
  count: { color: colors.text, fontSize: 12, fontWeight: "800" },
  reward: { color: colors.accentText, fontSize: 12, fontWeight: "800" },
  overlay: { flex: 1, backgroundColor: colors.overlay, justifyContent: "center", padding: 20 },
  dialog: { backgroundColor: colors.background, borderRadius: 20, borderWidth: 1, borderColor: colors.border, padding: 20, width: "100%", maxWidth: 420, maxHeight: "88%", alignSelf: "center" },
  dialogTitle: { color: colors.text, fontSize: 20, fontWeight: "900", marginTop: 12 },
  tierRow: { flexDirection: "row", alignItems: "center", width: "100%", paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.border },
  tierName: { width: 40, fontWeight: "900", fontSize: 15 },
  tierText: { flex: 1, color: colors.text, fontSize: 13 },
  leader: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: colors.surface, borderRadius: 14, padding: 13, marginBottom: 8, borderWidth: 1, borderColor: colors.border },
  leaderMe: { borderColor: colors.accent },
  leaderRank: { color: colors.text, fontWeight: "900", fontSize: 18, width: 34, textAlign: "center" },
  leaderName: { color: colors.text, fontWeight: "800", fontSize: 14 },
}));
