import React from "react";
import { Text, View } from "react-native";
import SectionIcon from "../../components/SectionIcon";
import { Card, Message, Screen } from "../../components/ui";
import type { Navigate, Permissions, Role, RouteName } from "../../types";
import { createStyles, paletteFor } from "../../theme";

export default function ManagementScreen({ role, permissions, navigate }: {
  role: Role; permissions: Permissions; navigate: Navigate;
}) {
  const styles = useStyles();
  const isAdmin = role === "admin" || role === "super_admin";
  const items = ([
    [permissions.can_assign_tasks || permissions.can_review_tasks, "manageTasks", "Görevler", "Görev ata, teslim edilenleri incele"],
    [isAdmin, "manageCampaigns", "Yayınlanan Görevler", "Herkese görev yayınla ve bildirim gönder"],
    [permissions.can_review_reports, "manageEmergencies", "Acil Çağrılar", permissions.can_assign_tasks ? "Çağrıları izle, gönüllü ata, sonuçlandır" : "Çağrıları izle ve sonuçlandır"],
    [permissions.can_view_users, "users", "Kullanıcılar", role === "super_admin" ? "Hesapları, rolleri ve seviyeleri yönet"
      : permissions.can_manage_users || permissions.can_manage_levels ? "Kayıtlı hesapları gör ve yönet" : "Kayıtlı hesapları gör"],
    [permissions.can_manage_feeding_points, "managePoints", "Besleme Noktaları", "Noktaları gizle, geri aç veya boşa çıkar"],
    [permissions.can_review_reports, "reports", "Şikâyetler", "Kullanıcı bildirimlerini sonuçlandır"],
    [permissions.can_review_reports, "manageSupport", "Destek Mesajları", "Kullanıcıların ekibe yazdıklarını yanıtla"],
    [isAdmin, "stats", "İstatistikler", "Uygulamanın genel durumu"],
    [role === "super_admin", "permissions", "Moderatör Yetkileri", "Moderatörlerin izinlerini belirle"],
  ] as [boolean, RouteName, string, string][]).filter(([allowed]) => allowed);

  return (
    <Screen title="Yönetim" subtitle="Yetkili olduğun işlemler">
      {items.length === 0 ? <Message text="Henüz sana verilmiş bir yönetim izni yok." /> : null}
      {items.map(([, route, title, desc]) => (
        <Card key={route} style={{ backgroundColor: paletteFor(route).surface, borderColor: paletteFor(route).border }} onPress={() => navigate(route)}>
          <View style={styles.row}>
            <SectionIcon route={route} />
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>{title}</Text>
              <Text style={[styles.desc, { color: paletteFor(route).muted }]}>{desc}</Text>
            </View>
            <Text style={[styles.arrow, { color: paletteFor(route).accentText }]}>›</Text>
          </View>
        </Card>
      ))}
    </Screen>
  );
}

const useStyles = createStyles((colors) => ({
  row: { flexDirection: "row", alignItems: "center", gap: 14 },
  title: { fontSize: 16, fontWeight: "800", color: colors.text },
  desc: { fontSize: 13, color: colors.muted, marginTop: 3 },
  arrow: { fontSize: 27, fontWeight: "800" },
}));
