import React, { useState } from "react";
import { Pressable, Text, View } from "react-native";
import Avatar from "../components/Avatar";
import AvatarPicker from "../components/AvatarPicker";
import BadgeShowcase from "../components/BadgeShowcase";
import { Badge, Body, Button, Card, Heading, LoadState, Muted, Row, Screen, Stat } from "../components/ui";
import { apiRequest } from "../services/api";
import { createStyles, tones } from "../theme";
import type { CurrentUser, Navigate } from "../types";
import { roleLabels, trustLabels } from "../utils/labels";
import { useLoad } from "../utils/useLoad";

export default function ProfileScreen({ user, navigate, onLogout, onAvatarChange }: {
  user: CurrentUser; navigate: Navigate; onLogout: () => void; onAvatarChange: () => void;
}) {
  const styles = useStyles();
  const [picking, setPicking] = useState(false);
  const { data, loading, error, reload } = useLoad(() => apiRequest("/users/me/profile"), []);

  return (
    <Screen title={user.full_name} subtitle={user.email} leading={(
      <Pressable onPress={() => setPicking(true)} accessibilityRole="button" accessibilityLabel="Profil resmini değiştir"
        style={({ pressed }) => [styles.photo, pressed && { opacity: 0.8 }]}>
        <Avatar name={user.avatar} size={92} />
        <View style={styles.edit}><Text style={styles.editText}>✏️</Text></View>
      </Pressable>
    )}>
      {picking ? <AvatarPicker current={user.avatar} onClose={() => setPicking(false)} onSaved={() => { setPicking(false); onAvatarChange(); }} /> : null}
      <Row style={{ marginTop: 12 }}>
        <Badge label={roleLabels[user.role] ?? user.role} />
        <Badge label={user.is_verified ? "E-posta doğrulandı" : "E-posta doğrulanmadı"} color={user.is_verified ? tones.green : tones.orange} />
      </Row>
      <LoadState loading={loading && !data} error={error} onRetry={reload} />
      {data ? (
        <>
          <Row style={{ marginTop: 18 }}>
            <Stat value={data.points} label="Toplam puan" />
            <Stat value={data.completed_feedings} label="Tamamlanan besleme" />
            <Stat value={data.created_points} label="Eklenen nokta" />
          </Row>
          <Card>
            <Muted>Gönüllü seviyesi</Muted>
            <Body>🏅 {data.volunteer_level}</Body>
            <Muted>Güven seviyesi</Muted>
            <Body>{trustLabels[data.trust_level] ?? "Belirlenmedi"}</Body>
          </Card>
          <Heading>Rozetlerim</Heading>
          <BadgeShowcase badges={data.badges} emptyText="Henüz rozetin yok. İlk beslemeni tamamlayarak kazanabilirsin." />
          <Button label="🏆 Tüm Başarımları Gör" kind="secondary" onPress={() => navigate("rewards")} />
        </>
      ) : null}
      <Button label="⚙️ Hesap Ayarları" kind="secondary" onPress={() => navigate("account")} style={{ marginTop: 26 }} />
      <Button label="Çıkış Yap" kind="secondary" onPress={onLogout} />
    </Screen>
  );
}

const useStyles = createStyles((colors) => ({
  photo: { width: 100, height: 100, borderRadius: 50, borderWidth: 2, borderColor: colors.accent, alignItems: "center", justifyContent: "center" },
  edit: { position: "absolute", right: -2, bottom: -2, width: 32, height: 32, borderRadius: 16, backgroundColor: colors.raised, borderWidth: 1, borderColor: colors.border, alignItems: "center", justifyContent: "center" },
  editText: { fontSize: 14 },
}));
