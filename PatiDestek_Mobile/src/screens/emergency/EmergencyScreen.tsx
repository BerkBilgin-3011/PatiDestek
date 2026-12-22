import React, { useState } from "react";
import { Linking, Text, View } from "react-native";
import EmergencyCard from "../../components/EmergencyCard";
import { Button, Card, Chips, Heading, LoadState, Muted, Row, Screen } from "../../components/ui";
import { apiRequest } from "../../services/api";
import type { CurrentUser, Emergency, Navigate } from "../../types";
import { useLoad } from "../../utils/useLoad";
import { createStyles } from "../../theme";

const tips = [
  "Önce kendi güvenliğin: trafiğe çıkma. Korkmuş veya canı yanan hayvan ısırabilir.",
  "Hayvanı zorla taşıma. İlaç, su ya da yiyecek vermeye çalışma.",
  "Isırılır veya tırmalanırsan yarayı bol su ve sabunla yıka, hemen bir sağlık kuruluşuna git.",
];

export default function EmergencyScreen({ user, navigate }: { user: CurrentUser; navigate: Navigate }) {
  const styles = useStyles();
  const [tab, setTab] = useState("active");
  const { data, loading, error, reload } = useLoad<Emergency[]>(() => apiRequest(`/emergencies/${tab}`), [tab]);
  const canHelp = user.is_verified && user.trust_level >= 2;

  return (
    <Screen title="Acil Durum 🚨" subtitle="Yardıma muhtaç bir hayvan gördüysen çağrı aç, yakındaki gönüllüler harekete geçsin.">
      <Button label="🆘 Yardım Çağrısı Aç" kind="danger" onPress={() => navigate("emergencyForm")} disabled={!canHelp} style={styles.sos} />
      {!canHelp ? <Muted>Çağrı açmak ve çağrılara gitmek için e-postanı doğrulaman gerekir.</Muted> : null}

      <Card>
        <Text style={styles.cardTitle}>Beklerken ne yapmalı?</Text>
        {tips.map((tip) => <Text key={tip} style={styles.tip}>• {tip}</Text>)}
        <Row>
          <Button label="📞 112 Acil" kind="secondary" onPress={() => Linking.openURL("tel:112")} style={styles.half} />
          <Button label="📞 153 Belediye" kind="secondary" onPress={() => Linking.openURL("tel:153")} style={styles.half} />
        </Row>
        <Muted>Eziyet veya tehlike varsa 112'yi ara. 153 bazı illerde kullanılmaz, o zaman belediyeni ara. Bu uygulama resmî ihbarın yerine geçmez.</Muted>
      </Card>

      <Heading>Çağrılar</Heading>
      <Chips options={[{ value: "active", label: "Aktif çağrılar" }, { value: "mine", label: "Çağrılarım" }]} value={tab} onChange={setTab} />
      <LoadState
        loading={loading} error={error} onRetry={reload}
        empty={data?.length === 0 && (tab === "active" ? "Şu anda aktif çağrı yok. 💚" : "Açtığın veya yardım ettiğin bir çağrı yok.")}
      />
      <View>
        {!loading && !error ? data?.map((item) => (
          <EmergencyCard key={item.id} item={item} onPress={() => navigate("emergencyDetail", { id: item.id })} />
        )) : null}
      </View>
    </Screen>
  );
}

const useStyles = createStyles((colors) => ({
  sos: { minHeight: 60, marginTop: 16 },
  half: { flex: 1, minWidth: 130 },
  cardTitle: { fontSize: 15, fontWeight: "800", color: colors.text, marginBottom: 4 },
  tip: { fontSize: 13, color: colors.text, lineHeight: 20, marginTop: 6 },
}));
