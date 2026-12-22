import React, { useEffect, useState } from "react";
import { View, Text, Pressable, ScrollView, StyleSheet, ActivityIndicator } from "react-native";
import { apiRequest } from "../services/api";

type AppUser = {
  id: number;
  full_name: string;
  email: string;
  role: string;
  trust_level: number;
  is_verified: boolean;
  is_active: boolean;
  completed_feedings: number;
  points: number;
  volunteer_level: string;
  pending_assigned_tasks: number;
  completed_assigned_tasks: number;
};

const roleNames: Record<string, string> = {
  volunteer: "Gönüllü",
  moderator: "Moderatör",
  admin: "Yönetici",
  super_admin: "Süper Yönetici",
};

export default function UserManagementScreen() {
  const [users, setUsers] = useState<AppUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadUsers = async () => {
    try {
      setLoading(true);
      setError("");
      const result = await apiRequest<AppUser[]>("/moderator/users");
      setUsers(result);
    } catch (e: any) {
      setError(e?.message || "Kullanıcılar yüklenemedi.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUsers();
  }, []);

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>👥 Kullanıcı Yönetimi</Text>
      <Text style={styles.subtitle}>PatiDestek uygulamasına kayıtlı hesaplar</Text>

      <View style={styles.summary}>
        <Text style={styles.summaryNumber}>{users.length}</Text>
        <Text style={styles.summaryLabel}>Toplam Kayıtlı Hesap</Text>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color="#28633B" style={{ marginTop: 25 }} />
      ) : error ? (
        <Text style={styles.error}>{error}</Text>
      ) : users.length === 0 ? (
        <Text style={styles.empty}>Henüz kayıtlı kullanıcı bulunmuyor.</Text>
      ) : (
        users.map((item) => (
          <View key={item.id} style={styles.card}>
            <View style={styles.userHeader}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>{item.full_name?.charAt(0)?.toUpperCase() || "?"}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.name}>{item.full_name}</Text>
                <Text style={styles.email}>{item.email}</Text>
              </View>
            </View>

            <View style={styles.badges}>
              <Text style={styles.role}>{roleNames[item.role] || item.role}</Text>
              <Text style={[styles.status, { color: item.is_active ? "#238B57" : "#B33B32" }]}>
                {item.is_active ? "● Aktif" : "● Pasif"}
              </Text>
            </View>

            <View style={styles.details}>
              <View style={styles.detail}>
                <Text style={styles.detailValue}>{item.trust_level ?? 0}</Text>
                <Text style={styles.detailLabel}>Güven seviyesi</Text>
              </View>
              <View style={styles.detail}>
                <Text style={styles.detailValue}>{item.points ?? 0}</Text>
                <Text style={styles.detailLabel}>Puan</Text>
              </View>
              <View style={styles.detail}>
                <Text style={styles.detailValue}>{item.completed_feedings ?? 0}</Text>
                <Text style={styles.detailLabel}>Besleme</Text>
              </View>
            </View>

            <Text style={styles.level}>🏅 {item.volunteer_level || "Yeni Gönüllü"}</Text>
            <Text style={styles.verified}>
              {item.is_verified ? "✓ E-posta doğrulanmış" : "○ E-posta doğrulanmamış"}
            </Text>
          </View>
        ))
      )}

      <Pressable style={styles.refresh} onPress={loadUsers} disabled={loading}>
        <Text style={styles.refreshText}>Listeyi Yenile</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 18, paddingBottom: 35 },
  title: { fontSize: 23, fontWeight: "900", color: "#28633B" },
  subtitle: { color: "#718477", marginTop: 7, marginBottom: 18 },
  summary: { backgroundColor: "#28633B", borderRadius: 17, padding: 20, alignItems: "center", marginBottom: 16 },
  summaryNumber: { color: "#FFFFFF", fontSize: 32, fontWeight: "900" },
  summaryLabel: { color: "#E5F2E6", marginTop: 4 },
  card: { backgroundColor: "#FFFFFF", borderRadius: 17, padding: 15, marginBottom: 12, borderWidth: 1, borderColor: "#E3ECE2" },
  userHeader: { flexDirection: "row", alignItems: "center" },
  avatar: { width: 43, height: 43, borderRadius: 22, backgroundColor: "#DDEBDD", alignItems: "center", justifyContent: "center", marginRight: 11 },
  avatarText: { color: "#28633B", fontSize: 18, fontWeight: "900" },
  name: { color: "#294F34", fontWeight: "900", fontSize: 15 },
  email: { color: "#849387", fontSize: 11, marginTop: 4 },
  badges: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 14 },
  role: { color: "#28633B", backgroundColor: "#EAF3E9", overflow: "hidden", paddingHorizontal: 11, paddingVertical: 6, borderRadius: 9, fontSize: 11, fontWeight: "800" },
  status: { fontSize: 12, fontWeight: "800" },
  details: { flexDirection: "row", marginTop: 14, gap: 8 },
  detail: { flex: 1, backgroundColor: "#F4F8F3", borderRadius: 11, padding: 10, alignItems: "center" },
  detailValue: { color: "#28633B", fontSize: 19, fontWeight: "900" },
  detailLabel: { color: "#718477", fontSize: 10, marginTop: 3, textAlign: "center" },
  level: { color: "#294F34", fontWeight: "700", fontSize: 12, marginTop: 13 },
  verified: { color: "#718477", fontSize: 11, marginTop: 7 },
  error: { color: "#B33B32", textAlign: "center", marginTop: 20 },
  empty: { color: "#718477", textAlign: "center", marginTop: 25 },
  refresh: { backgroundColor: "#28633B", padding: 14, borderRadius: 13, alignItems: "center", marginTop: 8 },
  refreshText: { color: "#FFFFFF", fontWeight: "900" },
});
