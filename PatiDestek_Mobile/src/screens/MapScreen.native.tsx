import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  View,
  Pressable,
  ScrollView,
} from "react-native";
import MapView, { Callout, Marker, Region } from "react-native-maps";
import * as Location from "expo-location";
import { apiRequest } from "../services/api";

type FeedingPoint = {
  id: number | string;
  animal_type?: string;
  need_type?: string;
  status?: string;
  approximate_latitude?: number;
  approximate_longitude?: number;
  latitude?: number;
  longitude?: number;
  lat?: number;
  lon?: number;
  description?: string;
};

const DEFAULT_REGION: Region = {
  latitude: 39.0,
  longitude: 35.0,
  latitudeDelta: 8,
  longitudeDelta: 8,
};

function getPoints(data: any): FeedingPoint[] {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.items)) return data.items;
  if (Array.isArray(data?.results)) return data.results;
  if (Array.isArray(data?.points)) return data.points;
  return [];
}

function getLatitude(point: FeedingPoint): number | null {
  const value = point.approximate_latitude ?? point.latitude ?? point.lat;

  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function getLongitude(point: FeedingPoint): number | null {
  const value = point.approximate_longitude ?? point.longitude ?? point.lon;

  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export default function MapScreen() {
  const [points, setPoints] = useState<FeedingPoint[]>([]);
  const [selectedPoint, setSelectedPoint] = useState<FeedingPoint | null>(null);
  const [region, setRegion] = useState<Region>(DEFAULT_REGION);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [locationMessage, setLocationMessage] = useState("");

  const loadPoints = useCallback(async () => {
    try {
      setError("");
      setLocationMessage("");

      const permission = await Location.requestForegroundPermissionsAsync();

      if (permission.status === "granted") {
        const position = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });

        const latitude = position.coords.latitude;
        const longitude = position.coords.longitude;

        const currentRegion: Region = {
          latitude,
          longitude,
          latitudeDelta: 0.08,
          longitudeDelta: 0.08,
        };

        setRegion(currentRegion);

        const data = await apiRequest<any>(
          `/feeding-points/nearby?latitude=${latitude}&longitude=${longitude}&radius_km=10`,
        );

        setPoints(getPoints(data));
      } else {
        setLocationMessage(
          "Konum izni verilmedi. Tüm besleme noktaları gösteriliyor.",
        );

        const data = await apiRequest<any>("/feeding-points");
        setPoints(getPoints(data));
      }
    } catch (err: any) {
      setError(
        err?.message || "Besleme noktaları yüklenirken bir hata oluştu.",
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadPoints();
  }, [loadPoints]);

  const refresh = async () => {
    setRefreshing(true);
    await loadPoints();
  };

  const validPoints = points.filter(
    (point) => getLatitude(point) !== null && getLongitude(point) !== null,
  );

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>Besleme Haritası</Text>
          <Text style={styles.subtitle}>
            Yakınındaki yardıma ihtiyaç duyan hayvanlar
          </Text>
        </View>

        <Pressable
          style={styles.refreshButton}
          onPress={refresh}
          disabled={refreshing || loading}
        >
          <Text style={styles.refreshText}>Yenile</Text>
        </Pressable>
      </View>

      {locationMessage ?
        <Text style={styles.info}>{locationMessage}</Text>
      : null}

      {error ?
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{error}</Text>
          <Pressable onPress={refresh}>
            <Text style={styles.retryText}>Tekrar dene</Text>
          </Pressable>
        </View>
      : null}

      <View style={styles.mapContainer}>
        <MapView
          style={styles.map}
          region={region}
          onRegionChangeComplete={setRegion}
          showsUserLocation
          showsMyLocationButton
          showsCompass
          loadingEnabled
        >
          {validPoints.map((point) => {
            const latitude = getLatitude(point);
            const longitude = getLongitude(point);

            if (latitude === null || longitude === null) {
              return null;
            }

            return (
              <Marker
                key={String(point.id)}
                coordinate={{ latitude, longitude }}
                pinColor="#238B57"
                onPress={() => setSelectedPoint(point)}
              >
                <Callout>
                  <View style={styles.callout}>
                    <Text style={styles.calloutTitle}>
                      {point.animal_type || "Hayvan"}
                    </Text>
                    <Text>İhtiyaç: {point.need_type || "Belirtilmemiş"}</Text>
                    <Text>Durum: {point.status || "Belirtilmemiş"}</Text>
                  </View>
                </Callout>
              </Marker>
            );
          })}
        </MapView>

        {loading ?
          <View style={styles.loadingOverlay}>
            <ActivityIndicator size="large" color="#238B57" />
            <Text style={styles.loadingText}>
              Harita ve konum yükleniyor...
            </Text>
          </View>
        : null}
      </View>

      <View style={styles.bottomPanel}>
        <Text style={styles.sectionTitle}>
          Yakındaki Besleme Noktaları ({validPoints.length})
        </Text>

        {selectedPoint ?
          <View style={styles.selectedCard}>
            <Text style={styles.selectedTitle}>
              {selectedPoint.animal_type || "Hayvan"}
            </Text>
            <Text style={styles.cardText}>
              İhtiyaç: {selectedPoint.need_type || "Belirtilmemiş"}
            </Text>
            <Text style={styles.cardText}>
              {selectedPoint.description || "Açıklama bulunmuyor."}
            </Text>
            <Pressable onPress={() => setSelectedPoint(null)}>
              <Text style={styles.closeText}>Detayı kapat</Text>
            </Pressable>
          </View>
        : <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {validPoints.length === 0 && !loading ?
              <Text style={styles.emptyText}>
                Haritada gösterilecek besleme noktası bulunamadı.
              </Text>
            : null}

            {validPoints.map((point) => (
              <Pressable
                key={String(point.id)}
                style={styles.pointCard}
                onPress={() => {
                  setSelectedPoint(point);
                  const latitude = getLatitude(point);
                  const longitude = getLongitude(point);

                  if (latitude !== null && longitude !== null) {
                    setRegion({
                      latitude,
                      longitude,
                      latitudeDelta: 0.025,
                      longitudeDelta: 0.025,
                    });
                  }
                }}
              >
                <Text style={styles.pointTitle}>
                  🐾 {point.animal_type || "Hayvan"}
                </Text>
                <Text style={styles.cardText}>
                  {point.need_type || "İhtiyaç belirtilmemiş"}
                </Text>
                <Text style={styles.cardStatus}>
                  {point.status || "Durum bilinmiyor"}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        }
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F5F8F5",
  },
  header: {
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 14,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  title: {
    fontSize: 23,
    fontWeight: "bold",
    color: "#174D32",
  },
  subtitle: {
    fontSize: 12,
    color: "#718078",
    marginTop: 5,
  },
  refreshButton: {
    backgroundColor: "#238B57",
    paddingHorizontal: 15,
    paddingVertical: 10,
    borderRadius: 12,
  },
  refreshText: {
    color: "#FFFFFF",
    fontWeight: "bold",
  },
  info: {
    color: "#526D5A",
    paddingHorizontal: 18,
    paddingBottom: 8,
    fontSize: 12,
  },
  mapContainer: {
    flex: 1,
    marginHorizontal: 12,
    borderRadius: 18,
    overflow: "hidden",
    minHeight: 250,
  },
  map: {
    flex: 1,
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(255,255,255,0.8)",
    alignItems: "center",
    justifyContent: "center",
  },
  loadingText: {
    marginTop: 10,
    color: "#526D5A",
  },
  bottomPanel: {
    backgroundColor: "#FFFFFF",
    paddingTop: 16,
    paddingBottom: 18,
    paddingHorizontal: 16,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    minHeight: 145,
  },
  sectionTitle: {
    color: "#174D32",
    fontSize: 16,
    fontWeight: "bold",
    marginBottom: 12,
  },
  pointCard: {
    backgroundColor: "#F2F7F3",
    padding: 13,
    borderRadius: 13,
    width: 180,
    marginRight: 10,
  },
  pointTitle: {
    fontSize: 14,
    fontWeight: "bold",
    color: "#24583B",
    marginBottom: 7,
  },
  cardText: {
    fontSize: 13,
    color: "#66736A",
    marginBottom: 5,
  },
  cardStatus: {
    fontSize: 11,
    color: "#238B57",
    marginTop: 4,
  },
  selectedCard: {
    backgroundColor: "#F2F7F3",
    padding: 14,
    borderRadius: 13,
  },
  selectedTitle: {
    fontSize: 16,
    fontWeight: "bold",
    color: "#24583B",
    marginBottom: 8,
  },
  closeText: {
    color: "#238B57",
    fontWeight: "bold",
    marginTop: 8,
  },
  callout: {
    minWidth: 150,
    padding: 5,
  },
  calloutTitle: {
    fontWeight: "bold",
    marginBottom: 5,
  },
  emptyText: {
    color: "#718078",
    paddingVertical: 12,
  },
  errorBox: {
    padding: 12,
    marginHorizontal: 18,
  },
  errorText: {
    color: "#C0392B",
  },
  retryText: {
    color: "#238B57",
    fontWeight: "bold",
    marginTop: 8,
  },
});
