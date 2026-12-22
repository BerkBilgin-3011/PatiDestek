import React, { useState } from "react";
import * as ImagePicker from "expo-image-picker";
import * as Location from "expo-location";
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { apiRequest, uploadPhotoRequest } from "../services/api";

type Props = {
  onBack: () => void;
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
  { label: "Mama ve su", value: "both", icon: "🥣" },
];

export default function CreatePointScreen({ onBack, onCreated }: Props) {
  const [animalType, setAnimalType] = useState("cat");
  const [needType, setNeedType] = useState("food");
  const [description, setDescription] = useState("");
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [photo, setPhoto] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [loading, setLoading] = useState(false);
  const [locationLoading, setLocationLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const getLocation = async () => {
    setError("");
    setSuccess("");
    setLocationLoading(true);

    try {
      const permission = await Location.requestForegroundPermissionsAsync();

      if (permission.status !== "granted") {
        throw new Error("Konum izni verilmedi. Konum iznini açıp tekrar dene.");
      }

      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });

      setLatitude(position.coords.latitude);
      setLongitude(position.coords.longitude);
    } catch (err: any) {
      setError(err?.message || "Konum alınamadı.");
    } finally {
      setLocationLoading(false);
    }
  };

  const selectPhoto = async () => {
    setError("");

    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"] as any,
        allowsEditing: true,
        quality: 0.8,
      });

      if (!result.canceled && result.assets.length > 0) {
        setPhoto(result.assets[0]);
      }
    } catch {
      setError("Fotoğraf seçilirken bir hata oluştu.");
    }
  };

  const submit = async () => {
    setError("");
    setSuccess("");

    if (latitude === null || longitude === null) {
      setError("Önce görev konumunu almalısın.");
      return;
    }

    if (description.length > 500) {
      setError("Açıklama en fazla 500 karakter olabilir.");
      return;
    }

    setLoading(true);

    try {
      const created = await apiRequest<any>("/feeding-points", "POST", {
        animal_type: animalType,
        need_type: needType,
        latitude,
        longitude,
        description: description.trim() || null,
      });

      const pointId = created?.id ?? created?.data?.id;

      if (!pointId) {
        throw new Error("Görev oluşturuldu ancak sunucu kayıt numarasını döndürmedi.");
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
          setSuccess("Görev oluşturuldu ancak fotoğraf yüklenemedi. Görevi fotoğrafsız kaydettik.");
          return;
        }
      }

      setSuccess("Besleme noktası başarıyla oluşturuldu!");
      onCreated();
    } catch (err: any) {
      setError(err?.message || "Görev oluşturulamadı.");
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
      <Pressable onPress={onBack} style={styles.backButton}>
        <Text style={styles.backText}>‹ Ana Sayfaya Dön</Text>
      </Pressable>

      <Text style={styles.title}>Besleme Noktası Oluştur 🐾</Text>
      <Text style={styles.subtitle}>
        Yardım bekleyen dostlarımız için yeni bir besleme noktası bildir.
      </Text>

      <Text style={styles.label}>Hangi hayvan için?</Text>
      {renderChoices(animalChoices, animalType, setAnimalType)}

      <Text style={styles.label}>Hangi desteğe ihtiyaç var?</Text>
      {renderChoices(needChoices, needType, setNeedType)}

      <Text style={styles.label}>Konum</Text>
      <View style={styles.locationBox}>
        <Text style={styles.locationText}>
          {latitude !== null && longitude !== null
            ? `Konum alındı: ${latitude.toFixed(5)}, ${longitude.toFixed(5)}`
            : "Henüz konum seçilmedi."}
        </Text>
        <Pressable
          style={styles.locationButton}
          onPress={getLocation}
          disabled={locationLoading}
        >
          {locationLoading ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.buttonText}>
              {latitude !== null ? "Konumu Yenile" : "📍 Konumumu Al"}
            </Text>
          )}
        </Pressable>
      </View>

      <Text style={styles.label}>Açıklama</Text>
      <TextInput
        value={description}
        onChangeText={setDescription}
        placeholder="Örneğin: Parkın girişinde 3 yavru kedi var, mama ve suya ihtiyaçları bulunuyor."
        placeholderTextColor="#89958A"
        multiline
        maxLength={500}
        textAlignVertical="top"
        style={styles.description}
      />
      <Text style={styles.counter}>{description.length}/500</Text>

      <Text style={styles.label}>Fotoğraf (isteğe bağlı)</Text>
      {photo ? (
        <View>
          <Image source={{ uri: photo.uri }} style={styles.preview} />
          <Pressable onPress={() => setPhoto(null)} style={styles.removePhoto}>
            <Text style={styles.removePhotoText}>Fotoğrafı Kaldır</Text>
          </Pressable>
        </View>
      ) : (
        <Pressable style={styles.photoButton} onPress={selectPhoto}>
          <Text style={styles.photoButtonText}>📷 Fotoğraf Seç</Text>
        </Pressable>
      )}

      {error ? <Text style={styles.error}>{error}</Text> : null}
      {success ? <Text style={styles.success}>{success}</Text> : null}

      <Pressable
        style={[styles.submitButton, loading && styles.disabled]}
        onPress={submit}
        disabled={loading}
      >
        {loading ? (
          <ActivityIndicator color="#FFFFFF" />
        ) : (
          <Text style={styles.submitText}>Besleme Noktasını Oluştur</Text>
        )}
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#F7FAF6",
  },
  content: {
    padding: 20,
    paddingBottom: 40,
  },
  backButton: {
    alignSelf: "flex-start",
    paddingVertical: 8,
    marginBottom: 12,
  },
  backText: {
    color: "#28633B",
    fontWeight: "800",
    fontSize: 15,
  },
  title: {
    color: "#214D30",
    fontSize: 25,
    fontWeight: "900",
    marginBottom: 8,
  },
  subtitle: {
    color: "#657367",
    fontSize: 14,
    lineHeight: 21,
    marginBottom: 22,
  },
  label: {
    color: "#294C32",
    fontSize: 16,
    fontWeight: "800",
    marginTop: 18,
    marginBottom: 10,
  },
  choiceRow: {
    flexDirection: "row",
    gap: 9,
  },
  choice: {
    flex: 1,
    minHeight: 76,
    borderWidth: 1,
    borderColor: "#DCE7DA",
    borderRadius: 13,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    padding: 8,
  },
  choiceActive: {
    borderColor: "#28633B",
    backgroundColor: "#EAF3E9",
    borderWidth: 2,
  },
  choiceIcon: {
    fontSize: 22,
    marginBottom: 5,
  },
  choiceText: {
    color: "#536356",
    fontSize: 12,
    fontWeight: "700",
    textAlign: "center",
  },
  choiceTextActive: {
    color: "#28633B",
  },
  locationBox: {
    backgroundColor: "#FFFFFF",
    borderRadius: 13,
    borderWidth: 1,
    borderColor: "#E3ECE2",
    padding: 14,
    gap: 12,
  },
  locationText: {
    color: "#59685B",
    fontSize: 13,
  },
  locationButton: {
    backgroundColor: "#28633B",
    borderRadius: 10,
    padding: 13,
    alignItems: "center",
  },
  buttonText: {
    color: "#FFFFFF",
    fontWeight: "800",
  },
  description: {
    minHeight: 110,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#DCE7DA",
    borderRadius: 12,
    padding: 13,
    color: "#263B2A",
    fontSize: 14,
  },
  counter: {
    color: "#829083",
    fontSize: 11,
    textAlign: "right",
    marginTop: 5,
  },
  photoButton: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#DCE7DA",
    borderRadius: 12,
    padding: 18,
    alignItems: "center",
  },
  photoButtonText: {
    color: "#28633B",
    fontWeight: "800",
  },
  preview: {
    width: "100%",
    height: 210,
    borderRadius: 13,
    backgroundColor: "#EAF3E9",
  },
  removePhoto: {
    alignSelf: "flex-end",
    padding: 10,
  },
  removePhotoText: {
    color: "#B33B36",
    fontWeight: "700",
  },
  error: {
    color: "#B3261E",
    backgroundColor: "#FCEDEA",
    padding: 12,
    borderRadius: 10,
    marginTop: 16,
  },
  success: {
    color: "#28633B",
    backgroundColor: "#EAF3E9",
    padding: 12,
    borderRadius: 10,
    marginTop: 16,
  },
  submitButton: {
    backgroundColor: "#28633B",
    borderRadius: 13,
    padding: 16,
    alignItems: "center",
    marginTop: 22,
  },
  submitText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "900",
  },
  disabled: {
    opacity: 0.6,
  },
});
