import { createContext, useContext } from "react";
import { ImageStyle, StyleSheet, TextStyle, ViewStyle } from "react-native";
import type { RouteName } from "./types";

/**
 * Her bölümün kendi teması vardır. Paletlerin tonu değişir, açıklık basamakları aynı kalır;
 * bu yüzden bölümler birbirinden ayrılır ama aynı ailedenmiş gibi görünür.
 */
export type Palette = {
  /** Çerçevenin dışı ve boş ilerleme çubukları */
  backdrop: string;
  /** Üst çubuk, alt çubuk, sekmeler ve form alanları */
  bar: string;
  background: string;
  surface: string;
  raised: string;
  border: string;
  text: string;
  muted: string;
  placeholder: string;
  /** Ana düğmeler ve seçili öğeler */
  accent: string;
  accentText: string;
  onAccent: string;
  danger: string;
  red: string;
  redSoft: string;
  overlay: string;
  /** Başlık panosundaki süs simgeleri */
  motif: string[];
};

type Variant = Omit<Palette, "danger" | "red" | "redSoft" | "overlay">;

/** Hata ve silme renkleri her bölümde aynıdır, anlamları değişmez. */
const palette = (variant: Variant): Palette => ({
  ...variant, danger: "#B8483C", red: "#EBA99E", redSoft: "#3D2825", overlay: "rgba(4,8,12,0.74)",
});

export const palettes = {
  /** Grafit: renkli bölümlerin buluştuğu nötr zemin */
  home: palette({
    backdrop: "#0F1113", bar: "#15171A", background: "#1B1E22", surface: "#26292D", raised: "#32363A", border: "#494E52",
    text: "#F1F3F4", muted: "#BBBEC1", placeholder: "#95999C", accent: "#CBB588", accentText: "#DDCCA8", onAccent: "#201A0D",
    motif: ["🐾", "🦴", "🌙"],
  }),
  /** Puslu deniz */
  map: palette({
    backdrop: "#0B1117", bar: "#11181F", background: "#161F28", surface: "#202A35", raised: "#2B3743", border: "#424E5C",
    text: "#F1F3F4", muted: "#B7BFC7", placeholder: "#9199A2", accent: "#8FBFDB", accentText: "#AED4EB", onAccent: "#0F1D25",
    motif: ["🧭", "🗺️", "🌊"],
  }),
  /** Kum ve toprak */
  tasks: palette({
    backdrop: "#14100C", bar: "#1B1612", background: "#231D17", surface: "#2E2721", raised: "#3C342C", border: "#544B43",
    text: "#F1F3F4", muted: "#C2BDB7", placeholder: "#9D9791", accent: "#D5B087", accentText: "#E6C8A7", onAccent: "#22190E",
    motif: ["🐾", "📋", "🦴"],
  }),
  /** Adaçayı */
  leaf: palette({
    backdrop: "#0E120D", bar: "#151912", background: "#1B2018", surface: "#252B22", raised: "#31382E", border: "#485045",
    text: "#F1F3F4", muted: "#BBBFB8", placeholder: "#959A92", accent: "#A6C198", accentText: "#BFD6B4", onAccent: "#161D11",
    motif: ["🌿", "🥣", "💧"],
  }),
  /** Kiremit */
  emergency: palette({
    backdrop: "#170E0E", bar: "#1F1414", background: "#281A1A", surface: "#342424", raised: "#423030", border: "#5B4747",
    text: "#F1F3F4", muted: "#C7BABA", placeholder: "#A29594", accent: "#E4A69D", accentText: "#F3C0B8", onAccent: "#251614",
    motif: ["🚑", "🩹", "❤️"],
  }),
  /** Gece ormanı ve eskitilmiş altın */
  rewards: palette({
    backdrop: "#09130E", bar: "#0E1A14", background: "#13221A", surface: "#1C2D24", raised: "#273A30", border: "#3E5347",
    text: "#F1F3F4", muted: "#B6C1BB", placeholder: "#909B95", accent: "#D0B477", accentText: "#E2CB9B", onAccent: "#201A0D",
    motif: ["🏆", "⭐", "🎖️"],
  }),
  /** Gül kurusu */
  notifications: palette({
    backdrop: "#150E11", bar: "#1D1417", background: "#251B1E", surface: "#312529", raised: "#3E3136", border: "#57484E",
    text: "#F1F3F4", muted: "#C4BBBE", placeholder: "#A09599", accent: "#D8A8B9", accentText: "#E9C1CF", onAccent: "#24161B",
    motif: ["🔔", "✨", "💌"],
  }),
  /** Lavanta */
  profile: palette({
    backdrop: "#110F17", bar: "#18161F", background: "#1F1C28", surface: "#2A2734", raised: "#363342", border: "#4E4A5B",
    text: "#F1F3F4", muted: "#BEBCC6", placeholder: "#9996A1", accent: "#BAB0DA", accentText: "#CFC8EB", onAccent: "#1B1825",
    motif: ["🌟", "🐱", "🐶"],
  }),
  /** Petrol */
  management: palette({
    backdrop: "#0A1212", bar: "#0F1919", background: "#142121", surface: "#1D2C2C", raised: "#283939", border: "#3F5151",
    text: "#F1F3F4", muted: "#B5C0C0", placeholder: "#8F9B9B", accent: "#8FC3BF", accentText: "#AED8D4", onAccent: "#0B1E1D",
    motif: ["🛡️", "⚙️", "📊"],
  }),
  /** Buğday */
  reports: palette({
    backdrop: "#12100C", bar: "#191711", background: "#211E17", surface: "#2C2920", raised: "#39352C", border: "#514D42",
    text: "#F1F3F4", muted: "#C0BDB7", placeholder: "#9B9891", accent: "#CAB680", accentText: "#DDCDA1", onAccent: "#1F1A0D",
    motif: ["⚠️", "🔎", "📝"],
  }),
  /** Sis mavisi */
  support: palette({
    backdrop: "#0A1215", bar: "#0F191D", background: "#142025", surface: "#1D2B31", raised: "#28383F", border: "#3F5057",
    text: "#F1F3F4", muted: "#B5C0C5", placeholder: "#8E9BA0", accent: "#8FC1CD", accentText: "#AED6E0", onAccent: "#0C1E22",
    motif: ["💬", "💡", "🤝"],
  }),
};

const routePalettes: Record<RouteName, keyof typeof palettes> = {
  home: "home", map: "map", tasks: "tasks", createPoint: "leaf", emergency: "emergency", rewards: "rewards",
  notifications: "notifications", support: "support", manageSupport: "support", profile: "profile", account: "profile", management: "management",
  emergencyForm: "emergency", emergencyDetail: "emergency", manageEmergencies: "emergency",
  createTask: "tasks", manageTasks: "tasks", campaign: "tasks", manageCampaigns: "tasks",
  users: "profile", userDetail: "profile", managePoints: "map", reports: "reports", stats: "management", permissions: "management",
};

export const paletteFor = (route: RouteName): Palette => palettes[routePalettes[route]];

const ThemeContext = createContext<Palette>(palettes.rewards);
export const ThemeProvider = ThemeContext.Provider;
export const useColors = () => useContext(ThemeContext);

type Styles<T> = { [K in keyof T]: ViewStyle | TextStyle | ImageStyle };

/** Bulunulan bölümün renkleriyle stil üretir. Her palet için bir kez hesaplanır. */
export function createStyles<T extends Styles<T>>(factory: (colors: Palette) => T) {
  const cache = new Map<Palette, T>();
  return (override?: Palette): T => {
    const current = useContext(ThemeContext);
    const colors = override ?? current;
    let styles = cache.get(colors);
    if (!styles) {
      styles = StyleSheet.create(factory(colors));
      cache.set(colors, styles);
    }
    return styles;
  };
}

/** Koyu zeminlerde okunan durum renkleri */
export const tones = {
  green: "#9CCDB0",
  blue: "#A6C3E0",
  orange: "#E0BC8C",
  purple: "#C3B7DE",
  red: "#EBA99E",
  gray: "#B4BDB8",
};

/** Açık renkli harita üzerinde seçilen işaret renkleri */
export const markers = {
  green: "#1F7A4C",
  blue: "#1D5FBF",
  orange: "#C96A00",
  red: "#B3261E",
  gray: "#66736A",
};
