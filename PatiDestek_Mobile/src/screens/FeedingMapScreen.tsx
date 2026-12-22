import React, { useEffect, useMemo, useState } from "react";
import { Image, ScrollView, Text, useWindowDimensions, View } from "react-native";
import PointDetail from "../components/PointDetail";
import PointsMap from "../components/PointsMap";
import { Badge, Body, Button, Card, Chips, Heading, Label, LoadState, Message, Muted, Row } from "../components/ui";
import { apiRequest, mediaUrl } from "../services/api";
import { createStyles, markers as markerColors } from "../theme";
import type { Emergency, FeedingPoint, Navigate } from "../types";
import { Coordinates, getCurrentCoordinates } from "../utils/device";
import { animalLabels, animalOptions, needLabels, needOptions, pointStatus } from "../utils/labels";
import { useLoad } from "../utils/useLoad";

const ALL = { value: "all", label: "Tümü" };
const statusOptions = [
  ALL,
  { value: "needed", label: "Yardım bekleyen" },
  { value: "mine", label: "Üstlendiklerim" },
  { value: "claimed", label: "Üstlenilen" },
  { value: "fed", label: "Tamamlanan" },
];
const radiusOptions = [
  { value: "0", label: "Tüm mesafeler" },
  { value: "5", label: "5 km" },
  { value: "10", label: "10 km" },
  { value: "25", label: "25 km" },
];

export default function FeedingMapScreen({ selectedId, navigate, onBack }: {
  selectedId?: number; navigate: Navigate; onBack: () => void;
}) {
  const styles = useStyles();
  const { height } = useWindowDimensions();
  const [status, setStatus] = useState("all");
  const [animal, setAnimal] = useState("all");
  const [need, setNeed] = useState("all");
  const [radius, setRadius] = useState("0");
  const [showFilters, setShowFilters] = useState(false);
  const [location, setLocation] = useState<Coordinates | null>(null);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState("");

  const { data, loading, error, reload } = useLoad<FeedingPoint[]>(
    () => apiRequest(
      radius !== "0" && location
        ? `/feeding-points/nearby?latitude=${location.latitude}&longitude=${location.longitude}&radius_km=${radius}`
        : "/feeding-points",
    ),
    [radius, location],
  );

  // Acil çağrılar yalnızca ek bilgidir; yüklenemezse harita yine çalışır.
  const emergencies = useLoad<Emergency[]>(() => apiRequest("/emergencies/active"), []);
  const openEmergencies = emergencies.data ?? [];
  const reloadEmergencies = emergencies.reload;
  useEffect(() => {
    const timer = setInterval(reloadEmergencies, 15000);
    return () => clearInterval(timer);
  }, [reloadEmergencies]);

  const points = useMemo(
    () => (data ?? []).filter((p) =>
      (status === "all" || (status === "mine" ? p.claimed_by_me : p.status === status)) &&
      (animal === "all" || p.animal_type === animal) &&
      (need === "all" || p.need_type === need)),
    [data, status, animal, need],
  );
  const markers = useMemo(
    () => [
      ...points.map((p) => ({
        id: `p${p.id}`,
        latitude: p.approximate_latitude,
        longitude: p.approximate_longitude,
        color: pointStatus[p.status]?.marker ?? markerColors.gray,
        icon: p.nest_count || p.need_type === "nest" ? "🏠" : undefined,
        title: `${needLabels[p.need_type]} noktası ${p.id}`,
      })),
      ...(emergencies.data ?? []).map((e) => ({
        id: `e${e.id}`, latitude: e.latitude, longitude: e.longitude, color: "#FFFFFF", icon: "🚨", title: `Acil çağrı ${e.id}`,
      })),
    ],
    [points, emergencies.data],
  );

  const locate = async (): Promise<boolean> => {
    setLocating(true);
    setLocationError("");
    try {
      setLocation(await getCurrentCoordinates());
      return true;
    } catch (e: any) {
      setLocationError(e.message);
      return false;
    } finally {
      setLocating(false);
    }
  };

  const changeRadius = async (value: string) => {
    if (value === "0" || location || (await locate())) setRadius(value);
  };

  const selectMarker = (marker: string) => {
    const id = Number(marker.slice(1));
    if (marker.startsWith("e")) navigate("emergencyDetail", { id });
    else navigate("map", { id }, { replace: !!selectedId });
  };

  const activeFilters = [animal !== "all", need !== "all", radius !== "0"].filter(Boolean).length;

  return (
    <View style={styles.container}>
      <View style={{ height: Math.max(220, Math.min(height * 0.4, 420)) }}>
        <PointsMap markers={markers} selectedId={selectedId ? `p${selectedId}` : null} userLocation={location} onSelect={selectMarker} />
      </View>
      <ScrollView contentContainerStyle={styles.panel} keyboardShouldPersistTaps="handled">
        {selectedId ? (
          <PointDetail key={selectedId} id={selectedId} onClose={onBack} onChanged={reload} onEdit={() => navigate("createPoint", { id: selectedId })} />
        ) : (
          <>
            {openEmergencies.length ? (
              <Button label={`🚨 ${openEmergencies.length} aktif acil çağrı var`} kind="danger" onPress={() => navigate("emergency")} style={{ marginTop: 0, marginBottom: 12 }} />
            ) : null}
            <Chips options={statusOptions} value={status} onChange={setStatus} />
            <Row style={{ marginTop: 4 }}>
              <Button label="📍 Konumumu Bul" kind="secondary" onPress={locate} loading={locating} style={{ flex: 1 }} />
              <Button
                label={showFilters ? "Filtreleri Gizle" : `Filtreler${activeFilters ? ` (${activeFilters})` : ""}`}
                kind="secondary" onPress={() => setShowFilters((v) => !v)} style={{ flex: 1 }}
              />
            </Row>
            <Message text={locationError} kind="error" />
            {showFilters ? (
              <Card>
                <Text style={styles.filterTitle}>Hayvan</Text>
                <Chips options={[ALL, ...animalOptions]} value={animal} onChange={setAnimal} />
                <Label>İhtiyaç</Label>
                <Chips options={[ALL, ...needOptions]} value={need} onChange={setNeed} />
                <Label>Bana uzaklığı</Label>
                <Chips options={radiusOptions} value={radius} onChange={changeRadius} disabled={locating} />
              </Card>
            ) : null}

            <Heading>Besleme Noktaları ({points.length})</Heading>
            <LoadState
              loading={loading && !data} error={error} onRetry={reload}
              empty={!points.length && "Bu filtrelere uyan besleme noktası yok."}
            />
            {points.map((p) => (
              <Card key={p.id} onPress={() => navigate("map", { id: p.id })}>
                <View style={styles.item}>
                  {p.photo_url ? <Image source={{ uri: mediaUrl(p.photo_url) }} style={styles.thumb} /> : null}
                  <View style={{ flex: 1 }}>
                    <Text style={styles.itemTitle}>{animalLabels[p.animal_type]} · {needLabels[p.need_type]}</Text>
                    <Body>{p.description || "Açıklama yok"}</Body>
                    <Row style={{ marginTop: 8 }}>
                      <Badge label={p.claimed_by_me ? "Sen üstlendin" : pointStatus[p.status]?.label ?? p.status} color={pointStatus[p.status]?.color} />
                      {p.nest_count ? <Badge label={`🏠 ${p.nest_count} yuva`} /> : null}
                      {p.distance_km != null ? <Muted>Yaklaşık {p.distance_km.toLocaleString("tr-TR")} km</Muted> : null}
                    </Row>
                  </View>
                </View>
              </Card>
            ))}
            {data ? <Button label="Yenile" kind="secondary" onPress={() => { reload(); reloadEmergencies(); }} loading={loading} /> : null}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const useStyles = createStyles((colors) => ({
  container: { flex: 1 },
  panel: { padding: 16, paddingBottom: 30 },
  filterTitle: { fontSize: 14, fontWeight: "800", color: colors.text, marginBottom: 8 },
  item: { flexDirection: "row", gap: 12 },
  thumb: { width: 76, height: 76, borderRadius: 12, backgroundColor: colors.raised },
  itemTitle: { fontSize: 15, fontWeight: "800", color: colors.text },
}));
