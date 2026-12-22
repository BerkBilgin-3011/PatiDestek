import React, { useState } from "react";
import { View } from "react-native";
import EmergencyCard from "../../components/EmergencyCard";
import { Chips, LoadState, Row, Screen } from "../../components/ui";
import { apiRequest } from "../../services/api";
import type { Emergency, Navigate } from "../../types";
import { emergencyStatus } from "../../utils/labels";
import { useLoad } from "../../utils/useLoad";

const options = [{ value: "", label: "Tümü" }, ...Object.entries(emergencyStatus).map(([value, s]) => ({ value, label: s.label }))];

export default function EmergencyManagementScreen({ navigate }: { navigate: Navigate }) {
  const [status, setStatus] = useState("open");
  const { data, loading, error, reload } = useLoad<Emergency[]>(
    () => apiRequest(`/emergencies/management${status ? `?status=${status}` : ""}`), [status]);
  return (
    <Screen title="Acil Çağrılar" subtitle="Gönüllü atamak veya sonuçlandırmak için çağrıya dokun.">
      <Row style={{ marginTop: 14 }}><Chips options={options} value={status} onChange={setStatus} /></Row>
      <LoadState loading={loading} error={error} onRetry={reload} empty={data?.length === 0 && "Bu durumda çağrı yok."} />
      <View>
        {!loading && !error ? data?.map((item) => (
          <EmergencyCard key={item.id} item={item} onPress={() => navigate("emergencyDetail", { id: item.id })} />
        )) : null}
      </View>
    </Screen>
  );
}
