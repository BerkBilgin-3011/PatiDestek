import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  View,
  Platform,
  Pressable,
} from "react-native";
import { apiRequest } from "../services/api";

type FeedingPoint = {
  id: number | string;
  animal_type?: string;
  need_type?: string;
  status?: string;
  approximate_latitude?: number;
  approximate_longitude?: number;
  description?: string;
};

export default function MapScreen() {
  const [points, setPoints] = useState<FeedingPoint[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [selectedPoint, setSelectedPoint] = useState<FeedingPoint | null>(null);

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

  const validPoints = points.filter(
    (point) =>
      typeof point.approximate_latitude === "number" &&
      typeof point.approximate_longitude === "number"
  );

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
          <Text style={styles.refreshText}>Yenile</Text>
        </Pressable>
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      {Platform.OS === "web" ? (
        <View style={styles.mapContainer}>
          {validPoints.length > 0 ? (
            <iframe
              title="PatiDestek Besleme Haritası"
              width="100%"
              height="100%"
              style={{ border: 0, borderRadius: 16 }}
              src={`https://www.openstreetmap.org/export/embed.html?bbox=${validPoints[0].approximate_longitude! - 0.025}%2C${validPoints[0].approximate_latitude! - 0.025}%2C${validPoints[0].approximate_longitude! + 0.025}%2C${validPoints[0].approximate_latitude! + 0.025}&layer=mapnik&marker=${validPoints[0].approximate_latitude}%2C${validPoints[0].approximate_longitude}`}
            />
          ) : (
            <View style={styles.center}>
              <Text>Haritada gösterilecek nokta bulunamadı.</Text>
            </View>
          )}
        </View>
      ) : null}

      <View style={styles.bottomPanel}>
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
              style={styles.pointCard}
              onPress={() => setSelectedPoint(item)}
            >
              <Text style={styles.animal}>
                {item.animal_type === "cat" ? "🐱 Kedi" : item.animal_type === "dog" ? "🐶 Köpek" : "🐾 Hayvan"}
              </Text>
              <Text style={styles.need}>
                İhtiyaç: {item.need_type || "Belirtilmemiş"}
              </Text>
              <Text style={styles.status}>
                Durum: {item.status || "Bilinmiyor"}
              </Text>
              {item.description ? (
                <Text style={styles.description}>{item.description}</Text>
              ) : null}
            </Pressable>
          )}
        />

        {selectedPoint ? (
          <View style={styles.selectedCard}>
            <Text style={styles.sectionTitle}>Besleme Noktası #{selectedPoint.id}</Text>
            <Text>{selectedPoint.description || "Açıklama bulunmuyor."}</Text>
            <Pressable onPress={() => setSelectedPoint(null)}>
              <Text style={styles.closeText}>Detayı kapat</Text>
            </Pressable>
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F5F8F5", padding: 16 },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 14,
  },
  title: { fontSize: 23, fontWeight: "bold", color: "#174D32" },
  subtitle: { fontSize: 12, color: "#718078", marginTop: 4 },
  refreshButton: {
    backgroundColor: "#238B57",
    paddingHorizontal: 15,
    paddingVertical: 10,
    borderRadius: 12,
  },
  refreshText: { color: "white", fontWeight: "bold" },
  mapContainer: {
    flex: 1,
    minHeight: 280,
    borderRadius: 16,
    overflow: "hidden",
    backgroundColor: "#E6EEE8",
  },
  bottomPanel: { paddingTop: 14, minHeight: 175 },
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
  animal: { fontWeight: "bold", fontSize: 16, color: "#24583B" },
  need: { marginTop: 8, color: "#34483A" },
  status: { marginTop: 5, color: "#238B57" },
  description: { marginTop: 8, color: "#66736A" },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
  },
  error: { color: "#C0392B", marginBottom: 10 },
  empty: { color: "#718078", padding: 10 },
  selectedCard: {
    backgroundColor: "#E7F5EB",
    padding: 12,
    borderRadius: 12,
    marginTop: 10,
  },
  closeText: { color: "#238B57", fontWeight: "bold", marginTop: 8 },
});
