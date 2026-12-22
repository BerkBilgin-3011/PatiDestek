import React, { useCallback, useEffect, useMemo, useState } from "react";
import * as ImagePicker from "expo-image-picker";
import {
  ActivityIndicator,
  FlatList,
  Image,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
  TextInput,
} from "react-native";
import { MapContainer, Marker, Popup, TileLayer, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { apiRequest, uploadPhotoRequest, API_URL } from "../services/api";

type FeedingPoint = {
  id: number | string;
  animal_type?: string;
  need_type?: string;
  status?: string;
  approximate_latitude?: number;
  approximate_longitude?: number;
  description?: string;
  photo_url?: string | null;
};

function photoUri(path?: string | null) {
  if (!path) return undefined;
  return `${API_URL.replace(/\/api\/v1$/, "")}${path}`;
}

function animalLabel(type?: string) {
  if (type === "cat") return "🐱 Kedi";
  if (type === "dog") return "🐶 Köpek";
  return "🐾 Karma / Diğer";
}

function needLabel(type?: string) {
  if (type === "food") return "Mama";
  if (type === "water") return "Su";
  if (type === "both") return "Mama ve su";
  return "Belirtilmemiş";
}

function statusLabel(status?: string) {
  if (status === "needed") return "Yardım bekliyor";
  if (status === "claimed") return "Üstlenildi";
  if (status === "fed" || status === "completed") return "Besleme tamamlandı";
  return status || "Bilinmiyor";
}

const userLocationIcon = L.divIcon({
  className: "user-location-marker",
  html: '<div style="width:20px;height:20px;border-radius:50%;background:#2583EB;border:4px solid white;box-shadow:0 1px 7px #555;"></div>',
  iconSize: [20, 20],
  iconAnchor: [10, 10],
});

function getMarkerIcon(status?: string) {
  const color =
    status === "needed" ? "#E89525" :
    status === "claimed" ? "#2583EB" :
    status === "fed" || status === "completed" ? "#238B57" :
    "#777777";

  return L.divIcon({
    className: "patidestek-marker",
    html: `<div style="width:36px;height:36px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:${color};border:3px solid white;box-shadow:0 2px 7px #555;display:flex;align-items:center;justify-content:center;"><span style="transform:rotate(45deg);font-size:18px;">🐾</span></div>`,
    iconSize: [36, 36],
    iconAnchor: [18, 36],
    popupAnchor: [0, -34],
  });
}

function FitAllPoints({ points }: { points: FeedingPoint[] }) {
  const map = useMap();

  useEffect(() => {
    if (points.length === 0) return;

    if (points.length === 1) {
      map.setView(
        [
          points[0].approximate_latitude!,
          points[0].approximate_longitude!,
        ],
        15
      );
      return;
    }

    const bounds = L.latLngBounds(
      points.map(
        (point) =>
          [
            point.approximate_latitude!,
            point.approximate_longitude!,
          ] as [number, number]
      )
    );

    map.fitBounds(bounds, {
      padding: [45, 45],
      maxZoom: 14,
    });
  }, [map, points]);

  return null;
}

function CenterOnUserLocation({ location }: { location: [number, number] | null }) {
  const map = useMap();

  useEffect(() => {
    if (location) {
      map.setView(location, 17);
    }
  }, [location, map]);

  return null;
}

export default function MapScreen() {
  const [points, setPoints] = useState<FeedingPoint[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [selectedPoint, setSelectedPoint] =
    useState<FeedingPoint | null>(null);
  const [userLocation, setUserLocation] = useState<[number, number] | null>(null);
  const [locationError, setLocationError] = useState("");
  const [claiming, setClaiming] = useState(false);
  const [claimMessage, setClaimMessage] = useState("");
  const [completing, setCompleting] = useState(false);
  const [completionMessage, setCompletionMessage] = useState("");
  const [completionNote, setCompletionNote] = useState("");
  const [completionPhoto, setCompletionPhoto] = useState<ImagePicker.ImagePickerAsset | null>(null);

  const loadPoints = useCallback(async () => {
    try {
      setError("");
      const data = await apiRequest<any>("/feeding-points");

      const list = Array.isArray(data)
        ? data
        : Array.isArray(data?.value)
          ? data.value
          : Array.isArray(data?.items)
            ? data.items
            : [];

      setPoints(list);
    } catch (err: any) {
      setError(err?.message || "Besleme noktaları yüklenemedi.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadPoints();
  }, [loadPoints]);

  const validPoints = useMemo(
    () =>
      points.filter(
        (point) =>
          typeof point.approximate_latitude === "number" &&
          typeof point.approximate_longitude === "number"
      ),
    [points]
  );

  const initialCenter: [number, number] =
    validPoints.length > 0
      ? [
          validPoints[0].approximate_latitude!,
          validPoints[0].approximate_longitude!,
        ]
      : [41.635, 32.337];

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#238B57" />
        <Text>Besleme noktaları yükleniyor...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>Besleme Haritası</Text>
          <Text style={styles.subtitle}>
            Yardıma ihtiyaç duyan hayvanları keşfet
          </Text>
        </View>

        <Pressable
          style={styles.refreshButton}
          onPress={() => {
            setRefreshing(true);
            loadPoints();
          }}
        >
          <Text style={styles.refreshText}>
            {refreshing ? "Yükleniyor..." : "Yenile"}
          </Text>
        </Pressable>
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <View style={styles.mapContainer}>
        <MapContainer
          center={initialCenter}
          zoom={13}
          scrollWheelZoom
          style={{ width: "100%", height: "100%" }}
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />

          <FitAllPoints points={validPoints} />
          <CenterOnUserLocation location={userLocation} />

          {userLocation && (
            <Marker position={userLocation} icon={userLocationIcon}>
              <Popup>Şu anki konumun</Popup>
            </Marker>
          )}

          {validPoints.map((point) => (
            <Marker
              key={String(point.id)}
              position={[
                point.approximate_latitude!,
                point.approximate_longitude!,
              ]}
              icon={getMarkerIcon(point.status)}
              eventHandlers={{
                click: () => setSelectedPoint(point),
              }}
            >
              <Popup>
                <div style={{ minWidth: 170, color: "#244331" }}>
                  <strong>Besleme Noktası #{point.id}</strong>
                  <p style={{ margin: "7px 0 3px" }}>
                    {animalLabel(point.animal_type)}
                  </p>
                  <p style={{ margin: "3px 0" }}>
                    İhtiyaç: {needLabel(point.need_type)}
                  </p>
                  <p style={{ margin: "3px 0" }}>
                    Durum: {statusLabel(point.status)}
                  </p>
                  <p style={{ margin: "5px 0 0" }}>
                    {point.description || "Açıklama bulunmuyor."}
                  </p>
                </div>
              </Popup>
            </Marker>
          ))}
        </MapContainer>

        <Pressable
          onPress={() => {
            setLocationError("");
            if (!navigator.geolocation) {
              setLocationError("Tarayıcın konum özelliğini desteklemiyor.");
              return;
            }
            navigator.geolocation.getCurrentPosition(
              (position) => {
                setUserLocation([
                  position.coords.latitude,
                  position.coords.longitude,
                ]);
              },
              (error) => {
                setLocationError(
                  error.code === 1
                    ? "Konum izni verilmedi. Tarayıcı ayarlarından izin verebilirsin."
                    : "Konum alınamadı. Tekrar deneyebilirsin."
                );
              },
              { enableHighAccuracy: true, timeout: 15000 }
            );
          }}
          style={{
            position: "absolute",
            top: 12,
            right: 12,
            zIndex: 1000,
            backgroundColor: "white",
            paddingVertical: 10,
            paddingHorizontal: 14,
            borderRadius: 10,
            elevation: 4,
            boxShadow: "0 2px 6px #999",
          }}
        >
          <Text style={{ color: "#1769C2", fontWeight: "bold" }}>
            Konumumu Bul
          </Text>
        </Pressable>

        {locationError ? (
          <Text style={{
            position: "absolute",
            bottom: 8,
            left: 8,
            right: 8,
            zIndex: 1000,
            backgroundColor: "white",
            color: "#B42318",
            padding: 8,
            borderRadius: 6
          }}>
            {locationError}
          </Text>
        ) : null}
      </View>

      <View style={styles.bottomPanel}>
        <View style={{
          flexDirection: "row",
          flexWrap: "wrap",
          alignItems: "center",
          gap: 16,
          marginBottom: 14,
          padding: 12,
          backgroundColor: "#FFFFFF",
          borderRadius: 10,
        }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <View style={{ width: 11, height: 11, borderRadius: 6, backgroundColor: "#E89525" }} />
            <Text style={{ fontSize: 12, color: "#34483A" }}>Yardım bekliyor</Text>
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <View style={{ width: 11, height: 11, borderRadius: 6, backgroundColor: "#2583EB" }} />
            <Text style={{ fontSize: 12, color: "#34483A" }}>Üstlenildi</Text>
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <View style={{ width: 11, height: 11, borderRadius: 6, backgroundColor: "#238B57" }} />
            <Text style={{ fontSize: 12, color: "#34483A" }}>Tamamlandı</Text>
          </View>
        </View>

        <Text style={styles.sectionTitle}>
          Besleme Noktaları ({validPoints.length})
        </Text>

        <FlatList
          data={validPoints}
          keyExtractor={(item) => String(item.id)}
          horizontal
          showsHorizontalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                loadPoints();
              }}
            />
          }
          ListEmptyComponent={
            <Text style={styles.empty}>
              Şu anda görüntülenecek besleme noktası bulunmuyor.
            </Text>
          }
          renderItem={({ item }) => (
            <Pressable
              style={[
                styles.pointCard,
                selectedPoint?.id === item.id && styles.activeCard,
              ]}
              onPress={() => {
                setSelectedPoint(item);
              }}
            >
              {item.photo_url ? (
                <Image
                  source={{ uri: photoUri(item.photo_url) }}
                  style={{ width: "100%", height: 120, borderRadius: 10, marginBottom: 10 }}
                  resizeMode="cover"
                />
              ) : null}
              <Text style={styles.animal}>
                {animalLabel(item.animal_type)}
              </Text>
              <Text style={styles.need}>
                İhtiyaç: {needLabel(item.need_type)}
              </Text>
              <Text style={styles.status}>
                Durum: {statusLabel(item.status)}
              </Text>
              {item.description ? (
                <Text style={styles.description}>
                  {item.description}
                </Text>
              ) : null}
            </Pressable>
          )}
        />

        {selectedPoint ? (
          <View style={styles.selectedCard}>
            <View style={styles.detailHeader}>
              <Text style={styles.sectionTitle}>
                Besleme Noktası #{selectedPoint.id}
              </Text>
              <Pressable onPress={() => setSelectedPoint(null)}>
                <Text style={styles.closeText}>Kapat ✕</Text>
              </Pressable>
            </View>

            {selectedPoint.photo_url ? (
              <Image
                source={{ uri: photoUri(selectedPoint.photo_url) }}
                style={{ width: "100%", height: 190, borderRadius: 12, marginBottom: 12 }}
                resizeMode="cover"
              />
            ) : null}
            <Text style={styles.detailText}>
              {animalLabel(selectedPoint.animal_type)}
            </Text>
            <Text style={styles.detailText}>
              İhtiyaç: {needLabel(selectedPoint.need_type)}
            </Text>
            <Text style={styles.detailText}>
              Durum: {statusLabel(selectedPoint.status)}
            </Text>
            <Text style={styles.detailText}>
              {selectedPoint.description || "Açıklama bulunmuyor."}
            </Text>

            {selectedPoint.status === "needed" ? (
              <Pressable
                disabled={claiming}
                onPress={async () => {
                  try {
                    setClaiming(true);
                    setClaimMessage("");
                    await apiRequest(
                      `/feeding-points/${selectedPoint.id}/claim`,
                      "POST"
                    );
                    setClaimMessage("Yardımı başarıyla üstlendin!");
                    await loadPoints();
                    setSelectedPoint((current) =>
                      current ? { ...current, status: "claimed" } : null
                    );
                  } catch (err: any) {
                    setClaimMessage(err?.message || "Sahiplenme işlemi başarısız.");
                  } finally {
                    setClaiming(false);
                  }
                }}
                style={{
                  backgroundColor: claiming ? "#8BA997" : "#238B57",
                  padding: 14,
                  borderRadius: 10,
                  marginTop: 12,
                  alignItems: "center",
                }}
              >
                <Text style={{ color: "white", fontWeight: "bold" }}>
                  {claiming ? "İşleniyor..." : "🐾 Yardımı Üstlen"}
                </Text>
              </Pressable>
            ) : null}

            {claimMessage ? (
              <Text style={{ marginTop: 10, color: "#24583B" }}>
                {claimMessage}
              </Text>
            ) : null}

            {selectedPoint.status === "claimed" ? (
              <View style={{ marginTop: 16, padding: 14, backgroundColor: "#EDF5EF", borderRadius: 12 }}>
                <Text style={{ fontSize: 16, fontWeight: "bold", color: "#174D32", marginBottom: 10 }}>
                  🐾 Beslemeyi Tamamla
                </Text>

                <Pressable
                  disabled={completing}
                  onPress={async () => {
                    const result = await ImagePicker.launchImageLibraryAsync({
                      mediaTypes: ["images"] as any,
                      allowsEditing: true,
                      quality: 0.8,
                    });

                    if (!result.canceled && result.assets.length > 0) {
                      setCompletionPhoto(result.assets[0]);
                      setCompletionMessage("");
                    }
                  }}
                  style={{ backgroundColor: "#FFFFFF", padding: 12, borderRadius: 8, marginBottom: 10 }}
                >
                  <Text style={{ color: "#238B57", fontWeight: "bold" }}>
                    {completionPhoto ? "Fotoğraf seçildi ✓" : "📷 Galeriden Fotoğraf Seç"}
                  </Text>
                </Pressable>

                {completionPhoto ? (
                  <Image
                    source={{ uri: completionPhoto.uri }}
                    style={{ width: "100%", height: 160, borderRadius: 8, marginBottom: 10 }}
                    resizeMode="cover"
                  />
                ) : null}

                <TextInput
                  value={completionNote}
                  onChangeText={setCompletionNote}
                  placeholder="Açıklama ekle (isteğe bağlı)"
                  multiline
                  style={{
                    backgroundColor: "#FFFFFF",
                    borderRadius: 8,
                    padding: 12,
                    minHeight: 70,
                    textAlignVertical: "top",
                    marginBottom: 10,
                  }}
                />

                <Pressable
                  disabled={completing || !completionPhoto}
                  onPress={async () => {
                    if (!completionPhoto) return;

                    try {
                      setCompleting(true);
                      setCompletionMessage("");

                      const filename =
                        completionPhoto.fileName ||
                        completionPhoto.uri.split("/").pop() ||
                        "besleme-fotografi.jpg";

                      await uploadPhotoRequest(
                        `/feeding-points/${selectedPoint.id}/complete`,
                        completionPhoto.uri,
                        filename,
                        completionPhoto.mimeType || "image/jpeg",
                        completionNote
                      );

                      setCompletionMessage("Besleme tamamlandı! 10 puan kazandın.");
                      setCompletionPhoto(null);
                      setCompletionNote("");
                      setSelectedPoint((current) =>
                        current ? { ...current, status: "fed" } : null
                      );
                      await loadPoints();
                    } catch (err: any) {
                      setCompletionMessage(
                        err?.message || "Besleme tamamlanamadı."
                      );
                    } finally {
                      setCompleting(false);
                    }
                  }}
                  style={{
                    backgroundColor: completing || !completionPhoto ? "#9AA99F" : "#238B57",
                    padding: 14,
                    borderRadius: 8,
                    alignItems: "center",
                  }}
                >
                  <Text style={{ color: "#FFFFFF", fontWeight: "bold" }}>
                    {completing ? "Fotoğraf yükleniyor..." : "Beslemeyi Tamamla"}
                  </Text>
                </Pressable>

                {completionMessage ? (
                  <Text style={{ marginTop: 10, color: "#24583B" }}>
                    {completionMessage}
                  </Text>
                ) : null}
              </View>
            ) : null}

            <Pressable
              onPress={() => {
                const destination = `${selectedPoint.approximate_latitude},${selectedPoint.approximate_longitude}`;
                window.open(
                  `https://www.google.com/maps/dir/?api=1&destination=${destination}`,
                  "_blank",
                  "noopener,noreferrer"
                );
              }}
              style={{
                backgroundColor: "#238B57",
                padding: 14,
                borderRadius: 10,
                marginTop: 12,
                alignItems: "center",
              }}
            >
              <Text style={{ color: "white", fontWeight: "bold" }}>
                📍 Yol Tarifi Al
              </Text>
            </Pressable>
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F5F8F5",
    padding: 16,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 14,
  },
  title: {
    fontSize: 23,
    fontWeight: "bold",
    color: "#174D32",
  },
  subtitle: {
    fontSize: 12,
    color: "#718078",
    marginTop: 4,
  },
  refreshButton: {
    backgroundColor: "#238B57",
    paddingHorizontal: 15,
    paddingVertical: 10,
    borderRadius: 12,
  },
  refreshText: {
    color: "white",
    fontWeight: "bold",
  },
  mapContainer: {
    flex: 1,
    minHeight: 300,
    borderRadius: 16,
    overflow: "hidden",
    backgroundColor: "#E6EEE8",
  },
  bottomPanel: {
    paddingTop: 14,
    minHeight: 175,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "bold",
    color: "#174D32",
    marginBottom: 10,
  },
  pointCard: {
    width: 230,
    padding: 14,
    backgroundColor: "white",
    borderRadius: 14,
    marginRight: 10,
    borderWidth: 1,
    borderColor: "#E6EEE8",
  },
  activeCard: {
    borderColor: "#238B57",
    borderWidth: 2,
  },
  animal: {
    fontWeight: "bold",
    fontSize: 16,
    color: "#24583B",
  },
  need: {
    marginTop: 8,
    color: "#34483A",
  },
  status: {
    marginTop: 5,
    color: "#238B57",
  },
  description: {
    marginTop: 8,
    color: "#66736A",
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
  },
  error: {
    color: "#C0392B",
    marginBottom: 10,
  },
  empty: {
    color: "#718078",
    padding: 10,
  },
  selectedCard: {
    backgroundColor: "#E7F5EB",
    padding: 12,
    borderRadius: 12,
    marginTop: 10,
  },
  detailHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  detailText: {
    color: "#34483A",
    marginBottom: 5,
  },
  closeText: {
    color: "#238B57",
    fontWeight: "bold",
  },
});











