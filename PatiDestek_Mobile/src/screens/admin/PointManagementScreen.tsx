import React, { useState } from "react";
import { Image } from "react-native";
import { Badge, Body, Button, Card, Chips, ConfirmModal, Heading, LoadState, Message, Muted, Row, Screen } from "../../components/ui";
import { apiRequest, mediaUrl } from "../../services/api";
import { openDirections } from "../../utils/device";
import { animalLabels, formatDate, needLabels, pointStatus } from "../../utils/labels";
import { useLoad } from "../../utils/useLoad";
import { createStyles } from "../../theme";

type ManagedPoint = {
  id: number; animal_type: string; need_type: string; status: string; description: string | null; photo_url: string | null;
  latitude: number; longitude: number; creator_name: string | null; claimed_by_name: string | null; created_at: string;
};
type Action = "hide" | "restore" | "release";

const actions: Record<Action, { title: string; text: string; label: string; done: string }> = {
  hide: { title: "Noktayı gizle", text: "Nokta haritadan kaldırılır. İstediğinde yeniden açabilirsin.", label: "Gizle", done: "Nokta gizlendi." },
  restore: { title: "Noktayı yeniden aç", text: "Nokta haritada yeniden görünür.", label: "Yeniden Aç", done: "Nokta yeniden açıldı." },
  release: { title: "Noktayı boşa çıkar", text: "Üstlenen gönüllünün kaydı kaldırılır ve nokta başkalarına açılır.", label: "Boşa Çıkar", done: "Nokta yeniden yardım bekliyor." },
};

export default function PointManagementScreen() {
  const styles = useStyles();
  const [status, setStatus] = useState("all");
  const { data, loading, error, reload } = useLoad<ManagedPoint[]>(() => apiRequest(`/moderation/points?status=${status}`), [status]);
  const [pending, setPending] = useState<{ id: number; action: Action } | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  const [message, setMessage] = useState("");

  const apply = async () => {
    if (!pending) return;
    setBusy(true);
    setFailure("");
    setMessage("");
    try {
      await apiRequest(`/moderation/points/${pending.id}/${pending.action}`, "POST");
      setMessage(actions[pending.action].done);
    } catch (e: any) {
      setFailure(e?.message || "İşlem tamamlanamadı.");
    } finally {
      setBusy(false);
      setPending(null);
      reload();
    }
  };

  const dialog = pending ? actions[pending.action] : null;

  return (
    <Screen title="Besleme Noktaları" subtitle="Gizli olanlar dahil tüm noktalar">
      <Row style={{ marginTop: 14 }}>
        <Chips value={status} onChange={setStatus} options={[
          { value: "all", label: "Tümü" }, { value: "needed", label: "Bekleyen" }, { value: "claimed", label: "Üstlenilen" },
          { value: "fed", label: "Tamamlanan" }, { value: "hidden", label: "Gizli" },
        ]} />
      </Row>
      <Message text={message} />
      <Message text={failure} kind="error" />
      <LoadState loading={loading} error={error} onRetry={reload} empty={data?.length === 0 && "Bu durumda besleme noktası yok."} />
      {!loading && !error ? data?.map((p) => (
        <Card key={p.id}>
          {p.photo_url ? <Image source={{ uri: mediaUrl(p.photo_url) }} style={styles.photo} resizeMode="cover" /> : null}
          <Heading first={!p.photo_url}>{animalLabels[p.animal_type]} · {needLabels[p.need_type]}</Heading>
          <Badge label={pointStatus[p.status]?.label ?? p.status} color={pointStatus[p.status]?.color} />
          <Body>{p.description || "Açıklama yok"}</Body>
          <Muted>
            Nokta #{p.id} · Ekleyen: {p.creator_name ?? "-"} · {formatDate(p.created_at)}
            {p.claimed_by_name ? ` · Üstlenen: ${p.claimed_by_name}` : ""}
          </Muted>
          <Row>
            <Button label="Konumu Aç" kind="secondary" onPress={() => openDirections(p)} style={styles.action} />
            {p.status === "claimed" ? (
              <Button label="Boşa Çıkar" kind="secondary" onPress={() => setPending({ id: p.id, action: "release" })} style={styles.action} />
            ) : null}
            {p.status === "hidden" ? (
              <Button label="Yeniden Aç" onPress={() => setPending({ id: p.id, action: "restore" })} style={styles.action} />
            ) : (
              <Button label="Gizle" kind="danger" onPress={() => setPending({ id: p.id, action: "hide" })} style={styles.action} />
            )}
          </Row>
        </Card>
      )) : null}
      <ConfirmModal
        visible={!!dialog} title={dialog?.title ?? ""} text={dialog?.text ?? ""} confirmLabel={dialog?.label ?? ""}
        danger={pending?.action === "hide"} loading={busy} onConfirm={apply} onCancel={() => setPending(null)}
      />
    </Screen>
  );
}

const useStyles = createStyles((colors) => ({
  photo: { width: "100%", height: 150, borderRadius: 12, backgroundColor: colors.raised },
  action: { flex: 1, minWidth: 110 },
}));
