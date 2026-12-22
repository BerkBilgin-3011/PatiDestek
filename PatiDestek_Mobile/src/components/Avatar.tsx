import React from "react";
import { Image, ImageSourcePropType } from "react-native";

/** PatiDestek için çizilmiş profil resimleri. Kimin hangisini kullanabileceğine sunucu karar verir. */
const images: Record<string, ImageSourcePropType> = {
  tekir: require("../../assets/avatars/tekir.png"),
  van: require("../../assets/avatars/van.png"),
  smokin: require("../../assets/avatars/smokin.png"),
  kupeli: require("../../assets/avatars/kupeli.png"),
  kangal: require("../../assets/avatars/kangal.png"),
  golden: require("../../assets/avatars/golden.png"),
  tavsan: require("../../assets/avatars/tavsan.png"),
  kirpi: require("../../assets/avatars/kirpi.png"),
  kaplumbaga: require("../../assets/avatars/kaplumbaga.png"),
  serce: require("../../assets/avatars/serce.png"),
  tilki: require("../../assets/avatars/tilki.png"),
  sincap: require("../../assets/avatars/sincap.png"),
  baykus: require("../../assets/avatars/baykus.png"),
  kurt: require("../../assets/avatars/kurt.png"),
  aslan: require("../../assets/avatars/aslan.png"),
  anka: require("../../assets/avatars/anka.png"),
  ejderha: require("../../assets/avatars/ejderha.png"),
  grifon: require("../../assets/avatars/grifon.png"),
  tulpar: require("../../assets/avatars/tulpar.png"),
  gece_ejderhasi: require("../../assets/avatars/gece_ejderhasi.png"),
  buz_ankasi: require("../../assets/avatars/buz_ankasi.png"),
};

export default function Avatar({ name, size = 44, label }: { name?: string | null; size?: number; label?: string }) {
  return (
    <Image
      source={images[name ?? ""] ?? images.tekir} style={{ width: size, height: size, borderRadius: size / 2 }}
      accessibilityLabel={label} accessible={!!label} importantForAccessibility={label ? "yes" : "no"}
    />
  );
}
