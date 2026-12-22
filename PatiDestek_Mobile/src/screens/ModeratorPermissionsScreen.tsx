import React, { useEffect, useState } from "react";
import { View, Text, Pressable, ScrollView, Switch } from "react-native";
import Avatar from "../components/Avatar";
import { Hero } from "../components/ui";
import { apiRequest } from "../services/api";
import { createStyles, useColors } from "../theme";

const permissionItems = [
  { key: "can_view_users", label: "Kullanıcıları görüntüleme", desc: "Kayıt olan herkesi ve ayrıntılarını görür. Yeni moderatörde açık gelir." },
  { key: "can_assign_tasks", label: "Görev atama", desc: "Gönüllülere görev ve acil çağrı atayabilir." },
  { key: "can_review_tasks", label: "Görevleri inceleme", desc: "Tamamlanan görevleri değerlendirebilir." },
  { key: "can_manage_levels", label: "Seviye yönetimi", desc: "Gönüllü seviyelerini değiştirebilir." },
  { key: "can_manage_users", label: "Kullanıcı yönetimi", desc: "Hesap onaylar, güven seviyesini değiştirir, hesabı pasif yapar." },
  { key: "can_manage_feeding_points", label: "Besleme noktalarını yönetme", desc: "Noktaları gizler, geri açar, boşa çıkarır." },
  { key: "can_review_reports", label: "Şikâyet, acil çağrı ve destek", desc: "Şikâyetleri ve acil çağrıları sonuçlandırır, destek mesajlarını yanıtlar." },
] as const;

type PermissionKey = typeof permissionItems[number]["key"];
type Permissions = Record<PermissionKey, boolean>;
type Moderator = {
  id: number;
  full_name: string;
  email: string;
  avatar: string;
  permissions: Permissions;
};

const emptyPermissions = (): Permissions => ({
  can_view_users: false,
  can_assign_tasks: false,
  can_review_tasks: false,
  can_manage_levels: false,
  can_manage_users: false,
  can_manage_feeding_points: false,
  can_review_reports: false,
});

export default function ModeratorPermissionsScreen() {
  const colors = useColors();
  const styles = useStyles();
  // Web'de açık anahtarın rengi ayrı bir özellikle verilir.
  const webSwitch = { activeThumbColor: colors.accent } as object;
  const [moderators, setModerators] = useState<Moderator[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [permissions, setPermissions] = useState<Permissions>(emptyPermissions());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const loadModerators = async () => {
    try {
      setLoading(true);
      setError("");
      const result = await apiRequest<Moderator[]>("/super-admin/moderators");
      setModerators(result);
      if (result.length > 0) {
        const selected = result.find((item) => item.id === selectedId) || result[0];
        setSelectedId(selected.id);
        setPermissions({ ...emptyPermissions(), ...selected.permissions });
      } else {
        setSelectedId(null);
        setPermissions(emptyPermissions());
      }
    } catch (e: any) {
      setError(e?.message || "Moderatörler yüklenemedi.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadModerators();
  }, []);

  const selectModerator = (moderator: Moderator) => {
    setSelectedId(moderator.id);
    setPermissions({ ...emptyPermissions(), ...moderator.permissions });
    setMessage("");
    setError("");
  };

  const togglePermission = (key: PermissionKey, value: boolean) => {
    setPermissions((current) => {
      const next = { ...current, [key]: value };
      // Seviye ve kullanıcı yönetimi, kullanıcı listesini görmeden çalışmaz.
      if (value && (key === "can_manage_levels" || key === "can_manage_users")) next.can_view_users = true;
      if (!value && key === "can_view_users") next.can_manage_levels = next.can_manage_users = false;
      return next;
    });
    setMessage("");
  };

  const savePermissions = async () => {
    if (selectedId === null) return;
    try {
      setSaving(true);
      setError("");
      setMessage("");
      await apiRequest(`/super-admin/moderators/${selectedId}/permissions`, "PUT", permissions);
      setModerators((current) =>
        current.map((item) => item.id === selectedId ? { ...item, permissions: { ...permissions } } : item)
      );
      setMessage("Yetkiler başarıyla kaydedildi.");
    } catch (e: any) {
      setError(e?.message || "Yetkiler kaydedilemedi.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Hero title="Moderatör Yetkileri" subtitle="Moderatörlerin uygulama içindeki erişimlerini buradan yönetebilirsin." />
      <View style={{ height: 14 }} />

      <View style={styles.card}>
        <Text style={styles.heading}>Moderatörler</Text>
        {loading ? <Text style={styles.info}>Moderatörler yükleniyor...</Text> :
          moderators.length === 0 ? <Text style={styles.info}>Henüz kayıtlı moderatör bulunmuyor.</Text> :
          moderators.map((moderator) => (
            <Pressable
              key={moderator.id}
              onPress={() => selectModerator(moderator)}
              style={[styles.moderator, selectedId === moderator.id && styles.selectedModerator]}
            >
              <View style={{ marginRight: 11 }}><Avatar name={moderator.avatar} size={42} /></View>
              <View style={{ flex: 1 }}>
                <Text style={styles.name}>{moderator.full_name}</Text>
                <Text style={styles.email}>{moderator.email}</Text>
              </View>
              <Text style={styles.arrow}>{selectedId === moderator.id ? "✓" : "›"}</Text>
            </Pressable>
          ))
        }
      </View>

      {selectedId !== null && (
        <View style={styles.card}>
          <Text style={styles.heading}>Yetki Ayarları</Text>
          <Text style={styles.info}>Seçili moderatör için izin vermek istediğin işlemleri aç.</Text>
          {permissionItems.map((item) => (
            <View key={item.key} style={styles.permissionRow}>
              <View style={{ flex: 1, paddingRight: 10 }}>
                <Text style={styles.permissionTitle}>{item.label}</Text>
                <Text style={styles.permissionDesc}>{item.desc}</Text>
              </View>
              <Switch
                value={permissions[item.key]}
                onValueChange={(value) => togglePermission(item.key, value)}
                trackColor={{ false: colors.backdrop, true: colors.border }}
                {...webSwitch}
                thumbColor={permissions[item.key] ? colors.accent : colors.muted}
              />
            </View>
          ))}
          <Pressable style={[styles.saveButton, saving && { opacity: 0.6 }]} onPress={savePermissions} disabled={saving}>
            <Text style={styles.saveText}>{saving ? "Kaydediliyor..." : "Yetkileri Kaydet"}</Text>
          </Pressable>
          {message ? <Text style={styles.success}>{message}</Text> : null}
        </View>
      )}

      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Pressable style={styles.refreshButton} onPress={loadModerators}>
        <Text style={styles.refreshText}>Listeyi Yenile</Text>
      </Pressable>
    </ScrollView>
  );
}

const useStyles = createStyles((colors) => ({
  container: { padding: 18, paddingBottom: 35 },
  card: { backgroundColor: colors.surface, borderRadius: 18, padding: 16, marginBottom: 15, borderWidth: 1, borderColor: colors.border },
  heading: { fontSize: 17, fontWeight: "900", color: colors.text, marginBottom: 12 },
  info: { color: colors.muted, fontSize: 13, lineHeight: 20 },
  moderator: { flexDirection: "row", alignItems: "center", padding: 11, borderRadius: 13, backgroundColor: colors.raised, marginTop: 8, borderWidth: 1, borderColor: colors.border },
  selectedModerator: { borderColor: colors.accent, backgroundColor: colors.raised },
  name: { color: colors.text, fontWeight: "800", fontSize: 14 },
  email: { color: colors.muted, fontSize: 11, marginTop: 3 },
  arrow: { color: colors.accent, fontSize: 22, fontWeight: "900", paddingHorizontal: 5 },
  permissionRow: { flexDirection: "row", alignItems: "center", paddingVertical: 13, borderBottomWidth: 1, borderBottomColor: colors.border },
  permissionTitle: { color: colors.text, fontWeight: "800", fontSize: 13 },
  permissionDesc: { color: colors.muted, fontSize: 11, marginTop: 4, lineHeight: 16 },
  saveButton: { backgroundColor: colors.accent, borderRadius: 13, padding: 15, alignItems: "center", marginTop: 18 },
  saveText: { color: colors.onAccent, fontWeight: "900", fontSize: 14 },
  success: { color: colors.accentText, textAlign: "center", marginTop: 12, fontWeight: "700" },
  error: { color: colors.red, textAlign: "center", marginVertical: 12 },
  refreshButton: { alignSelf: "center", padding: 12 },
  refreshText: { color: colors.accent, fontWeight: "800" },
}));
