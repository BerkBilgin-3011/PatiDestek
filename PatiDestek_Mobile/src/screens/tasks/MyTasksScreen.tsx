import React, { useState } from "react";
import { Image, Modal, Pressable, StyleSheet, View } from "react-native";
import CampaignCard from "../../components/CampaignCard";
import { Badge, Body, Button, Card, Field, Heading, LoadState, Message, Muted, Row, Screen, Stat } from "../../components/ui";
import { apiRequest, fetchAuthenticatedImage } from "../../services/api";
import type { AssignedTask, Campaign, Navigate, Permissions } from "../../types";
import { animalLabels, formatDate, needLabels } from "../../utils/labels";
import { useLoad } from "../../utils/useLoad";
import TaskCard from "./TaskCard";

const RESTRICTED = "Bu özellik yalnızca yetkili moderatörler tarafından kullanılabilir.";

export default function MyTasksScreen({ permissions, navigate }: { permissions: Permissions; navigate: Navigate }) {
  const { data, loading, error, reload } = useLoad(async () => {
    const [assigned, feedings, profile, history, campaigns] = await Promise.all([
      apiRequest<AssignedTask[]>("/users/me/assigned-tasks"),
      apiRequest("/users/me/tasks"),
      apiRequest("/users/me/profile"),
      apiRequest<any[]>("/users/me/points/history"),
      apiRequest<Campaign[]>("/campaigns"),
    ]);
    return { assigned, feedings, profile, history, campaigns: campaigns.filter((c) => !c.my_status) };
  }, []);
  const [openId, setOpenId] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState("");
  const [message, setMessage] = useState("");
  const [photo, setPhoto] = useState("");
  const [photoLoading, setPhotoLoading] = useState<number | null>(null);

  const submit = async (id: number) => {
    setSaving(true);
    setFailure("");
    setMessage("");
    try {
      await apiRequest(`/users/me/assigned-tasks/${id}/submit`, "PATCH", { completion_note: note.trim() });
      setOpenId(null);
      setNote("");
      setMessage("Görevi teslim ettin. İncelendiğinde durumu burada göreceksin.");
      await reload();
    } catch (e: any) {
      setFailure(e?.message || "Görev teslim edilemedi.");
    } finally {
      setSaving(false);
    }
  };

  const showPhoto = async (id: number) => {
    setPhotoLoading(id);
    setFailure("");
    try {
      setPhoto(await fetchAuthenticatedImage(`/users/me/tasks/${id}/photo`));
    } catch (e: any) {
      setFailure(e?.message || "Fotoğraf yüklenemedi.");
    } finally {
      setPhotoLoading(null);
    }
  };

  const canManage = permissions.can_assign_tasks || permissions.can_review_tasks;

  return (
    <Screen title="Görevlerim 🐾">
      <Heading>Görev Oluşturma</Heading>
      {permissions.can_assign_tasks ? (
        <Button label="📋 Görev Oluştur" onPress={() => navigate("createTask")} style={{ marginTop: 0 }} />
      ) : (
        <Message text={RESTRICTED} />
      )}
      {canManage ? <Button label="Görevleri Yönet" kind="secondary" onPress={() => navigate("manageTasks")} /> : null}

      <Message text={message} />
      <Message text={openId === null ? failure : ""} kind="error" />
      <LoadState loading={loading && !data} error={error} onRetry={reload} />

      {data ? (
        <>
          <Row style={{ marginTop: 18 }}>
            <Stat value={data.assigned.filter((t) => t.status !== "approved").length} label="Açık görev" />
            <Stat value={data.profile.completed_feedings} label="Tamamlanan besleme" />
            <Stat value={data.profile.points} label="Toplam puan" />
          </Row>

          <Heading>📣 Herkese Açık Görevler</Heading>
          {data.campaigns.length === 0 ? <Muted>Şu anda katılabileceğin açık görev yok.</Muted> : null}
          {data.campaigns.map((c) => <CampaignCard key={c.id} item={c} onPress={() => navigate("campaign", { id: c.id })} />)}

          <Heading>Görevlerim</Heading>
          {data.assigned.length === 0 ? <Muted>Sana atanan veya katıldığın bir görev yok.</Muted> : null}
          {data.assigned.map((task) => {
            const canSubmit = ["pending", "in_progress", "rejected"].includes(task.status);
            return (
              <TaskCard key={task.id} task={task}>
                {openId === task.id ? (
                  <>
                    <Field label="Teslim notu" value={note} onChangeText={setNote} multiline maxLength={1000} placeholder="Neler yaptığını kısaca yaz." />
                    <Message text={failure} kind="error" />
                    <Button label="Teslim Et" onPress={() => submit(task.id)} loading={saving} disabled={note.trim().length < 3} />
                    <Button label="Vazgeç" kind="secondary" onPress={() => { setOpenId(null); setFailure(""); }} disabled={saving} />
                  </>
                ) : canSubmit ? (
                  <Button
                    label={task.status === "rejected" ? "Düzeltip Yeniden Teslim Et" : "Görevi Teslim Et"}
                    onPress={() => { setOpenId(task.id); setNote(""); setFailure(""); setMessage(""); }}
                  />
                ) : null}
              </TaskCard>
            );
          })}

          <Heading>Üstlendiğim Beslemeler</Heading>
          {data.feedings.claimed.length === 0 ? <Muted>Üstlendiğin besleme noktası yok. Haritadan bir nokta seçebilirsin.</Muted> : null}
          {data.feedings.claimed.map((item: any) => (
            <Card key={item.id}>
              <Body>{animalLabels[item.animal_type]} · {needLabels[item.need_type]}</Body>
              <Muted>{item.description || "Açıklama yok"}</Muted>
              <Button label="Aç ve Tamamla" onPress={() => navigate("map", { id: item.id })} />
            </Card>
          ))}

          <Heading>Tamamladığım Beslemeler</Heading>
          {data.feedings.completed.length === 0 ? <Muted>Henüz tamamladığın besleme yok.</Muted> : null}
          {data.feedings.completed.map((item: any) => (
            <Card key={item.id}>
              <Row>
                <Body>{animalLabels[item.animal_type]} · {needLabels[item.need_type]}</Body>
                <Badge label={formatDate(item.completed_at)} />
              </Row>
              <Muted>{item.note ? `Notun: ${item.note}` : item.description || "Açıklama yok"}</Muted>
              <Button label="📷 Fotoğrafı Gör" kind="secondary" onPress={() => showPhoto(item.id)} loading={photoLoading === item.id} />
            </Card>
          ))}

          {data.history.length ? (
            <>
              <Heading>Puan Geçmişi</Heading>
              {data.history.map((item) => (
                <Card key={item.id} style={styles.history}>
                  <Muted>{item.reason} · {formatDate(item.created_at)}</Muted>
                  <Badge label={`+${item.points} puan`} />
                </Card>
              ))}
            </>
          ) : null}
          <Button label="Yenile" kind="secondary" onPress={reload} loading={loading} />
        </>
      ) : null}

      <Modal visible={!!photo} transparent animationType="fade" onRequestClose={() => setPhoto("")}>
        <Pressable style={styles.overlay} onPress={() => setPhoto("")} accessibilityLabel="Fotoğrafı kapat">
          {photo ? <Image source={{ uri: photo }} style={styles.photo} resizeMode="contain" /> : null}
          <View><Button label="Kapat" kind="secondary" onPress={() => setPhoto("")} /></View>
        </Pressable>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  history: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 10 },
  overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.85)", justifyContent: "center", alignItems: "center", padding: 18 },
  photo: { width: "100%", height: "75%" },
});
