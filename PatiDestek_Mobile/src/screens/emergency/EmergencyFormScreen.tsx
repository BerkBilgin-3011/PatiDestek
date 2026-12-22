import type { ImagePickerAsset } from "expo-image-picker";
import React, { useState } from "react";
import LocationPicker from "../../components/LocationPicker";
import PhotoPicker from "../../components/PhotoPicker";
import { Button, Chips, Field, Label, Message, Screen } from "../../components/ui";
import { apiRequest, uploadPhotoRequest } from "../../services/api";
import type { Navigate } from "../../types";
import type { Coordinates } from "../../utils/device";
import { animalOptions, incidentOptions, urgencyOptions } from "../../utils/labels";

const animals = [...animalOptions.filter((a) => a.value !== "mixed"), { value: "unknown", label: "❔ Diğer" }];

export default function EmergencyFormScreen({ navigate }: { navigate: Navigate }) {
  const [incident, setIncident] = useState("injured");
  const [animal, setAnimal] = useState("cat");
  const [urgency, setUrgency] = useState("high");
  const [description, setDescription] = useState("");
  const [address, setAddress] = useState("");
  const [location, setLocation] = useState<Coordinates | null>(null);
  const [photo, setPhoto] = useState<ImagePickerAsset | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const submit = async () => {
    if (!location) return setError("Yardımın doğru yere gelmesi için konumu seç.");
    if (description.trim().length < 10) return setError("Ne olduğunu biraz daha anlat (en az 10 karakter).");
    setSaving(true);
    setError("");
    try {
      const created = await apiRequest("/emergencies", "POST", {
        incident_type: incident, animal_type: animal, urgency, description: description.trim(),
        location_name: address.trim() || null, ...location,
      });
      // Çağrı açıldı; fotoğraf yüklenemese bile yardım gecikmesin.
      if (photo) {
        await uploadPhotoRequest(
          `/emergencies/${created.id}/photo`, photo.uri, photo.fileName || "acil.jpg", photo.mimeType || "image/jpeg",
        ).catch(() => {});
      }
      navigate("emergencyDetail", { id: created.id }, { replace: true });
    } catch (e: any) {
      setError(e?.message || "Çağrı açılamadı.");
      setSaving(false);
    }
  };

  return (
    <Screen title="Yardım Çağrısı 🆘" subtitle="Gönderdiğinde doğrulanmış tüm gönüllülere bildirim gider.">
      <Label>Ne oldu?</Label>
      <Chips options={incidentOptions} value={incident} onChange={setIncident} />
      <Label>Hangi hayvan?</Label>
      <Chips options={animals} value={animal} onChange={setAnimal} />
      <Label>Ne kadar acil?</Label>
      <Chips options={urgencyOptions} value={urgency} onChange={setUrgency} />
      <LocationPicker label="Nerede?" value={location} onChange={setLocation} address={address} onAddressChange={setAddress} />
      <Field label="Durumu anlat" value={description} onChangeText={setDescription} multiline maxLength={1000} placeholder="Örneğin: Arka ayağının üstüne basamıyor, bankın altında yatıyor." />
      <Label>Fotoğraf (isteğe bağlı)</Label>
      <PhotoPicker photo={photo} onChange={setPhoto} />
      <Message text={error} kind="error" />
      <Button label="🚨 Çağrıyı Gönder" kind="danger" onPress={submit} loading={saving} style={{ marginTop: 22 }} />
    </Screen>
  );
}
