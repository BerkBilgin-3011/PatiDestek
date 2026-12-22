import type { ImagePickerAsset } from "expo-image-picker";
import React, { useState } from "react";
import { Image } from "react-native";
import { apiRequest, mediaUrl, uploadPhotoRequest } from "../services/api";
import type { FeedingPoint } from "../types";
import { openDirections } from "../utils/device";
import { animalLabels, formatDate, needLabels, pointStatus, reportReasons } from "../utils/labels";
import { useLoad } from "../utils/useLoad";
import NestSection from "./NestSection";
import PhotoPicker from "./PhotoPicker";
import { Badge, Body, Button, Card, Chips, ConfirmModal, Field, Heading, LoadState, Message, Muted, Row } from "./ui";
import { createStyles } from "../theme";

export default function PointDetail({ id, onClose, onChanged, onEdit }: {
  id: number; onClose: () => void; onChanged: () => void; onEdit: () => void;
}) {
  const styles = useStyles();
  const { data: point, loading, error, reload } = useLoad<FeedingPoint>(() => apiRequest(`/feeding-points/${id}`), [id]);
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const [failure, setFailure] = useState("");
  const [photo, setPhoto] = useState<ImagePickerAsset | null>(null);
  const [note, setNote] = useState("");
  const [leaving, setLeaving] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [reason, setReason] = useState(reportReasons[0].value);
  const [details, setDetails] = useState("");

  const run = async (name: string, action: () => Promise<string>) => {
    setBusy(name);
    setMessage("");
    setFailure("");
    try {
      setMessage(await action());
      return true;
    } catch (e: any) {
      setFailure(e?.message || "İşlem tamamlanamadı.");
      return false;
    } finally {
      setBusy("");
      reload();
      onChanged();
    }
  };

  const claim = () => run("claim", async () => {
    await apiRequest(`/feeding-points/${id}/claim`, "POST");
    return "Bu noktayı üstlendin. İşin bitince fotoğraf ekleyip tamamla.";
  });

  const giveUp = () => run("unclaim", async () => {
    await apiRequest(`/feeding-points/${id}/unclaim`, "POST");
    setLeaving(false);
    setPhoto(null);
    return "Bu noktayı bıraktın. Başka bir gönüllü üstlenebilir.";
  });

  const reopen = () => run("reopen", async () => {
    await apiRequest(`/feeding-points/${id}/reopen`, "POST");
    return "Nokta yeniden yardıma açıldı.";
  });

  const remove = async () => {
    setBusy("remove");
    setFailure("");
    try {
      await apiRequest(`/feeding-points/${id}`, "DELETE");
      onChanged();
      onClose();
    } catch (e: any) {
      setRemoving(false);
      setFailure(e?.message || "Nokta kaldırılamadı.");
    } finally {
      setBusy("");
    }
  };

  const complete = () => run("complete", async () => {
    const result = await uploadPhotoRequest(
      `/feeding-points/${id}/complete`, photo!.uri, photo!.fileName || `besleme-${id}.jpg`, photo!.mimeType || "image/jpeg", note,
    );
    setPhoto(null);
    setNote("");
    if (!result.points_awarded) return "Tamamlandı, teşekkürler! Kendi eklediğin nokta olduğu için puan ve rozet kazandırmaz.";
    return `Tamamlandı! ${result.points_awarded} puan kazandın.${result.new_badges.length ? ` 🏅 Yeni rozet: ${result.new_badges.join(", ")}` : ""}`;
  });

  const report = async () => {
    const sent = await run("report", async () => {
      await apiRequest("/reports", "POST", { point_id: id, reason, details: details.trim() || null });
      return "Bildirimin yetkililere iletildi. Teşekkürler.";
    });
    if (sent) {
      setReporting(false);
      setDetails("");
    }
  };

  if (!point) {
    return (
      <>
        <LoadState loading={loading} error={error} onRetry={reload} />
        <Button label="Listeye Dön" kind="secondary" onPress={onClose} />
      </>
    );
  }

  const exact = point.exact_latitude != null && point.exact_longitude != null;
  const status = pointStatus[point.status];
  const isNest = point.need_type === "nest";

  return (
    <>
      <Heading>{animalLabels[point.animal_type]} · {needLabels[point.need_type]}</Heading>
      <Badge label={point.claimed_by_me ? "Sen üstlendin" : status?.label ?? point.status} color={status?.color} />
      {point.photo_url ? <Image source={{ uri: mediaUrl(point.photo_url) }} style={styles.photo} resizeMode="cover" /> : null}
      <Body>{point.description || "Açıklama yok."}</Body>
      <Muted>Nokta #{point.id} · {formatDate(point.created_at)}</Muted>

      <Message text={message} />
      <Message text={failure} kind="error" />

      {point.is_mine && point.status !== "fed" ? <Muted>Bu noktayı sen ekledin. Tamamlayabilirsin ama puan ve rozet kazandırmaz.</Muted> : null}
      {point.can_reopen ? (
        <Button label="🔄 Yeniden Yardım Gerekiyor" onPress={reopen} loading={busy === "reopen"} disabled={!!busy} />
      ) : null}
      {point.status === "needed" ? (
        <Button label="🐾 Yardımı Üstlen" onPress={claim} loading={busy === "claim"} disabled={!!busy} />
      ) : null}

      {point.claimed_by_me ? (
        <Card>
          <Heading first>{isNest ? "Yuvayı Tamamla" : "Beslemeyi Tamamla"}</Heading>
          <PhotoPicker photo={photo} onChange={setPhoto} />
          <Field label="Not (isteğe bağlı)" value={note} onChangeText={setNote} multiline maxLength={500} placeholder="Neler bıraktın, hayvanların durumu nasıldı?" />
          <Button label={isNest ? "Yuvayı Tamamla" : "Beslemeyi Tamamla"} onPress={complete} loading={busy === "complete"} disabled={!photo || !!busy} />
          {!photo ? <Muted>Tamamlamak için bir fotoğraf ekle.</Muted> : null}
          <Button label="Vazgeç, Başkası Üstlensin" kind="secondary" onPress={() => setLeaving(true)} disabled={!!busy} />
        </Card>
      ) : null}

      <Button
        label="📍 Yol Tarifi Al" kind="secondary"
        onPress={() => openDirections({
          latitude: exact ? point.exact_latitude! : point.approximate_latitude,
          longitude: exact ? point.exact_longitude! : point.approximate_longitude,
        })}
      />
      <ConfirmModal
        visible={leaving} title="Noktayı bırak" text="Bu nokta yeniden yardıma açılacak ve başka bir gönüllü üstlenebilecek."
        confirmLabel="Noktayı Bırak" loading={busy === "unclaim"} onConfirm={giveUp} onCancel={() => setLeaving(false)}
      />
      {!exact ? <Muted>Konum yaklaşıktır. Kesin konum, e-postasını doğrulayan gönüllülere gösterilir.</Muted> : null}

      {point.is_mine && point.status !== "claimed" ? (
        <Row>
          <Button label="✏️ Düzenle" kind="secondary" onPress={onEdit} disabled={!!busy} style={styles.half} />
          <Button label="🗑️ Kaldır" kind="secondary" onPress={() => setRemoving(true)} disabled={!!busy} style={styles.half} />
        </Row>
      ) : null}
      <ConfirmModal
        visible={removing} danger title="Noktayı kaldır" text="Bu nokta haritadan kaldırılacak. Geri getiremezsin." confirmLabel="Kaldır"
        loading={busy === "remove"} onConfirm={remove} onCancel={() => setRemoving(false)}
      />

      <NestSection pointId={id} onChanged={onChanged} />

      {reporting ? (
        <Card>
          <Heading first>Sorun Bildir</Heading>
          <Chips options={reportReasons} value={reason} onChange={setReason} />
          <Field label="Açıklama (isteğe bağlı)" value={details} onChangeText={setDetails} multiline maxLength={1000} />
          <Button label="Gönder" onPress={report} loading={busy === "report"} disabled={!!busy} />
          <Button label="Vazgeç" kind="secondary" onPress={() => setReporting(false)} />
        </Card>
      ) : (
        <Button label="⚠️ Sorun Bildir" kind="secondary" onPress={() => setReporting(true)} />
      )}
    </>
  );
}

const useStyles = createStyles((colors) => ({
  half: { flex: 1 },
  photo: { width: "100%", height: 200, borderRadius: 13, marginTop: 12, backgroundColor: colors.raised },
}));
