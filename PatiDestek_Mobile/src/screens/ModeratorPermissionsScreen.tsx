import React, { useEffect, useState } from "react";
import { View, Text, Pressable, ScrollView, Switch, StyleSheet } from "react-native";
import { apiRequest } from "../services/api";

const permissionItems = [
  { key: "can_view_users", label: "Kullanıcıları görüntüleme", desc: "Kullanıcı listesini inceleyebilir." },
  { key: "can_assign_tasks", label: "Görev atama", desc: "Gönüllülere görev atayabilir." },
  { key: "can_review_tasks", label: "Görevleri inceleme", desc: "Tamamlanan görevleri değerlendirebilir." },
  { key: "can_manage_levels", label: "Seviye yönetimi", desc: "Gönüllü seviyelerini değiştirebilir." },
  { key: "can_manage_users", label: "Kullanıcı yönetimi", desc: "Kullanıcı güven seviyelerini yönetebilir." },
  { key: "can_manage_feeding_points", label: "Besleme noktalarını yönetme", desc: "Besleme noktalarını yönetebilir." },
  { key: "can_review_reports", label: "Raporları inceleme", desc: "Acil durum ve moderasyon raporlarını inceleyebilir." },
] as const;

type PermissionKey = typeof permissionItems[number]["key"];
type Permissions = Record<PermissionKey, boolean>;
type Moderator = {
  id: number;
  full_name: string;
  email: string;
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
    setPermissions((current) => ({ ...current, [key]: value }));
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
      <Text style={styles.title}>🛡️ Moderatör Yetkileri</Text>
      <Text style={styles.subtitle}>Moderatörlerin uygulama içindeki erişimlerini buradan yönetebilirsin.</Text>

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
              <View style={styles.avatar}><Text style={styles.avatarText}>{moderator.full_name?.charAt(0)?.toUpperCase() || "M"}</Text></View>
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
                trackColor={{ false: "#D7DFD7", true: "#A5D6AE" }}
                thumbColor={permissions[item.key] ? "#28633B" : "#F4F4F4"}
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

const styles = StyleSheet.create({
  container: { padding: 18, paddingBottom: 35 },
  title: { fontSize: 23, fontWeight: "900", color: "#28633B" },
  subtitle: { color: "#718477", lineHeight: 21, marginTop: 7, marginBottom: 18 },
  card: { backgroundColor: "#FFFFFF", borderRadius: 18, padding: 16, marginBottom: 15, borderWidth: 1, borderColor: "#E3ECE2" },
  heading: { fontSize: 17, fontWeight: "900", color: "#244B30", marginBottom: 12 },
  info: { color: "#718477", fontSize: 13, lineHeight: 20 },
  moderator: { flexDirection: "row", alignItems: "center", padding: 11, borderRadius: 13, backgroundColor: "#F7FAF6", marginTop: 8, borderWidth: 1, borderColor: "#E3ECE2" },
  selectedModerator: { borderColor: "#28633B", backgroundColor: "#EDF5EC" },
  avatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: "#DDEBDD", alignItems: "center", justifyContent: "center", marginRight: 11 },
  avatarText: { color: "#28633B", fontSize: 17, fontWeight: "900" },
  name: { color: "#294F34", fontWeight: "800", fontSize: 14 },
  email: { color: "#849387", fontSize: 11, marginTop: 3 },
  arrow: { color: "#28633B", fontSize: 22, fontWeight: "900", paddingHorizontal: 5 },
  permissionRow: { flexDirection: "row", alignItems: "center", paddingVertical: 13, borderBottomWidth: 1, borderBottomColor: "#EDF1EC" },
  permissionTitle: { color: "#294F34", fontWeight: "800", fontSize: 13 },
  permissionDesc: { color: "#849387", fontSize: 11, marginTop: 4, lineHeight: 16 },
  saveButton: { backgroundColor: "#28633B", borderRadius: 13, padding: 15, alignItems: "center", marginTop: 18 },
  saveText: { color: "#FFFFFF", fontWeight: "900", fontSize: 14 },
  success: { color: "#238B57", textAlign: "center", marginTop: 12, fontWeight: "700" },
  error: { color: "#B33B32", textAlign: "center", marginVertical: 12 },
  refreshButton: { alignSelf: "center", padding: 12 },
  refreshText: { color: "#28633B", fontWeight: "800" },
});
