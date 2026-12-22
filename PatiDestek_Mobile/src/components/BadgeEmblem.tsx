import React from "react";
import { StyleSheet, Text, View } from "react-native";

export const ROMAN = ["", "I", "II", "III", "IV", "V"];

/** Kademe renkleri: bronz, gümüş, altın, zümrüt, mercan. */
const tones = [
  { outer: "#5C6B62", inner: "#3E4A43", ring: "#7C8A81" },
  { outer: "#8E6A50", inner: "#5A4233", ring: "#C9A68C" },
  { outer: "#87939B", inner: "#4F5B63", ring: "#CDD5DA" },
  { outer: "#B8974F", inner: "#6F592A", ring: "#E6CF97" },
  { outer: "#4C8C6E", inner: "#28533F", ring: "#A5D3BC" },
  { outer: "#B0695C", inner: "#6B3830", ring: "#E4B8AD" },
];

export const tierColor = (tier: number) => tones[tier].ring;

/** Sekiz köşeli yıldız üzerinde simge. Kademe 0, kazanılmamış rozettir. */
export default function BadgeEmblem({ icon, tier, size = 84 }: { icon: string; tier: number; size?: number }) {
  const tone = tones[tier];
  const square = size * 0.68;
  const face = size * 0.62;
  const plate = { width: square, height: square, borderRadius: size * 0.12, backgroundColor: tone.outer, borderColor: tone.ring };

  return (
    <View style={{ width: size, height: size + 8, alignItems: "center" }}>
      <View style={[styles.center, { width: size, height: size }]}>
        <View style={[styles.plate, plate]} />
        <View style={[styles.plate, plate, { transform: [{ rotate: "45deg" }] }]} />
        <View style={[styles.center, { width: face, height: face, borderRadius: face / 2, backgroundColor: tone.inner, borderWidth: 2, borderColor: tone.ring }]}>
          <Text style={{ fontSize: size * 0.3, opacity: tier ? 1 : 0.45 }}>{icon}</Text>
        </View>
      </View>
      <View style={[styles.ribbon, { backgroundColor: tone.inner, borderColor: tone.ring }]}>
        <Text style={styles.ribbonText}>{tier ? ROMAN[tier] : "🔒"}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: "center", justifyContent: "center" },
  plate: { position: "absolute", borderWidth: 2 },
  ribbon: { position: "absolute", bottom: 0, minWidth: 34, borderRadius: 9, borderWidth: 1.5, alignItems: "center", paddingHorizontal: 8, paddingVertical: 1 },
  ribbonText: { color: "#FFFFFF", fontWeight: "900", fontSize: 11 },
});
