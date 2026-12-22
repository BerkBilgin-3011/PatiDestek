import React, { useState } from "react";
import { View } from "react-native";
import Avatar from "../../components/Avatar";
import LocationPicker from "../../components/LocationPicker";
import { Body, Button, Card, Chips, Field, Label, LoadState, Message, Muted, Screen } from "../../components/ui";
import { apiRequest } from "../../services/api";
import type { Campaign, CurrentUser, Navigate, Permissions } from "../../types";
import type { Coordinates } from "../../utils/device";
import { formatDate, priorityOptions, taskTypeOptions } from "../../utils/labels";
import { useLoad } from "../../utils/useLoad";
import { createStyles } from "../../theme";

type Volunteer = { id: number; full_name: string; avatar: string; volunteer_level: string; pending_tasks: number };

const KEEP = "keep";
const dueOptions = [
  { value: "", label: "Yok" },
  { value: "0", label: "Bugün" },
  { value: "1", label: "Yarın" },
  { value: "3", label: "3 gün" },
  { value: "7", label: "1 hafta" },
];

function endOfDay(daysFromNow: number): string {
  const date = new Date();
  date.setDate(date.getDate() + daysFromNow);
  date.setHours(23, 59, 0, 0);
  return date.toISOString();
}

export default function TaskFormScreen({ draftId, user, permissions, navigate }: {
  draftId?: number; user: CurrentUser; permissions: Permissions; navigate: Navigate;
}) {
  const draft = useLoad<Campaign | null>(() => (draftId ? apiRequest(`/campaigns/${draftId}`) : Promise.resolve(null)), [draftId]);

  if (!permissions.can_assign_tasks) {
    return (
      <Screen title="Görev Oluştur">
        <Message text="Bu özellik yalnızca yetkili moderatörler tarafından kullanılabilir." />
      </Screen>
    );
  }
  if (draftId && !draft.data) {
    return <Screen title="Taslağı Düzenle"><LoadState loading={draft.loading} error={draft.error} onRetry={draft.reload} /></Screen>;
  }
  return <TaskForm key={draftId ?? "new"} draft={draftId ? draft.data : null} canPublish={user.role === "admin" || user.role === "super_admin"} navigate={navigate} />;
}

function TaskForm({ draft, canPublish, navigate }: { draft: Campaign | null; canPublish: boolean; navigate: Navigate }) {
  const [target, setTarget] = useState(canPublish ? "everyone" : "one");
  const [title, setTitle] = useState(draft?.title ?? "");
  const [description, setDescription] = useState(draft?.description ?? "");
  const [type, setType] = useState(draft?.task_type ?? "food");
  const [priority, setPriority] = useState(draft?.priority ?? "normal");
  const [due, setDue] = useState(draft?.due_date ? KEEP : "");
  const [capacity, setCapacity] = useState(draft?.capacity ? String(draft.capacity) : "");
  const [locationName, setLocationName] = useState(draft?.location_name ?? "");
  const [location, setLocation] = useState<Coordinates | null>(
    draft?.latitude != null && draft.longitude != null ? { latitude: draft.latitude, longitude: draft.longitude } : null);
  const [volunteerId, setVolunteerId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const everyone = target === "everyone";

  const submit = async () => {
    if (title.trim().length < 3) return setError("Görev başlığını yaz (en az 3 karakter).");
    if (description.trim().length < 3) return setError("Görev açıklamasını yaz (en az 3 karakter).");
    if (!locationName.trim() && !location) return setError("Görev konumunu yaz veya haritadan seç.");
    if (!everyone && !volunteerId) return setError("Görevi atayacağın gönüllüyü seç.");
    const limit = capacity.trim() ? Number(capacity) : null;
    if (everyone && limit !== null && !(Number.isInteger(limit) && limit >= 1 && limit <= 1000)) {
      return setError("Kontenjan 1 ile 1000 arasında bir sayı olmalı.");
    }
    setSaving(true);
    setError("");
    const task = {
      title: title.trim(), description: description.trim(), task_type: type, priority,
      due_date: due === KEEP ? draft!.due_date : due ? endOfDay(Number(due)) : null,
      location_name: locationName.trim() || null, latitude: location?.latitude ?? null, longitude: location?.longitude ?? null,
    };
    try {
      if (everyone) {
        await apiRequest(draft ? `/admin/campaigns/${draft.id}` : "/admin/campaigns", draft ? "PUT" : "POST", { ...task, capacity: limit });
        navigate("manageCampaigns", undefined, { replace: true });
      } else {
        await apiRequest("/moderator/tasks", "POST", { ...task, assigned_to: volunteerId });
        navigate("manageTasks", undefined, { replace: true });
      }
    } catch (e: any) {
      setError(e?.message || "Görev kaydedilemedi.");
      setSaving(false);
    }
  };

  return (
    <Screen
      title={draft ? "Taslağı Düzenle" : "Görev Oluştur 📋"}
      subtitle={everyone ? "Görev önce taslak olarak kaydedilir. Yayınladığında tüm kullanıcılara bildirim gider." : "Görevi tanımla ve bir gönüllüye ata."}
    >
      {canPublish && !draft ? (
        <>
          <Label>Görev kime?</Label>
          <Chips options={[{ value: "everyone", label: "📣 Herkese yayınla" }, { value: "one", label: "👤 Bir gönüllüye ata" }]} value={target} onChange={setTarget} />
        </>
      ) : null}
      <Label>Görev türü</Label>
      <Chips options={taskTypeOptions} value={type} onChange={setType} />
      <Field label="Görev başlığı" value={title} onChangeText={setTitle} maxLength={150} placeholder="Örneğin: Parktaki kedileri besle" />
      <Field label="Görev açıklaması" value={description} onChangeText={setDescription} maxLength={2000} multiline placeholder="Ne yapılması gerektiğini yaz." />
      <Label>Öncelik</Label>
      <Chips options={priorityOptions} value={priority} onChange={setPriority} />
      <Label>Son tarih</Label>
      <Chips options={draft?.due_date ? [{ value: KEEP, label: formatDate(draft.due_date) }, ...dueOptions] : dueOptions} value={due} onChange={setDue} />
      <LocationPicker label="Görev konumu" value={location} onChange={setLocation} address={locationName} onAddressChange={setLocationName} />

      {everyone ? (
        <Field label="Kontenjan (isteğe bağlı)" value={capacity} onChangeText={setCapacity} keyboardType="number-pad" maxLength={4}
          placeholder="Boş bırakırsan sınırsız" hint="En fazla kaç kişi katılabilsin?" />
      ) : (
        <VolunteerSelect value={volunteerId} onChange={setVolunteerId} />
      )}

      <Message text={error} kind="error" />
      <Button label={everyone ? "Taslağı Kaydet" : "Görevi Oluştur"} onPress={submit} loading={saving} style={{ marginTop: 22 }} />
    </Screen>
  );
}

function Person({ volunteer, chosen }: { volunteer: Volunteer; chosen?: boolean }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      <Avatar name={volunteer.avatar} size={44} />
      <View style={{ flex: 1 }}>
        <Body>{chosen ? "✓ " : ""}{volunteer.full_name}</Body>
        <Muted>{volunteer.volunteer_level} · {volunteer.pending_tasks} açık görev</Muted>
      </View>
    </View>
  );
}

function VolunteerSelect({ value, onChange }: { value: number | null; onChange: (id: number | null) => void }) {
  const styles = useStyles();
  const { data, loading, error, reload } = useLoad<Volunteer[]>(() => apiRequest("/moderator/volunteers"), []);
  const [search, setSearch] = useState("");
  const selected = data?.find((v) => v.id === value);
  const query = search.trim().toLocaleLowerCase("tr-TR");
  const matches = (data ?? []).filter((v) => v.full_name.toLocaleLowerCase("tr-TR").includes(query));

  return (
    <>
      <Label>Görev atanacak gönüllü</Label>
      <LoadState loading={loading && !data} error={error} onRetry={reload} empty={data?.length === 0 && "Görev atanabilecek aktif gönüllü yok."} />
      {selected ? (
        <Card style={styles.selected}>
          <Person volunteer={selected} chosen />
          <Button label="Değiştir" kind="secondary" onPress={() => onChange(null)} />
        </Card>
      ) : data?.length ? (
        <>
          <Field label="Gönüllü ara" value={search} onChangeText={setSearch} placeholder="İsim yaz" autoCorrect={false} />
          {matches.slice(0, 8).map((v) => (
            <Card key={v.id} onPress={() => onChange(v.id)}>
              <Person volunteer={v} />
            </Card>
          ))}
          {matches.length === 0 ? <Muted>Bu isimde gönüllü bulunamadı.</Muted> : null}
          {matches.length > 8 ? <Muted>{matches.length - 8} gönüllü daha var. Bulmak için isim yaz.</Muted> : null}
        </>
      ) : null}
    </>
  );
}

const useStyles = createStyles((colors) => ({ selected: { borderColor: colors.accent, borderWidth: 2, marginTop: 0 } }));
