import React from "react";
import { Pressable, Text, View } from "react-native";
import SectionIcon from "../components/SectionIcon";
import { Button, Heading, Hero, Message } from "../components/ui";
import type { CurrentUser, Navigate, Permissions, RouteName } from "../types";
import { createStyles, paletteFor } from "../theme";

type Section = { id: RouteName; title: string; desc: string };

const quick: Section[] = [
  { id: "map", title: "Harita", desc: "Yakındaki besleme noktaları" },
  { id: "tasks", title: "Görevlerim", desc: "Sana atanan ve üstlendiğin işler" },
  { id: "createPoint", title: "Besleme Noktası Ekle", desc: "Yardım bekleyen bir yeri bildir" },
  { id: "emergency", title: "Acil Durum", desc: "Yardım çağır veya yardıma git" },
];
const others: Section[] = [
  { id: "rewards", title: "Puanlar ve Rozetler", desc: "Başarımları tamamla, rozet kazan" },
  { id: "notifications", title: "Bildirimler", desc: "Güncellemelerini takip et" },
  { id: "support", title: "Yardım ve Destek", desc: "Sorularına cevap bul" },
  { id: "profile", title: "Profilim", desc: "Hesabını yönet" },
];

/** Kart, açacağı bölümün rengini taşır. */
const tint = (route: RouteName) => {
  const { surface, border } = paletteFor(route);
  return { backgroundColor: surface, borderColor: border };
};

export default function HomeScreen({ user, permissions, isStaff, navigate, onVerify }: {
  user: CurrentUser; permissions: Permissions; isStaff: boolean; navigate: Navigate; onVerify: () => void;
}) {
  const styles = useStyles();
  const cards = [
    ...quick,
    ...(permissions.can_assign_tasks
      ? [{ id: "createTask", title: "Görev Oluştur", desc: "Görev ata veya herkese yayınla" } as Section]
      : []),
    ...(isStaff ? [{ id: "management", title: "Yönetim", desc: "Yetkili olduğun işlemler" } as Section] : []),
  ];

  return (
    <View style={styles.content}>
      <Hero title={`Merhaba, ${user.full_name?.split(" ")[0] || "Gönüllü"}! 👋`} subtitle="Bugün sokaktaki dostlarımız için ne yapmak istersin?" />

      {!user.is_verified ? (
        <>
          <Message text="E-postan henüz doğrulanmadı. Besleme noktası eklemek ve üstlenmek için doğrulaman gerekiyor." />
          <Button label="E-postamı Doğrula" onPress={onVerify} />
        </>
      ) : null}

      <Heading>Hızlı İşlemler</Heading>
      <View style={styles.grid}>
        {cards.map((item) => (
          <Pressable key={item.id} accessibilityRole="button" onPress={() => navigate(item.id)}
            style={({ pressed }) => [styles.quickCard, tint(item.id), pressed && styles.pressed]}>
            <SectionIcon route={item.id} />
            <Text style={[styles.cardTitle, styles.quickText]}>{item.title}</Text>
            <Text style={[styles.cardDesc, { color: paletteFor(item.id).muted }]}>{item.desc}</Text>
          </Pressable>
        ))}
      </View>

      <Heading>Diğer Bölümler</Heading>
      {others.map((item) => (
        <Pressable key={item.id} accessibilityRole="button" onPress={() => navigate(item.id)}
          style={({ pressed }) => [styles.listCard, tint(item.id), pressed && styles.pressed]}>
          <SectionIcon route={item.id} size={44} />
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>{item.title}</Text>
            <Text style={[styles.cardDesc, { color: paletteFor(item.id).muted }]}>{item.desc}</Text>
          </View>
          <Text style={[styles.arrow, { color: paletteFor(item.id).accentText }]}>›</Text>
        </Pressable>
      ))}
    </View>
  );
}

const useStyles = createStyles((colors) => ({
  content: { padding: 18, paddingBottom: 30 },
  grid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 12 },
  quickCard: { width: "48.5%", minHeight: 130, backgroundColor: colors.surface, borderRadius: 18, padding: 15, borderWidth: 1, borderColor: colors.border },
  pressed: { opacity: 0.75 },
  quickText: { marginTop: 12 },
  cardTitle: { fontSize: 15, fontWeight: "800", color: colors.text },
  cardDesc: { fontSize: 12, color: colors.muted, marginTop: 4, lineHeight: 17 },
  listCard: { flexDirection: "row", alignItems: "center", backgroundColor: colors.surface, borderRadius: 15, padding: 13, gap: 14, marginBottom: 10, borderWidth: 1, borderColor: colors.border },
  arrow: { fontSize: 27, fontWeight: "800" },
}));
