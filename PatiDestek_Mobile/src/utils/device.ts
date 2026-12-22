import * as ImagePicker from "expo-image-picker";
import * as Location from "expo-location";
import { Linking } from "react-native";

export type Coordinates = { latitude: number; longitude: number };

export async function getCurrentCoordinates(): Promise<Coordinates> {
  const permission = await Location.requestForegroundPermissionsAsync();
  if (permission.status !== "granted") {
    throw new Error("Konum izni verilmedi. Ayarlardan izin verip tekrar dene.");
  }
  try {
    const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    return { latitude: position.coords.latitude, longitude: position.coords.longitude };
  } catch {
    throw new Error("Konum alınamadı. Konum servisinin açık olduğunu kontrol et.");
  }
}

// Sunucu en fazla 3 MB kabul eder; telefon fotoğrafları bu kaliteyle sınırın altında kalır.
const photoOptions: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], allowsEditing: true, quality: 0.5 };

export async function pickPhoto(source: "library" | "camera"): Promise<ImagePicker.ImagePickerAsset | null> {
  if (source === "camera") {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) throw new Error("Kamera izni verilmedi.");
  }
  const result = source === "camera"
    ? await ImagePicker.launchCameraAsync(photoOptions)
    : await ImagePicker.launchImageLibraryAsync(photoOptions);
  return result.canceled ? null : result.assets[0] ?? null;
}

export function openDirections({ latitude, longitude }: Coordinates) {
  return Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${latitude},${longitude}`);
}
