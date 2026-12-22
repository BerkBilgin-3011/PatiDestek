import React from "react";
import { Text, View } from "react-native";
import { Button, Card, Heading, LoadState, Row, Screen, Stat } from "../../components/ui";
import { apiRequest } from "../../services/api";
import { pointStatus, roleLabels, taskStatus } from "../../utils/labels";
import { useLoad } from "../../utils/useLoad";
import { createStyles, tones, useColors } from "../../theme";

type Bar = { key: string; label: string; value: number; color: string };

function Bars({ items }: { items: Bar[] }) {
  const styles = useStyles();
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <Card>
      {items.map((item) => (
        <View key={item.key} style={styles.bar} accessible accessibilityLabel={`${item.label}: ${item.value}`}>
          <View style={styles.barHeader}>
            <Text style={styles.label}>{item.label}</Text>
            <Text style={styles.value}>{item.value}</Text>
          </View>
          <View style={styles.track}>
            <View style={[styles.fill, { width: `${(item.value / max) * 100}%`, backgroundColor: item.color }]} />
          </View>
        </View>
      ))}
    </Card>
  );
}

const withStatus = (counts: Record<string, number>, labels: Record<string, { label: string; color: string }>): Bar[] =>
  Object.entries(counts).map(([key, value]) => ({ key, value, label: labels[key]?.label ?? key, color: labels[key]?.color ?? tones.gray }));

export default function StatsScreen() {
  const colors = useColors();
  const { data, loading, error, reload } = useLoad(() => apiRequest("/admin/analytics"), []);

  return (
    <Screen title="İstatistikler" subtitle="Uygulamanın şu anki durumu">
      <LoadState loading={loading && !data} error={error} onRetry={reload} />
      {data ? (
        <>
          <Row style={{ marginTop: 16 }}>
            <Stat value={data.users} label="Kullanıcı" />
            <Stat value={data.active_users} label="Aktif hesap" />
            <Stat value={data.completed_feedings} label="Toplam besleme" />
          </Row>
          <Row style={{ marginTop: 8 }}>
            <Stat value={data.feedings_last_7_days} label="Son 7 günde besleme" />
            <Stat value={data.open_reports} label="Açık şikâyet" />
            <Stat value={data.open_emergencies} label="Açık acil durum" />
          </Row>
          <Heading>Besleme Noktaları</Heading>
          <Bars items={withStatus(data.feeding_points_by_status, pointStatus)} />
          <Heading>Görevler</Heading>
          <Bars items={withStatus(data.tasks_by_status, taskStatus)} />
          <Heading>Kullanıcı Rolleri</Heading>
          <Bars items={Object.entries(data.users_by_role as Record<string, number>).map(([key, value]) => ({ key, value, label: roleLabels[key], color: colors.accent }))} />
          <Button label="Yenile" kind="secondary" onPress={reload} loading={loading} />
        </>
      ) : null}
    </Screen>
  );
}

const useStyles = createStyles((colors) => ({
  bar: { marginVertical: 7 },
  barHeader: { flexDirection: "row", justifyContent: "space-between", marginBottom: 5 },
  label: { color: colors.text, fontSize: 13 },
  value: { color: colors.text, fontSize: 13, fontWeight: "800" },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.backdrop, overflow: "hidden" },
  fill: { height: 8, borderRadius: 4 },
}));
