import type { ImagePickerAsset } from "expo-image-picker";
import React, { useState } from "react";
import { Image } from "react-native";
import { apiRequest, mediaUrl, uploadPhotoRequest } from "../services/api";
import { formatDate } from "../utils/labels";
import { useLoad } from "../utils/useLoad";
import PhotoPicker from "./PhotoPicker";
import { Body, Button, Card, ConfirmModal, Field, Heading, LoadState, Message, Muted } from "./ui";
import { createStyles } from "../theme";

type Nest = { id: number; note: string | null; photo_url: string | null; placed_by: string; created_at: string; can_remove: boolean };

/** Noktadaki yuvalar ve yeni yuva ekleme. */
export default function NestSection({ pointId, onChanged }: { pointId: number; onChanged: () => void }) {
  const styles = useStyles();
  const { data, loading, error, reload } = useLoad<Nest[]>(() => apiRequest(`/feeding-points/${pointId}/nests`), [pointId]);
  const [adding, setAdding] = useState(false);
  const [photo, setPhoto] = useState<ImagePickerAsset | null>(null);
  const [note, setNote] = useState("");
  const [removing, setRemoving] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [failure, setFailure] = useState("");

  const run = async (action: () => Promise<string>) => {
    setBusy(true);
    setMessage("");
    setFailure("");
    try {
      setMessage(await action());
      setAdding(false);
      setPhoto(null);
      setNote("");
    } catch (e: any) {
      setFailure(e?.message || "İşlem tamamlanamadı.");
    } finally {
      setBusy(false);
      setRemoving(null);
      reload();
      onChanged();
    }
  };

  const place = () => run(async () => {
    const result = await uploadPhotoRequest(`/feeding-points/${pointId}/nests`, photo!.uri, photo!.fileName || "yuva.jpg", photo!.mimeType || "image/jpeg", note);
    return `Yuva eklendi! 🏠${result.new_badges.length ? ` Yeni rozet: ${result.new_badges.join(", ")}` : ""}`;
  });

  return (
    <>
      <Heading>🏠 Yuvalar{data?.length ? ` (${data.length})` : ""}</Heading>
      <LoadState loading={loading && !data} error={error} onRetry={reload} />
      {data?.length === 0 ? <Muted>Bu noktada henüz yuva yok.</Muted> : null}
      {data?.map((nest) => (
        <Card key={nest.id}>
          {nest.photo_url ? <Image source={{ uri: mediaUrl(nest.photo_url) }} style={styles.photo} resizeMode="cover" /> : null}
          {nest.note ? <Body>{nest.note}</Body> : null}
          <Muted>{nest.placed_by} · {formatDate(nest.created_at)}</Muted>
          {nest.can_remove ? <Button label="Yuvayı Kaldır" kind="secondary" onPress={() => setRemoving(nest.id)} disabled={busy} /> : null}
        </Card>
      ))}
      <Message text={message} />
      <Message text={failure} kind="error" />
      {adding ? (
        <Card>
          <Heading first>Buraya Yuva Koydum</Heading>
          <PhotoPicker photo={photo} onChange={setPhoto} />
          <Field label="Not (isteğe bağlı)" value={note} onChangeText={setNote} multiline maxLength={500} placeholder="Örneğin: İçine saman koydum, ağacın dibinde." />
          <Button label="Yuvayı Ekle" onPress={place} loading={busy} disabled={!photo} />
          {!photo ? <Muted>Eklemek için yuvanın fotoğrafını seç. Fotoğraf herkese görünür.</Muted> : null}
          <Button label="Vazgeç" kind="secondary" onPress={() => setAdding(false)} disabled={busy} />
        </Card>
      ) : (
        <Button label="🏠 Buraya Yuva Koy" kind="secondary" onPress={() => { setAdding(true); setMessage(""); }} />
      )}
      <ConfirmModal visible={removing !== null} title="Yuvayı kaldır" text="Yuva bu noktadan kaldırılır." confirmLabel="Kaldır" danger loading={busy}
        onCancel={() => setRemoving(null)}
        onConfirm={() => run(async () => { await apiRequest(`/nests/${removing}/remove`, "POST"); return "Yuva kaldırıldı."; })} />
    </>
  );
}

const useStyles = createStyles((colors) => ({ photo: { width: "100%", height: 170, borderRadius: 12, backgroundColor: colors.raised } }));
