import React, { useState } from "react";
import { Modal, Pressable, ScrollView, Text, View } from "react-native";
import { apiRequest } from "../services/api";
import { createStyles } from "../theme";
import { useLoad } from "../utils/useLoad";
import Avatar from "./Avatar";
import { Button, LoadState, Message } from "./ui";

type Group = { title: string; locked: boolean; avatars: { key: string; name: string }[] };

export default function AvatarPicker({ current, onClose, onSaved }: { current: string; onClose: () => void; onSaved: () => void }) {
  const styles = useStyles();
  const { data, loading, error, reload } = useLoad<Group[]>(() => apiRequest("/avatars"), []);
  const [selected, setSelected] = useState(current);
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState("");
  const name = data?.flatMap((g) => g.avatars).find((a) => a.key === selected)?.name;

  const save = async () => {
    setSaving(true);
    setFailure("");
    try {
      await apiRequest("/users/me/avatar", "PUT", { avatar: selected });
      onSaved();
    } catch (e: any) {
      setFailure(e?.message || "Profil resmi kaydedilemedi.");
      setSaving(false);
    }
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.dialog}>
          <View style={styles.top}>
            <Avatar name={selected} size={84} />
            <View style={{ flex: 1 }}>
              <Text style={styles.title} accessibilityRole="header">Profil Resmini Seç</Text>
              <Text style={styles.name}>{name ?? ""}</Text>
            </View>
          </View>
          <ScrollView style={styles.list}>
            <LoadState loading={loading && !data} error={error} onRetry={reload} />
            {data?.map((group) => (
              <View key={group.title}>
                <Text style={styles.heading}>{group.locked ? "🔒 " : ""}{group.title}</Text>
                <View style={styles.grid}>
                  {group.avatars.map((item) => (
                    <Pressable key={item.key} disabled={group.locked} onPress={() => setSelected(item.key)} accessibilityRole="button"
                      accessibilityLabel={group.locked ? `${item.name}, kilitli` : item.name}
                      accessibilityState={{ selected: selected === item.key, disabled: group.locked }}
                      style={[styles.item, selected === item.key && styles.itemActive, group.locked && styles.locked]}>
                      <Avatar name={item.key} size={66} />
                      <Text style={styles.itemName} numberOfLines={2}>{item.name}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            ))}
          </ScrollView>
          <Message text={failure} kind="error" />
          <View style={styles.actions}>
            <Button label="Vazgeç" kind="secondary" onPress={onClose} disabled={saving} style={{ flex: 1 }} />
            <Button label="Kaydet" onPress={save} loading={saving} disabled={selected === current} style={{ flex: 1 }} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const useStyles = createStyles((colors) => ({
  overlay: { flex: 1, backgroundColor: colors.overlay, justifyContent: "center", padding: 16 },
  dialog: { backgroundColor: colors.background, borderRadius: 20, borderWidth: 1, borderColor: colors.border, padding: 18, width: "100%", maxWidth: 520, maxHeight: "92%", alignSelf: "center" },
  top: { flexDirection: "row", alignItems: "center", gap: 16 },
  title: { color: colors.text, fontSize: 19, fontWeight: "900" },
  name: { color: colors.accentText, fontSize: 14, fontWeight: "700", marginTop: 4 },
  list: { flexShrink: 1, marginTop: 6 },
  heading: { color: colors.text, fontSize: 14, fontWeight: "800", marginTop: 16, marginBottom: 8 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  item: { width: 96, alignItems: "center", paddingVertical: 9, paddingHorizontal: 3, borderRadius: 14, borderWidth: 2, borderColor: "transparent" },
  itemActive: { borderColor: colors.accent, backgroundColor: colors.raised },
  locked: { opacity: 0.4 },
  itemName: { color: colors.muted, fontSize: 12, fontWeight: "700", textAlign: "center", marginTop: 6 },
  actions: { flexDirection: "row", gap: 10 },
}));
