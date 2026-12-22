import React, { ReactNode, useRef } from "react";
import {
  ActivityIndicator, Modal, Pressable, ScrollView, StyleProp, Text, TextInput, TextInputProps, TextStyle, View, ViewStyle,
} from "react-native";
import { createStyles, useColors } from "../theme";
import type { Option } from "../utils/labels";

const motifPlaces: TextStyle[] = [
  { right: 8, top: -8, fontSize: 74, transform: [{ rotate: "12deg" }] },
  { right: 92, top: 10, fontSize: 40, transform: [{ rotate: "-16deg" }] },
  { right: 78, bottom: -10, fontSize: 46, transform: [{ rotate: "20deg" }] },
];

/** Bölümün renk ve simgelerini taşıyan başlık panosu. */
export function Hero({ title, subtitle, leading }: { title: string; subtitle?: string; leading?: ReactNode }) {
  const colors = useColors();
  const s = useStyles();
  return (
    <View style={s.hero}>
      <View style={s.motifs} pointerEvents="none" aria-hidden importantForAccessibility="no-hide-descendants">
        {colors.motif.map((icon, index) => <Text key={icon} style={[s.motif, motifPlaces[index]]}>{icon}</Text>)}
      </View>
      <View style={s.heroRow}>
        {leading}
        <View style={s.flexShrink}>
          <Text style={s.title} accessibilityRole="header">{title}</Text>
          <View style={s.heroLine} />
          {subtitle ? <Text style={s.subtitle}>{subtitle}</Text> : null}
        </View>
      </View>
    </View>
  );
}

export function Screen({ title, subtitle, leading, children }: { title: string; subtitle?: string; leading?: ReactNode; children: ReactNode }) {
  const s = useStyles();
  return (
    <ScrollView contentContainerStyle={s.screen} keyboardShouldPersistTaps="handled">
      <Hero title={title} subtitle={subtitle} leading={leading} />
      {children}
    </ScrollView>
  );
}

export function Card({ children, style, onPress }: {
  children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void;
}) {
  const s = useStyles();
  if (!onPress) return <View style={[s.card, style]}>{children}</View>;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [s.card, style, pressed && s.pressed]}>
      {children}
    </Pressable>
  );
}

export function Button({ label, onPress, loading, disabled, kind = "primary", style }: {
  label: string; onPress: () => void; loading?: boolean; disabled?: boolean;
  kind?: "primary" | "secondary" | "danger"; style?: StyleProp<ViewStyle>;
}) {
  const colors = useColors();
  const s = useStyles();
  const off = disabled || loading;
  return (
    <Pressable
      onPress={onPress}
      disabled={off}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      style={({ pressed }) => [s.button, s[kind], style, pressed && s.pressed, off && s.disabled]}
    >
      {loading ? (
        <ActivityIndicator color={kind === "primary" ? colors.onAccent : kind === "secondary" ? colors.accentText : "#FFFFFF"} />
      ) : (
        <Text style={[s.buttonText, kind === "secondary" && s.secondaryText, kind === "danger" && s.dangerText]}>{label}</Text>
      )}
    </Pressable>
  );
}

export function Chips({ options, value, onChange, disabled }: {
  options: Option[]; value: string; onChange: (value: string) => void; disabled?: boolean;
}) {
  const s = useStyles();
  return (
    <View style={s.chips}>
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Pressable
            key={option.value}
            onPress={() => onChange(option.value)}
            disabled={disabled}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            style={[s.chip, active && s.chipActive, disabled && s.disabled]}
          >
            <Text style={[s.chipText, active && s.chipTextActive]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Field({ label, hint, ...props }: TextInputProps & { label: string; hint?: string }) {
  const colors = useColors();
  const s = useStyles();
  return (
    <View>
      <Label>{label}</Label>
      <TextInput
        placeholderTextColor={colors.placeholder}
        accessibilityLabel={label}
        {...props}
        style={[s.input, props.multiline && s.multiline]}
      />
      {hint ? <Text style={s.hint}>{hint}</Text> : null}
    </View>
  );
}

export function Label({ children }: { children: ReactNode }) {
  const s = useStyles();
  return <Text style={s.label}>{children}</Text>;
}

export function Heading({ children, first }: { children: ReactNode; first?: boolean }) {
  const s = useStyles();
  return <Text style={[s.heading, first && s.first]} accessibilityRole="header">{children}</Text>;
}

export function Body({ children }: { children: ReactNode }) {
  const s = useStyles();
  return <Text style={s.body}>{children}</Text>;
}

export function Muted({ children }: { children: ReactNode }) {
  const s = useStyles();
  return <Text style={s.muted}>{children}</Text>;
}

export function Badge({ label, color: tone }: { label: string; color?: string }) {
  const colors = useColors();
  const s = useStyles();
  const color = tone ?? colors.accentText;
  return (
    <View style={[s.badge, { borderColor: color }]}>
      <Text style={[s.badgeText, { color }]}>{label}</Text>
    </View>
  );
}

export function Message({ text, kind = "info" }: { text?: string; kind?: "info" | "error" }) {
  const colors = useColors();
  const s = useStyles();
  if (!text) return null;
  return (
    <View style={[s.message, kind === "error" && s.messageError]} accessibilityLiveRegion="polite">
      <Text style={[s.messageText, kind === "error" && { color: colors.red }]}>{text}</Text>
    </View>
  );
}

/** Yükleniyor, hata ve boş liste durumlarını tek yerde gösterir. */
export function LoadState({ loading, error, empty, onRetry }: {
  loading: boolean; error: string; empty?: string | false; onRetry: () => void;
}) {
  const colors = useColors();
  const s = useStyles();
  if (loading) return <ActivityIndicator size="large" color={colors.accent} style={{ marginVertical: 28 }} />;
  if (error) {
    return (
      <View>
        <Message text={error} kind="error" />
        <Button label="Tekrar Dene" kind="secondary" onPress={onRetry} />
      </View>
    );
  }
  return empty ? <Text style={s.empty}>{empty}</Text> : null;
}

export function Stat({ value, label }: { value: number | string; label: string }) {
  const s = useStyles();
  return (
    <View style={s.stat}>
      <Text style={s.statValue}>{value}</Text>
      <Text style={s.statLabel}>{label}</Text>
    </View>
  );
}

export function Row({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const s = useStyles();
  return <View style={[s.row, style]}>{children}</View>;
}

export function ConfirmModal({ visible, loading, onConfirm, onCancel, ...props }: {
  visible: boolean; title: string; text: string; confirmLabel: string; danger?: boolean; loading?: boolean;
  onConfirm: () => void; onCancel: () => void;
}) {
  const s = useStyles();
  // Kapanma animasyonu sürerken son içerik ekranda kalır.
  const last = useRef(props);
  if (visible) last.current = props;
  const { title, text, confirmLabel, danger } = last.current;
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={s.overlay}>
        <View style={s.dialog}>
          <Text style={s.dialogTitle}>{title}</Text>
          <Text style={s.body}>{text}</Text>
          <Row style={{ marginTop: 18 }}>
            <Button label="Vazgeç" kind="secondary" onPress={onCancel} disabled={loading} style={s.flex} />
            <Button label={confirmLabel} kind={danger ? "danger" : "primary"} onPress={onConfirm} loading={loading} style={s.flex} />
          </Row>
        </View>
      </View>
    </Modal>
  );
}

const useStyles = createStyles((colors) => ({
  flex: { flex: 1 },
  flexShrink: { flex: 1 },
  heroRow: { flexDirection: "row", alignItems: "center", gap: 16 },
  screen: { padding: 18, paddingBottom: 36 },
  title: { fontSize: 23, fontWeight: "900", color: colors.text },
  subtitle: { color: colors.muted, marginTop: 10, lineHeight: 20, paddingRight: 40 },
  hero: { backgroundColor: colors.surface, borderRadius: 20, borderWidth: 1, borderColor: colors.border, padding: 18, overflow: "hidden" },
  heroLine: { width: 44, height: 4, borderRadius: 2, backgroundColor: colors.accent, marginTop: 9 },
  motifs: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, opacity: 0.13 },
  motif: { position: "absolute" },
  heading: { fontSize: 17, fontWeight: "800", color: colors.text, marginTop: 22, marginBottom: 10 },
  first: { marginTop: 0 },
  label: { fontSize: 14, fontWeight: "800", color: colors.text, marginTop: 16, marginBottom: 8 },
  body: { fontSize: 14, color: colors.text, lineHeight: 21, marginTop: 6 },
  muted: { fontSize: 12, color: colors.muted, lineHeight: 18, marginTop: 5 },
  hint: { fontSize: 12, color: colors.muted, marginTop: 5 },
  card: { backgroundColor: colors.surface, borderRadius: 16, padding: 15, marginTop: 12, borderWidth: 1, borderColor: colors.border },
  pressed: { opacity: 0.75 },
  disabled: { opacity: 0.5 },
  button: { minHeight: 46, borderRadius: 13, paddingHorizontal: 18, alignItems: "center", justifyContent: "center", marginTop: 12, borderWidth: 1 },
  primary: { backgroundColor: colors.accent, borderColor: colors.accent },
  secondary: { backgroundColor: colors.raised, borderColor: colors.border },
  danger: { backgroundColor: colors.danger, borderColor: colors.danger },
  buttonText: { color: colors.onAccent, fontWeight: "800", textAlign: "center" },
  secondaryText: { color: colors.accentText },
  dangerText: { color: "#FFFFFF" },
  chips: { flexDirection: "row", flexWrap: "wrap", flexShrink: 1, gap: 8 },
  chip: { minHeight: 38, justifyContent: "center", paddingHorizontal: 13, borderRadius: 19, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  chipActive: { backgroundColor: colors.accent, borderColor: colors.accent },
  chipText: { color: colors.text, fontSize: 13, fontWeight: "700" },
  chipTextActive: { color: colors.onAccent },
  input: { backgroundColor: colors.bar, outlineColor: colors.accent, borderWidth: 1, borderColor: colors.border, borderRadius: 12, paddingHorizontal: 13, paddingVertical: 12, color: colors.text, fontSize: 15 },
  multiline: { minHeight: 96, textAlignVertical: "top" },
  badge: { alignSelf: "flex-start", borderWidth: 1, borderRadius: 9, paddingHorizontal: 9, paddingVertical: 4, backgroundColor: colors.bar },
  badgeText: { fontSize: 12, fontWeight: "800" },
  message: { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.raised, borderRadius: 11, padding: 12, marginTop: 12 },
  messageError: { backgroundColor: colors.redSoft, borderColor: colors.danger },
  messageText: { color: colors.text, lineHeight: 20 },
  empty: { color: colors.muted, textAlign: "center", marginVertical: 24, lineHeight: 21 },
  row: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  stat: { flex: 1, minWidth: 90, backgroundColor: colors.raised, borderRadius: 13, paddingVertical: 14, paddingHorizontal: 6, alignItems: "center", alignSelf: "stretch" },
  statValue: { fontSize: 22, fontWeight: "900", color: colors.accentText },
  statLabel: { fontSize: 12, color: colors.muted, marginTop: 4, textAlign: "center" },
  overlay: { flex: 1, backgroundColor: colors.overlay, justifyContent: "center", padding: 22 },
  dialog: { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.background, borderRadius: 18, padding: 20, width: "100%", maxWidth: 440, alignSelf: "center" },
  dialogTitle: { fontSize: 18, fontWeight: "900", color: colors.text },
}));
