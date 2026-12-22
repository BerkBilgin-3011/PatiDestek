import React, { useEffect, useState } from "react";
import { View, Text, ScrollView, Pressable, StyleSheet, Image, Modal } from "react-native";
import MapScreen from "./MapScreen";
import CreatePointScreen from "./CreatePointScreen";
import ModeratorPermissionsScreen from "./ModeratorPermissionsScreen";
import UserManagementScreen from "./UserManagementScreen";
import { apiRequest, fetchAuthenticatedImage } from "../services/api";

type Props = {
  user: any;
  onLogout: () => void;
};

const sections = [
  {
    id: "map",
    icon: "📍",
    title: "Harita",
    desc: "Yakındaki besleme noktaları",
  },
  {
    id: "tasks",
    icon: "🐾",
    title: "Görevler",
    desc: "Gönüllü görevlerini keşfet",
  },
  {
    id: "create",
    icon: "➕",
    title: "Görev Oluştur",
    desc: "Yeni besleme noktası ekle",
  },
  {
    id: "emergency",
    icon: "🚨",
    title: "Acil Durum",
    desc: "Yardım bildirimi oluştur",
  },
  {
    id: "rewards",
    icon: "🏆",
    title: "Puanlar ve Rozetler",
    desc: "Başarılarını görüntüle",
  },
  {
    id: "notifications",
    icon: "🔔",
    title: "Bildirimler",
    desc: "Güncellemelerini takip et",
  },
  {
    id: "support",
    icon: "💬",
    title: "Yardım ve Destek",
    desc: "Sorularına cevap bul",
  },
  { id: "profile", icon: "👤", title: "Profilim", desc: "Hesabını yönet" },
];

const tabs = [
  { id: "home", icon: "⌂", label: "Ana Sayfa" },
  { id: "map", icon: "⌖", label: "Harita" },
  { id: "tasks", icon: "🐾", label: "Görevler" },
  { id: "notifications", icon: "♧", label: "Bildirim" },
  { id: "profile", icon: "♙", label: "Profil" },
];

export default function MainTabs({ user, onLogout }: Props) {
  const [active, setActive] = useState("home");
  const [tasksData, setTasksData] = useState<any>({ claimed: [], completed: [] });
  const [profileData, setProfileData] = useState<any>(null);
  const [pointsHistory, setPointsHistory] = useState<any[]>([]);
  const [tasksLoading, setTasksLoading] = useState(false);
  const [tasksError, setTasksError] = useState("");
  const [proofPhotos, setProofPhotos] = useState<Record<number, string>>({});
  const [photoLoading, setPhotoLoading] = useState<number | null>(null);
  const [selectedTask, setSelectedTask] = useState<any>(null);
  const visibleTabs = user?.role === "super_admin" ? [...tabs, { id: "moderator-permissions", icon: "🛡️", label: "Yetkiler" }, { id: "user-management", icon: "👥", label: "Kullanıcılar" }] : tabs;

  const showProofPhoto = async (taskId: number) => {
    try {
      setPhotoLoading(taskId);
      const imageUrl = await fetchAuthenticatedImage(`/users/me/tasks/${taskId}/photo`);
      setProofPhotos((current) => ({ ...current, [taskId]: imageUrl }));
    } catch (error: any) {
      setTasksError(error?.message || "Kanıt fotoğrafı yüklenemedi.");
    } finally {
      setPhotoLoading(null);
    }
  };

  const loadTasks = async () => {
    setTasksLoading(true);
    setTasksError("");

    try {
      const [tasks, profile, history] = await Promise.all([
        apiRequest<any>("/users/me/tasks"),
        apiRequest<any>("/users/me/profile"),
        apiRequest<any>("/users/me/points/history"),
      ]);

      setTasksData(tasks);
      setProfileData(profile);
      setPointsHistory(Array.isArray(history) ? history : []);
    } catch (error: any) {
      setTasksError(error?.message || "Görevler yüklenemedi.");
    } finally {
      setTasksLoading(false);
    }
  };

  useEffect(() => {
    if (active === "tasks" || active === "profile") {
      loadTasks();
    }
  }, [active]);

  const activeSection = sections.find((item) => item.id === active);

  return (
    <View style={styles.container}>
      {active === "map" ?
        <View style={styles.mapContainer}>
          <MapScreen />
        </View>
      : <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.header}>
            <View>
              <Text style={styles.brand}>🐾 PatiDestek</Text>
              <Text style={styles.muted}>Birlikte daha güçlüyüz</Text>
            </View>

            <Pressable
              onPress={() => setActive("notifications")}
              style={styles.bell}
            >
              <Text style={{ fontSize: 23 }}>🔔</Text>
            </Pressable>
          </View>

          {active === "home" ?
            <>
              <View style={styles.welcome}>
                <Text style={styles.welcomeTitle}>
                  Merhaba, {user?.full_name?.split(" ")[0] || "Gönüllü"}! 👋
                </Text>
                <Text style={styles.welcomeText}>
                  Bugün sokaktaki dostlarımız için ne yapmak istersin?
                </Text>
              </View>

              <Text style={styles.heading}>Hızlı İşlemler</Text>

              <View style={styles.grid}>
                {sections.slice(0, 4).map((item) => (
                  <Pressable
                    key={item.id}
                    style={styles.quickCard}
                    onPress={() => setActive(item.id)}
                  >
                    <Text style={styles.icon}>{item.icon}</Text>
                    <Text style={styles.cardTitle}>{item.title}</Text>
                    <Text style={styles.cardDesc}>{item.desc}</Text>
                  </Pressable>
                ))}
              </View>

              <Text style={styles.heading}>Diğer Bölümler</Text>

              {sections.slice(4).map((item) => (
                <Pressable
                  key={item.id}
                  style={styles.listCard}
                  onPress={() => setActive(item.id)}
                >
                  <Text style={styles.listIcon}>{item.icon}</Text>

                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardTitle}>{item.title}</Text>
                    <Text style={styles.cardDesc}>{item.desc}</Text>
                  </View>

                  <Text style={styles.arrow}>›</Text>
                </Pressable>
              ))}
            </>
          : active === "tasks" ?
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Görevlerim 🐾</Text>

              <View style={styles.taskStats}>
                <View style={styles.taskStat}>
                  <Text style={styles.taskStatNumber}>{profileData?.completed_feedings ?? 0}</Text>
                  <Text style={styles.taskStatLabel}>Tamamlanan</Text>
                </View>
                <View style={styles.taskStat}>
                  <Text style={styles.taskStatNumber}>{profileData?.points ?? 0}</Text>
                  <Text style={styles.taskStatLabel}>Toplam Puan</Text>
                </View>
                <View style={styles.taskStat}>
                  <Text style={styles.taskStatNumber}>{tasksData?.claimed?.length ?? 0}</Text>
                  <Text style={styles.taskStatLabel}>Üstlenilen</Text>
                </View>
              </View>

              {tasksLoading ?
                <Text style={styles.sectionDesc}>Görevlerin yükleniyor...</Text>
              : tasksError ?
                <Text style={styles.taskError}>{tasksError}</Text>
              : <>
                  <Text style={styles.taskHeading}>Üstlendiğim Görevler</Text>
                  {tasksData.claimed.length === 0 ?
                    <Text style={styles.sectionDesc}>Şu anda üstlendiğin görev bulunmuyor.</Text>
                  : tasksData.claimed.map((task: any) => (
                      <View key={task.id} style={styles.taskCard}>
                        <Text style={styles.taskCardTitle}>🐾 {task.animal_type === "cat" ? "Kedi" : task.animal_type === "dog" ? "Köpek" : "Hayvan"} · {task.need_type === "both" ? "Mama ve su" : task.need_type === "food" ? "Mama" : "Su"}</Text>
                        <Text style={styles.taskCardDesc}>{task.description || "Açıklama yok"}</Text>

                      </View>
                    ))
                  }

                  <Text style={styles.taskHeading}>Tamamladığım Görevler</Text>
                  {tasksData.completed.length === 0 ?
                    <Text style={styles.sectionDesc}>Henüz tamamladığın görev bulunmuyor.</Text>
                  : tasksData.completed.map((task: any) => (
                      <View key={task.id} style={styles.taskCard}>
                        <Text style={styles.taskCardTitle}>✅ {task.animal_type === "cat" ? "Kedi" : task.animal_type === "dog" ? "Köpek" : "Hayvan"} · {task.need_type === "both" ? "Mama ve su" : task.need_type === "food" ? "Mama" : "Su"}</Text>
                        <Text style={styles.taskCardDesc}>{task.description || "Açıklama yok"}</Text>
                        <Pressable style={[styles.backButton, { marginTop: 10 }]} onPress={() => setSelectedTask(task)}>
                          <Text style={{ color: "#FFFFFF", fontWeight: "800" }}>Detayları Gör →</Text>
                        </Pressable>
                        {task.note ? <Text style={styles.taskCardDesc}>Not: {task.note}</Text> : null}
                        <Text style={styles.taskDate}>{task.completed_at ? new Date(task.completed_at).toLocaleDateString("tr-TR") : ""}</Text>
                        {proofPhotos[task.id] ? (
                          <Image source={{ uri: proofPhotos[task.id] }} style={{ width: "100%", height: 190, borderRadius: 12, marginTop: 10 }} resizeMode="cover" />
                        ) : (
                          <Pressable style={styles.backButton} disabled={photoLoading === task.id} onPress={() => showProofPhoto(task.id)}>
                            <Text style={{ color: "#FFFFFF", fontWeight: "800" }}>{photoLoading === task.id ? "Fotoğraf yükleniyor..." : "📷 Kanıt Fotoğrafını Gör"}</Text>
                          </Pressable>
                        )}
                      </View>
                    ))
                  }

                  <Modal
                    visible={selectedTask !== null}
                    transparent
                    animationType="slide"
                    onRequestClose={() => setSelectedTask(null)}
                  >
                    <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.55)", justifyContent: "center", padding: 20 }}>
                      <View style={{ backgroundColor: "#FFFFFF", borderRadius: 20, padding: 20, maxHeight: "85%", width: "100%", maxWidth: 520, alignSelf: "center" }}>
                        <ScrollView>
                          <Text style={styles.taskHeading}>Görev Detayları</Text>
                          {selectedTask ? (
                            <>
                              <Text style={styles.taskCardTitle}>
                                🐾 {selectedTask.animal_type === "cat" ? "Kedi" : selectedTask.animal_type === "dog" ? "Köpek" : "Hayvan"} · {selectedTask.need_type === "both" ? "Mama ve su" : selectedTask.need_type === "food" ? "Mama" : "Su"}
                              </Text>
                              <Text style={styles.taskCardDesc}>{selectedTask.description || "Açıklama yok"}</Text>
                              {selectedTask.note ? <Text style={styles.taskCardDesc}>Gönüllü notu: {selectedTask.note}</Text> : null}
                              <Text style={styles.taskDate}>Tamamlanma: {selectedTask.completed_at ? new Date(selectedTask.completed_at).toLocaleString("tr-TR") : "Bilinmiyor"}</Text>
                              <Text style={styles.historyPoints}>+10 puan</Text>
                              {proofPhotos[selectedTask.id] ? (
                                <Image source={{ uri: proofPhotos[selectedTask.id] }} style={{ width: "100%", height: 240, borderRadius: 14, marginTop: 14 }} resizeMode="cover" />
                              ) : (
                                <Pressable style={styles.backButton} disabled={photoLoading === selectedTask.id} onPress={() => showProofPhoto(selectedTask.id)}>
                                  <Text style={{ color: "#FFFFFF", fontWeight: "800" }}>{photoLoading === selectedTask.id ? "Fotoğraf yükleniyor..." : "📷 Kanıt Fotoğrafını Gör"}</Text>
                                </Pressable>
                              )}
                            </>
                          ) : null}
                          <Pressable style={[styles.backButton, { marginTop: 18 }]} onPress={() => setSelectedTask(null)}>
                            <Text style={{ color: "#FFFFFF", fontWeight: "800" }}>Kapat</Text>
                          </Pressable>
                        </ScrollView>
                      </View>
                    </View>
                  </Modal>

                  <Text style={styles.taskHeading}>Puan Geçmişi</Text>
                  {pointsHistory.length === 0 ?
                    <Text style={styles.sectionDesc}>Henüz puan hareketi bulunmuyor.</Text>
                  : pointsHistory.map((item: any) => (
                      <View key={item.id} style={styles.historyRow}>
                        <Text style={styles.taskCardDesc}>{item.reason || "Besleme tamamlandı"}</Text>
                        <Text style={styles.historyPoints}>+{item.points} puan</Text>
                      </View>
                    ))
                  }
                </>
              }

              <Pressable style={styles.backButton} onPress={loadTasks}>
                <Text style={styles.backText}>Yenile</Text>
              </Pressable>
            </View>
          : active === "create" ? (
              <CreatePointScreen onBack={() => setActive("home")} onCreated={() => setActive("map")} />
            )
          : active === "profile" ? (
              <View style={styles.section}>
                <Text style={styles.sectionIcon}>🐾</Text>
                <Text style={styles.sectionTitle}>
                  {profileData?.full_name || user?.full_name || "Gönüllü"}
                </Text>
                <Text style={styles.sectionDesc}>PatiDestek Gönüllü Profili</Text>

                {tasksLoading ? (
                  <Text style={styles.sectionDesc}>Profil yükleniyor...</Text>
                ) : tasksError ? (
                  <Text style={styles.taskError}>{tasksError}</Text>
                ) : (
                  <>
                    <View style={styles.taskStats}>
                      <View style={styles.taskStat}>
                        <Text style={styles.taskStatNumber}>{profileData?.points ?? 0}</Text>
                        <Text style={styles.taskStatLabel}>Toplam Puan</Text>
                      </View>
                      <View style={styles.taskStat}>
                        <Text style={styles.taskStatNumber}>{profileData?.completed_feedings ?? 0}</Text>
                        <Text style={styles.taskStatLabel}>Tamamlanan Besleme</Text>
                      </View>
                      <View style={styles.taskStat}>
                        <Text style={styles.taskStatNumber}>{profileData?.created_points ?? 0}</Text>
                        <Text style={styles.taskStatLabel}>Oluşturulan İlan</Text>
                      </View>
                    </View>

                    <Text style={styles.taskHeading}>Gönüllü Seviyesi</Text>
                    <Text style={styles.taskCardTitle}>
                      🏅 {profileData?.volunteer_level || "Yeni Gönüllü"}
                    </Text>

                    <Text style={styles.taskHeading}>Güven Seviyesi</Text>
                    <Text style={styles.taskCardTitle}>
                      {profileData?.trust_level === 1 ? "Yeni Gönüllü" : profileData?.trust_level === 2 ? "Doğrulanmış Gönüllü" : profileData?.trust_level === 3 ? "Güvenilir Gönüllü" : profileData?.trust_level === 4 ? "Üst Düzey Güven" : "Henüz belirlenmedi"}
                    </Text>

                    <Text style={styles.taskHeading}>Kazandığım Rozetler</Text>
                    {profileData?.badges?.length > 0 ? (
                      profileData.badges.map((badge: any) => (
                        <View key={badge.code} style={styles.taskCard}>
                          <Text style={styles.taskCardTitle}>🏆 {badge.title}</Text>
                        </View>
                      ))
                    ) : (
                      <Text style={styles.sectionDesc}>Henüz rozet kazanmadın. İlk beslemeni tamamlayarak başlayabilirsin!</Text>
                    )}
                  </>
                )}

                <Pressable style={styles.backButton} onPress={() => setActive("home")}>
                  <Text style={styles.backText}>Ana Sayfaya Dön</Text>
                </Pressable>
              </View>
            )
          : active === "moderator-permissions" ? (
              <ModeratorPermissionsScreen />
            )
          : active === "user-management" ? (
              <UserManagementScreen />
            )
          : <View style={styles.section}>
              <Text style={styles.sectionIcon}>{activeSection?.icon || "🐾"}</Text>
              <Text style={styles.sectionTitle}>{activeSection?.title || "PatiDestek"}</Text>
              <Text style={styles.sectionDesc}>
                Bu bölümün arayüzünü ve backend bağlantısını sıradaki geliştirme adımlarında tamamlayacağız.
              </Text>
              <Pressable style={styles.backButton} onPress={() => setActive("home")}>
                <Text style={styles.backText}>Ana Sayfaya Dön</Text>
              </Pressable>
            </View>
          }

          {active === "profile" && (
            <Pressable style={styles.logout} onPress={onLogout}>
              <Text style={styles.logoutText}>Çıkış Yap</Text>
            </Pressable>
          )}
        </ScrollView>
      }

      <View style={styles.tabBar}>
        {visibleTabs.map((item) => (
          <Pressable
            key={item.id}
            style={styles.tab}
            onPress={() => setActive(item.id)}
          >
            <Text
              style={[styles.tabIcon, active === item.id && styles.selected]}
            >
              {item.icon}
            </Text>

            <Text
              style={[styles.tabLabel, active === item.id && styles.selected]}
            >
              {item.label}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F4F8F3",
  },
  mapContainer: {
    flex: 1,
  },
  content: {
    padding: 20,
    paddingBottom: 30,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 22,
  },
  brand: {
    fontSize: 23,
    fontWeight: "900",
    color: "#28633B",
  },
  muted: {
    color: "#718477",
    marginTop: 3,
  },
  bell: {
    width: 45,
    height: 45,
    borderRadius: 15,
    backgroundColor: "#E5F0E5",
    alignItems: "center",
    justifyContent: "center",
  },
  welcome: {
    backgroundColor: "#28633B",
    borderRadius: 22,
    padding: 22,
    marginBottom: 25,
  },
  welcomeTitle: {
    color: "#FFFFFF",
    fontSize: 22,
    fontWeight: "900",
  },
  welcomeText: {
    color: "#E5F2E6",
    fontSize: 14,
    marginTop: 9,
    lineHeight: 21,
  },
  heading: {
    fontSize: 18,
    fontWeight: "800",
    color: "#244B30",
    marginBottom: 13,
    marginTop: 5,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    marginBottom: 22,
  },
  quickCard: {
    width: "48%",
    minHeight: 145,
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    padding: 15,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#E3ECE2",
  },
  icon: {
    fontSize: 29,
    marginBottom: 12,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: "#294F34",
  },
  cardDesc: {
    fontSize: 12,
    color: "#77877A",
    marginTop: 5,
    lineHeight: 17,
  },
  listCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 15,
    padding: 15,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: "#E7EEE6",
  },
  listIcon: {
    fontSize: 25,
    marginRight: 14,
  },
  arrow: {
    fontSize: 25,
    color: "#78917D",
  },
  section: {
    minHeight: 350,
    justifyContent: "center",
    alignItems: "center",
    padding: 25,
    backgroundColor: "#FFFFFF",
    borderRadius: 22,
    marginTop: 15,
  },
  sectionIcon: {
    fontSize: 55,
    marginBottom: 15,
  },
  sectionTitle: {
    fontSize: 23,
    fontWeight: "900",
    color: "#28633B",
  },
  sectionDesc: {
    textAlign: "center",
    color: "#718477",
    lineHeight: 22,
    marginTop: 12,
  },
  backButton: {
    marginTop: 25,
    backgroundColor: "#28633B",
    paddingHorizontal: 25,
    paddingVertical: 13,
    borderRadius: 25,
  },
  backText: {
    color: "#FFFFFF",
    fontWeight: "800",
  },
  taskStats: {
    flexDirection: "row",
    justifyContent: "space-between",
    width: "100%",
    marginTop: 22,
    marginBottom: 20,
    gap: 8,
  },
  taskStat: {
    flex: 1,
    backgroundColor: "#EAF3E9",
    borderRadius: 15,
    paddingVertical: 17,
    alignItems: "center",
  },
  taskStatNumber: {
    fontSize: 23,
    fontWeight: "900",
    color: "#28633B",
  },
  taskStatLabel: {
    fontSize: 11,
    color: "#718477",
    marginTop: 5,
    textAlign: "center",
  },
  taskHeading: {
    alignSelf: "flex-start",
    fontSize: 16,
    fontWeight: "800",
    color: "#244B30",
    marginTop: 17,
    marginBottom: 10,
  },
  taskCard: {
    width: "100%",
    backgroundColor: "#F7FAF6",
    borderWidth: 1,
    borderColor: "#E3ECE2",
    borderRadius: 14,
    padding: 14,
    marginBottom: 9,
  },
  taskCardTitle: {
    fontSize: 14,
    fontWeight: "800",
    color: "#294F34",
  },
  taskCardDesc: {
    fontSize: 12,
    color: "#718477",
    marginTop: 6,
  },
  taskDate: {
    fontSize: 11,
    color: "#87968A",
    marginTop: 8,
  },
  taskError: {
    color: "#B33B32",
    marginTop: 15,
    textAlign: "center",
  },
  historyRow: {
    width: "100%",
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: "#F7FAF6",
    borderRadius: 12,
    padding: 13,
    marginBottom: 7,
  },
  historyPoints: {
    color: "#238B57",
    fontSize: 13,
    fontWeight: "800",
  },
  logout: {
    marginTop: 20,
    padding: 15,
    backgroundColor: "#FCE8E6",
    borderRadius: 13,
    alignItems: "center",
  },
  logoutText: {
    color: "#B33B32",
    fontWeight: "800",
  },
  tabBar: {
    flexDirection: "row",
    backgroundColor: "#FFFFFF",
    borderTopWidth: 1,
    borderTopColor: "#E5ECE4",
    paddingTop: 10,
    paddingBottom: 12,
  },
  tab: {
    flex: 1,
    alignItems: "center",
    gap: 4,
  },
  tabIcon: {
    fontSize: 21,
    color: "#849387",
  },
  tabLabel: {
    fontSize: 10,
    color: "#849387",
    fontWeight: "600",
  },
  selected: {
    color: "#28633B",
    fontWeight: "900",
  },
});


























