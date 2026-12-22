import React, { useState } from "react";
import { Text, View } from "react-native";
import { Button, Card, LoadState, Message, Muted, Screen } from "../components/ui";
import { apiRequest } from "../services/api";
import type { Navigate, RouteName } from "../types";
import { timeAgo } from "../utils/labels";
import { useLoad } from "../utils/useLoad";
import { createStyles } from "../theme";

type Item = {
  id: number; title: string; message: string; kind: string; is_read: boolean;
  link_type: string | null; link_id: number | null; created_at: string;
};

const routes: Record<string, RouteName> = {
  task: "tasks", review: "manageTasks", campaign: "campaign", emergency: "emergencyDetail", point: "map",
  rewards: "rewards", profile: "profile", support: "support", support_admin: "manageSupport",
  // Eski bildirimlerde bağlantı yoktur, türüne göre açılır.
  reward: "rewards", level: "profile",
};
const needsId = ["campaign", "emergencyDetail", "map"];

export default function NotificationsScreen({ navigate, onRead }: { navigate: Navigate; onRead: () => void }) {
  const styles = useStyles();
  const { data, loading, error, reload } = useLoad<Item[]>(() => apiRequest("/notifications"), []);
  const [failure, setFailure] = useState("");
  const unread = data?.filter((n) => !n.is_read).length ?? 0;

  const open = (item: Item) => {
    if (!item.is_read) apiRequest(`/notifications/${item.id}/read`, "POST").then(onRead).catch(() => {});
    let route = routes[item.link_type ?? item.kind];
    if (item.kind === "emergency" && !item.link_id) route = "emergency";
    if (route && (item.link_id || !needsId.includes(route))) {
      navigate(route, item.link_id && (needsId.includes(route) || route === "support") ? { id: item.link_id } : undefined);
    } else {
      reload();
    }
  };

  const readAll = async () => {
    setFailure("");
    try {
      await apiRequest("/notifications/read-all", "POST");
      onRead();
      reload();
    } catch (e: any) {
      setFailure(e?.message || "İşlem tamamlanamadı.");
    }
  };

  return (
    <Screen title="Bildirimler 🔔" subtitle={data ? (unread ? `${unread} okunmamış bildirimin var.` : "Tüm bildirimleri okudun.") : undefined}>
      {unread ? <Button label="Tümünü Okundu Yap" kind="secondary" onPress={readAll} /> : null}
      <Message text={failure} kind="error" />
      <LoadState loading={loading && !data} error={error} onRetry={reload} empty={data?.length === 0 && "Henüz bildirimin yok."} />
      {data?.map((n) => (
        <Card key={n.id} onPress={() => open(n)} style={!n.is_read && styles.unread}>
          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.title, n.is_read && styles.read]}>{n.title}</Text>
              <Text style={styles.message}>{n.message}</Text>
              <Muted>{timeAgo(n.created_at)}</Muted>
            </View>
            {!n.is_read ? <View style={styles.dot} accessibilityLabel="Okunmadı" /> : null}
          </View>
        </Card>
      ))}
    </Screen>
  );
}

const useStyles = createStyles((colors) => ({
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  unread: { borderColor: colors.accent, backgroundColor: colors.raised },
  title: { fontSize: 15, fontWeight: "900", color: colors.text },
  read: { fontWeight: "700", color: colors.muted },
  message: { fontSize: 14, color: colors.text, marginTop: 4, lineHeight: 20 },
  dot: { width: 11, height: 11, borderRadius: 6, backgroundColor: colors.accent },
}));
