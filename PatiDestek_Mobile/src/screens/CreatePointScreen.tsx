import React, { useState } from "react";
import type { ImagePickerAsset } from "expo-image-picker";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import LocationPicker from "../components/LocationPicker";
import PhotoPicker from "../components/PhotoPicker";
import { Hero, LoadState, Screen } from "../components/ui";
import { apiRequest, uploadPhotoRequest } from "../services/api";
import type { FeedingPoint } from "../types";
import type { Coordinates } from "../utils/device";
import { useLoad } from "../utils/useLoad";
import { createStyles, useColors } from "../theme";

type Props = {
  /** Verilirse yeni nokta eklenmez, bu nokta düzenlenir. */
  editId?: number;
  onCreated: () => void;
};

type Choice = {
  label: string;
  value: string;
  icon: string;
};

const animalChoices: Choice[] = [
  { label: "Kedi", value: "cat", icon: "🐱" },
  { label: "Köpek", value: "dog", icon: "🐶" },
  { label: "Karma", value: "mixed", icon: "🐾" },
];

const needChoices: Choice[] = [
  { label: "Mama", value: "food", icon: "🥣" },
  { label: "Su", value: "water", icon: "💧" },
  { label: "Mama ve su", value: "both", icon: "🍽️" },
  { label: "Yuva", value: "nest", icon: "🏠" },
];

export default function CreatePointScreen({ editId, onCreated }: Props) {
  const existing = useLoad<FeedingPoint | null>(() => (editId ? apiRequest(`/feeding-points/${editId}`) : Promise.resolve(null)), [editId]);
  if (editId && !existing.data) {
    return (
      <Screen title="Noktayı Düzenle">
        <LoadState loading={existing.loading} error={existing.error} onRetry={existing.reload} />
      </Screen>
    );
  }
  return <PointForm point={existing.data} onCreated={onCreated} />;
}

function PointForm({ point, onCreated }: { point: FeedingPoint | null; onCreated: () => void }) {
  const colors = useColors();
  const styles = useStyles();
  const [animalType, setAnimalType] = useState(point?.animal_type ?? "cat");
  const [needType, setNeedType] = useState(point?.need_type ?? "food");
  const [description, setDescription] = useState(point?.description ?? "");
  const [location, setLocation] = useState<Coordinates | null>(
    point?.exact_latitude != null && point.exact_longitude != null ? { latitude: point.exact_latitude, longitude: point.exact_longitude } : null,
  );
  const [photo, setPhoto] = useState<ImagePickerAsset | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const submit = async () => {
    setError("");
    setSuccess("");

    if (!location) {
      setError("Önce konumu seçmelisin.");
      return;
    }

    if (description.length > 500) {
      setError("Açıklama en fazla 500 karakter olabilir.");
      return;
    }

    setLoading(true);

    try {
      const created = await apiRequest<any>(point ? `/feeding-points/${point.id}` : "/feeding-points", point ? "PATCH" : "POST", {
        animal_type: animalType,
        need_type: needType,
        ...location,
        description: description.trim() || null,
      });

      const pointId = created?.id ?? created?.data?.id;

      if (!pointId) {
        throw new Error("Besleme noktası oluşturuldu ancak sunucu kayıt numarasını döndürmedi.");
      }

      if (photo) {
        const filename =
          photo.fileName || `feeding-point-${pointId}.jpg`;
        const mimeType = photo.mimeType || "image/jpeg";

        try {
          await uploadPhotoRequest(
            `/feeding-points/${pointId}/photo`,
            photo.uri,
            filename,
            mimeType,
          );
        } catch {
          setSuccess("Besleme noktası fotoğrafsız kaydedildi, fotoğraf yüklenemedi.");
          return;
        }
      }

      setSuccess("Besleme noktası başarıyla oluşturuldu!");
      onCreated();
    } catch (err: any) {
      setError(err?.message || "Besleme noktası oluşturulamadı.");
    } finally {
      setLoading(false);
    }
  };

  const renderChoices = (
    choices: Choice[],
    selected: string,
    onSelect: (value: string) => void,
  ) => (
    <View style={styles.choiceRow}>
      {choices.map((choice) => {
        const active = selected === choice.value;

        return (
          <Pressable
            key={choice.value}
            onPress={() => onSelect(choice.value)}
            style={[styles.choice, active && styles.choiceActive]}
          >
            <Text style={styles.choiceIcon}>{choice.icon}</Text>
            <Text style={[styles.choiceText, active && styles.choiceTextActive]}>
              {choice.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <Hero
        title={point ? "Noktayı Düzenle" : "Besleme Noktası Oluştur"}
        subtitle={point ? "Değişen bilgileri güncelle." : "Yardım bekleyen dostlarımız için yeni bir nokta bildir."}
      />

      <Text style={styles.label}>Hangi hayvan için?</Text>
      {renderChoices(animalChoices, animalType, setAnimalType)}

      <Text style={styles.label}>Hangi desteğe ihtiyaç var?</Text>
      {renderChoices(needChoices, needType, setNeedType)}

      <LocationPicker value={location} onChange={setLocation} />

      <Text style={styles.label}>Açıklama</Text>
      <TextInput
        value={description}
        onChangeText={setDescription}
        placeholder="Örneğin: Parkın girişinde 3 yavru kedi var, mama ve suya ihtiyaçları bulunuyor."
        placeholderTextColor={colors.placeholder}
        multiline
        maxLength={500}
        textAlignVertical="top"
        style={styles.description}
      />
      <Text style={styles.counter}>{description.length}/500</Text>

      <Text style={styles.label}>{point?.photo_url ? "Yeni fotoğraf (isteğe bağlı)" : "Fotoğraf (isteğe bağlı)"}</Text>
      <PhotoPicker photo={photo} onChange={setPhoto} />

      {error ? <Text style={styles.error}>{error}</Text> : null}
      {success ? <Text style={styles.success}>{success}</Text> : null}

      <Pressable
        style={[styles.submitButton, loading && styles.disabled]}
        onPress={submit}
        disabled={loading}
      >
        {loading ? (
          <ActivityIndicator color={colors.onAccent} />
        ) : (
          <Text style={styles.submitText}>{point ? "Değişiklikleri Kaydet" : "Besleme Noktasını Oluştur"}</Text>
        )}
      </Pressable>
    </ScrollView>
  );
}

const useStyles = createStyles((colors) => ({
  screen: {
    flex: 1,
  },
  content: {
    padding: 18,
    paddingBottom: 40,
  },
  label: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "800",
    marginTop: 18,
    marginBottom: 10,
  },
  choiceRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 9,
  },
  choice: {
    flex: 1,
    minWidth: 74,
    minHeight: 76,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 13,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
    padding: 8,
  },
  choiceActive: {
    borderColor: colors.accent,
    backgroundColor: colors.raised,
    borderWidth: 2,
  },
  choiceIcon: {
    fontSize: 22,
    marginBottom: 5,
  },
  choiceText: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: "700",
    textAlign: "center",
  },
  choiceTextActive: {
    color: colors.accent,
  },
  description: {
    minHeight: 110,
    outlineColor: colors.accent,
    backgroundColor: colors.bar,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: 13,
    color: colors.text,
    fontSize: 14,
  },
  counter: {
    color: colors.muted,
    fontSize: 11,
    textAlign: "right",
    marginTop: 5,
  },
  error: {
    color: colors.red,
    backgroundColor: colors.redSoft,
    padding: 12,
    borderRadius: 10,
    marginTop: 16,
  },
  success: {
    color: colors.text,
    backgroundColor: colors.raised,
    padding: 12,
    borderRadius: 10,
    marginTop: 16,
  },
  submitButton: {
    backgroundColor: colors.accent,
    borderRadius: 13,
    padding: 16,
    alignItems: "center",
    marginTop: 22,
  },
  submitText: {
    color: colors.onAccent,
    fontSize: 15,
    fontWeight: "900",
  },
  disabled: {
    opacity: 0.6,
  },
}));
