import React, { useState } from "react";
import { Text, View } from "react-native";
import Avatar from "../components/Avatar";
import { Badge, Button, Card, Chips, Field, LoadState, Muted, Row, Screen, Stat } from "../components/ui";
import { apiRequest } from "../services/api";
import { createStyles, tones, useColors } from "../theme";
import type { AppUser, Navigate, Permissions } from "../types";
import { formatDate, parseDate, roleLabels, roleOptions } from "../utils/labels";
import { useLoad } from "../utils/useLoad";

export default function UserManagementScreen({ permissions, navigate }: { permissions: Permissions; navigate: Navigate }) {
  const colors = useColors();
  const styles = useStyles();
  const { data, loading, error, reload } = useLoad<AppUser[]>(() => apiRequest("/moderator/users"), []);
  const [search, setSearch] = useState("");
  const [role, setRole] = useState("all");

  const all = data ?? [];
  const canEdit = permissions.can_manage_users || permissions.can_manage_levels;
  const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const isNew = (u: AppUser) => parseDate(u.created_at).getTime() >= weekAgo;
  const query = search.trim().toLocaleLowerCase("tr-TR");
  const users = all.filter((u) =>
    (role === "all" || (role === "new" ? isNew(u) : role === "unverified" ? !u.is_verified : u.role === role)) &&
    (u.full_name.toLocaleLowerCase("tr-TR").includes(query) || u.email.toLowerCase().includes(query)));

  return (
    <Screen title="Kullanıcılar" subtitle={canEdit ? "En yeni kayıt en üstte. Ayrıntı ve işlemler için bir hesaba dokun." : "En yeni kayıt en üstte. Ayrıntı için bir hesaba dokun."}>
      <LoadState loading={loading && !data} error={error} onRetry={reload} />
      {data ? (
        <>
          <Row style={{ marginTop: 14 }}>
            <Stat value={all.length} label="Toplam hesap" />
            <Stat value={all.filter(isNew).length} label="Son 7 günde kayıt" />
            <Stat value={all.filter((u) => !u.is_active).length} label="Pasif" />
          </Row>
          <Field label="Ara" value={search} onChangeText={setSearch} placeholder="İsim veya e-posta" autoCapitalize="none" autoCorrect={false} />
          <View style={{ height: 12 }} />
          <Chips options={[{ value: "all", label: "Tümü" }, { value: "new", label: "Yeni kayıtlar" }, { value: "unverified", label: "Doğrulanmamış" }, ...roleOptions]} value={role} onChange={setRole} />
          {users.length === 0 ? <LoadState loading={false} error="" empty="Bu aramaya uyan hesap yok." onRetry={reload} /> : null}
          {users.map((u) => (
            <Card key={u.id} onPress={() => navigate("userDetail", { id: u.id })}>
              <View style={styles.header}>
                <Avatar name={u.avatar} size={48} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.name}>{u.full_name}</Text>
                  <Muted>{u.email}</Muted>
                  <Muted>Kayıt: {formatDate(u.created_at)}</Muted>
                </View>
                <Text style={styles.arrow}>›</Text>
              </View>
              <Row style={{ marginTop: 10 }}>
                <Badge label={roleLabels[u.role] ?? u.role} />
                <Badge label={u.is_active ? "Aktif" : "Pasif"} color={u.is_active ? tones.green : colors.red} />
                {!u.is_verified ? <Badge label="E-posta doğrulanmadı" color={tones.orange} /> : null}
                <Muted>🏅 {u.volunteer_level} · {u.points} puan</Muted>
              </Row>
            </Card>
          ))}
          <Button label="Listeyi Yenile" kind="secondary" onPress={reload} loading={loading} />
        </>
      ) : null}
    </Screen>
  );
}

const useStyles = createStyles((colors) => ({
  header: { flexDirection: "row", alignItems: "center", gap: 11 },
  name: { color: colors.text, fontWeight: "900", fontSize: 15 },
  arrow: { fontSize: 25, color: colors.muted },
}));
