import React, { useEffect, useState } from "react";
import { Image, Text, View } from "react-native";
import PointsMap from "../../components/PointsMap";
import { Badge, Body, Button, Card, ConfirmModal, Field, Heading, LoadState, Message, Muted, Row, Screen } from "../../components/ui";
import { apiRequest, fetchAuthenticatedImage } from "../../services/api";
import { createStyles, markers, tones } from "../../theme";
import type { CurrentUser, EmergencyDetail, Permissions } from "../../types";
import { openDirections } from "../../utils/device";
import { animalLabels, emergencyStatus, formatDate, incidentLabels, timeAgo, urgencyLabels } from "../../utils/labels";
import { useLoad } from "../../utils/useLoad";

const steps = ["Çağrı açıldı", "Yardım yolda", "Çözüldü"];
type Pending = { title: string; text: string; label: string; danger?: boolean; run: () => Promise<unknown>; done: string };

export default function EmergencyDetailScreen({ id, user, permissions }: { id: number; user: CurrentUser; permissions: Permissions }) {
  const styles = useStyles();
  const { data: item, loading, error, reload } = useLoad<EmergencyDetail>(() => apiRequest(`/emergencies/${id}`), [id]);
  const [photo, setPhoto] = useState("");
  const [pending, setPending] = useState<Pending | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [message, setMessage] = useState("");
  const [failure, setFailure] = useState("");
  const [assigning, setAssigning] = useState(false);

  const active = item?.status === "open" || item?.status === "in_progress";

  // Açık çağrı ekranda beklerken kendiliğinden güncellenir.
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(reload, 15000);
    return () => clearInterval(timer);
  }, [active, reload]);

  useEffect(() => {
    if (!item?.has_photo) return;
    let current = true;
    fetchAuthenticatedImage(`/emergencies/${id}/photo`).then((uri) => current && setPhoto(uri)).catch(() => {});
    return () => { current = false; };
  }, [id, item?.has_photo]);

  if (!item) {
    return <Screen title="Yardım Çağrısı"><LoadState loading={loading} error={error} onRetry={reload} /></Screen>;
  }

  const run = async (action: () => Promise<unknown>, done: string) => {
    setBusy(true);
    setMessage("");
    setFailure("");
    try {
      await action();
      setMessage(done);
      setNote("");
      setAssigning(false);
    } catch (e: any) {
      setFailure(e?.message || "İşlem tamamlanamadı.");
    } finally {
      setBusy(false);
      setPending(null);
      reload();
    }
  };
  const post = (path: string, body?: unknown) => () => apiRequest(`/emergencies/${id}/${path}`, "POST", body);
  const setStatus = (status: string) => () => apiRequest(`/emergencies/${id}/status`, "PATCH", { status, note: note.trim() });

  const status = emergencyStatus[item.status];
  const step = item.status === "resolved" ? 2 : item.status === "in_progress" ? 1 : 0;
  const canRespond = item.status === "open" && !item.is_mine && user.is_verified && user.trust_level >= 2;

  return (
    <Screen title={incidentLabels[item.incident_type]} subtitle={`${animalLabels[item.animal_type] ?? "Hayvan türü bilinmiyor"} · ${timeAgo(item.created_at)}`}>
      <Row style={{ marginTop: 12 }}>
        <Badge label={status.label} color={status.color} />
        <Badge label={`Aciliyet: ${urgencyLabels[item.urgency]}`} color={tones.orange} />
      </Row>

      {item.status !== "cancelled" ? (
        <View style={styles.steps} accessible accessibilityLabel={`Durum: ${steps[step]}`}>
          {steps.map((label, index) => (
            <View key={label} style={styles.step}>
              <View style={[styles.stepBar, index <= step && { backgroundColor: status.color }]} />
              <Text style={[styles.stepText, index === step && styles.stepActive]}>{label}</Text>
            </View>
          ))}
        </View>
      ) : null}

      <Message text={message} />
      <Message text={failure} kind="error" />
      {photo ? <Image source={{ uri: photo }} style={styles.photo} resizeMode="cover" /> : null}
      <Body>{item.description}</Body>
      {item.reporter_name ? <Muted>Bildiren: {item.reporter_name}</Muted> : null}
      {item.responder_name ? <Body>🚑 {item.is_responder ? "Bu çağrıya sen gidiyorsun." : `${item.responder_name} ilgileniyor.`}</Body> : null}

      {canRespond ? (
        <Button label="🙋 Ben Gidiyorum" onPress={() => setPending({
          title: "Yola çıkıyor musun?", label: "Gidiyorum", run: post("respond"), done: "Teşekkürler! Kesin konum aşağıda açıldı.",
          text: "Çağrıyı üstlenince kesin konumu görürsün ve bildiren kişiye haber gider. Gidemezsen çağrıyı hemen bırak.",
        })} style={styles.main} />
      ) : null}

      {item.is_responder && item.status === "in_progress" ? (
        <Card>
          <Heading first>Çağrıyı Sonuçlandır</Heading>
          <Field label="Ne yaptın?" value={note} onChangeText={setNote} multiline maxLength={1000} placeholder="Örneğin: Veterinere götürdüm, tedavisi başladı." />
          <Button label="✅ Çözüldü" onPress={() => run(post("complete", { note: note.trim() }), "Harikasın! Çağrı çözüldü.")} loading={busy} disabled={note.trim().length < 3} />
          <Button label="Gidemiyorum" kind="secondary" disabled={busy} onPress={() => setPending({
            title: "Çağrıyı bırak", label: "Bırak", danger: true, run: post("withdraw"), done: "Çağrı yeniden yardım bekliyor.",
            text: "Çağrı yeniden açılır ve gönüllülere tekrar bildirim gider.",
          })} />
        </Card>
      ) : null}

      <Heading>Konum</Heading>
      {item.location_name ? <Body>📍 {item.location_name}</Body> : null}
      <View style={styles.map}>
        <PointsMap markers={[{ id: `e${item.id}`, latitude: item.latitude, longitude: item.longitude, color: markers.red, icon: "🚨", title: incidentLabels[item.incident_type] }]} />
      </View>
      {!item.is_exact ? <Muted>Konum yaklaşıktır. Çağrıyı üstlenen kişi kesin konumu görür.</Muted> : null}
      <Button label="📍 Yol Tarifi Al" kind="secondary" onPress={() => openDirections(item)} />

      <Heading>Neler Oldu?</Heading>
      {item.history.map((h) => (
        <View key={h.id} style={styles.event}>
          <View style={styles.eventDot} />
          <View style={{ flex: 1 }}>
            <Text style={styles.eventText}>{h.note}</Text>
            <Muted>{h.actor_name} · {formatDate(h.created_at, true)}</Muted>
          </View>
        </View>
      ))}

      {item.is_mine && active ? (
        <Button label="Çağrıyı İptal Et" kind="secondary" disabled={busy} onPress={() => setPending({
          title: "Çağrıyı iptal et", label: "İptal Et", danger: true, run: post("cancel"), done: "Çağrı iptal edildi.",
          text: "Yardıma artık gerek yoksa çağrıyı kapat. Yola çıkan varsa haber verilir.",
        })} />
      ) : null}

      {item.can_manage && active ? (
        <Card>
          <Heading first>Yetkili İşlemleri</Heading>
          {!item.is_responder ? <Field label="Not (isteğe bağlı)" value={note} onChangeText={setNote} maxLength={1000} /> : null}
          {permissions.can_assign_tasks ? (
            assigning
              ? <VolunteerPicker onPick={(volunteer) => run(post("assign", { volunteer_id: volunteer, note: note.trim() }), "Gönüllü görevlendirildi.")} disabled={busy} />
              : <Button label={item.responder_id ? "Başka Gönüllü Ata" : "Gönüllü Ata"} kind="secondary" onPress={() => setAssigning(true)} disabled={busy} />
          ) : null}
          <Row>
            <Button label="Asılsız" kind="secondary" style={{ flex: 1 }} disabled={busy} onPress={() => setPending({
              title: "Çağrıyı kapat", label: "Kapat", danger: true, run: setStatus("cancelled"), done: "Çağrı kapatıldı.",
              text: "Çağrı iptal edildi olarak kapanır ve ilgili kişilere haber verilir.",
            })} />
            <Button label="Çözüldü" style={{ flex: 1 }} onPress={() => run(setStatus("resolved"), "Çağrı çözüldü olarak kapatıldı.")} disabled={busy} />
          </Row>
        </Card>
      ) : null}

      <ConfirmModal visible={!!pending} title={pending?.title ?? ""} text={pending?.text ?? ""} confirmLabel={pending?.label ?? ""}
        danger={pending?.danger} loading={busy} onCancel={() => setPending(null)} onConfirm={() => pending && run(pending.run, pending.done)} />
    </Screen>
  );
}

function VolunteerPicker({ onPick, disabled }: { onPick: (id: number) => void; disabled: boolean }) {
  const { data, loading, error, reload } = useLoad<{ id: number; full_name: string; pending_tasks: number }[]>(() => apiRequest("/moderator/volunteers"), []);
  return (
    <>
      <LoadState loading={loading && !data} error={error} onRetry={reload} empty={data?.length === 0 && "Aktif gönüllü yok."} />
      {data?.map((v) => (
        <Card key={v.id} onPress={disabled ? undefined : () => onPick(v.id)}>
          <Body>{v.full_name}</Body>
          <Muted>{v.pending_tasks} açık görev</Muted>
        </Card>
      ))}
    </>
  );
}

const useStyles = createStyles((colors) => ({
  main: { minHeight: 56, marginTop: 16 },
  steps: { flexDirection: "row", gap: 8, marginTop: 18 },
  step: { flex: 1 },
  stepBar: { height: 7, borderRadius: 4, backgroundColor: colors.border },
  stepText: { fontSize: 12, color: colors.muted, marginTop: 6, textAlign: "center" },
  stepActive: { color: colors.text, fontWeight: "900" },
  photo: { width: "100%", height: 220, borderRadius: 14, marginTop: 14, backgroundColor: colors.raised },
  map: { height: 220, borderRadius: 14, overflow: "hidden", marginTop: 8 },
  event: { flexDirection: "row", gap: 12, marginBottom: 14 },
  eventDot: { width: 11, height: 11, borderRadius: 6, backgroundColor: colors.accent, marginTop: 5 },
  eventText: { fontSize: 14, color: colors.text, lineHeight: 20 },
}));
