import React, { useState } from "react";
import { StyleSheet, View } from "react-native";
import { Coordinates, getCurrentCoordinates } from "../utils/device";
import PointsMap from "./PointsMap";
import { Button, Field, Label, Message, Muted, Row } from "./ui";

/** Konumu cihazdan alma, haritadan seçme ve isteğe bağlı adres yazma. */
export default function LocationPicker({ value, onChange, label = "Konum", address, onAddressChange }: {
  value: Coordinates | null; onChange: (value: Coordinates | null) => void;
  label?: string; address?: string; onAddressChange?: (value: string) => void;
}) {
  const [device, setDevice] = useState<Coordinates | null>(value);
  const [showMap, setShowMap] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState("");

  const locate = async () => {
    setLocating(true);
    setError("");
    try {
      const location = await getCurrentCoordinates();
      setDevice(location);
      onChange(location);
      setShowMap(true);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLocating(false);
    }
  };

  return (
    <View>
      {onAddressChange ? (
        <Field label={label} value={address} onChangeText={onAddressChange} maxLength={200} placeholder="Örneğin: Merkez Park, güney girişi" />
      ) : (
        <Label>{label}</Label>
      )}
      <Row>
        <Button label="📍 Konumumu Al" kind="secondary" onPress={locate} loading={locating} style={styles.half} />
        <Button label={showMap ? "Haritayı Kapat" : "🗺️ Haritadan Seç"} kind="secondary" onPress={() => setShowMap((v) => !v)} style={styles.half} />
      </Row>
      <Message text={error} kind="error" />
      {showMap ? (
        <>
          <Muted>İşareti taşımak için haritada doğru yere dokun.</Muted>
          <View style={styles.map}>
            <PointsMap markers={[]} picked={value} userLocation={device} onPick={onChange} />
          </View>
        </>
      ) : null}
      <Muted>{value ? `✓ Haritada seçildi: ${value.latitude.toFixed(5)}, ${value.longitude.toFixed(5)}` : "Haritada henüz bir yer seçilmedi."}</Muted>
    </View>
  );
}

const styles = StyleSheet.create({
  half: { flex: 1, minWidth: 140 },
  map: { height: 260, borderRadius: 14, overflow: "hidden", marginTop: 8 },
});
