import React, { useState } from "react";
import CampaignCard from "../../components/CampaignCard";
import { Button, LoadState, Message, Screen } from "../../components/ui";
import { apiRequest } from "../../services/api";
import type { Campaign, Navigate } from "../../types";
import { openDirections } from "../../utils/device";
import { useLoad } from "../../utils/useLoad";

export default function CampaignScreen({ id, navigate }: { id: number; navigate: Navigate }) {
  const { data: item, loading, error, reload } = useLoad<Campaign>(() => apiRequest(`/campaigns/${id}`), [id]);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");

  const join = async () => {
    setBusy(true);
    setFailure("");
    try {
      await apiRequest(`/campaigns/${id}/join`, "POST");
    } catch (e: any) {
      setFailure(e?.message || "Göreve katılamadın.");
    } finally {
      setBusy(false);
      reload();
    }
  };

  const closed = !item ? "" : item.my_status ? "" : item.status !== "published" ? "Bu görev kapandı."
    : item.is_expired ? "Bu görevin süresi doldu." : item.is_full ? "Bu görevin kontenjanı doldu." : "";

  return (
    <Screen title="Herkese Açık Görev" subtitle="Katıl, görevi yap, notunu yazıp teslim et. Onaylanınca rozet kazanırsın.">
      <LoadState loading={loading && !item} error={error} onRetry={reload} />
      {item ? (
        <>
          <CampaignCard item={item} />
          <Message text={failure} kind="error" />
          <Message text={closed} />
          {item.latitude != null && item.longitude != null ? (
            <Button label="📍 Yol Tarifi Al" kind="secondary" onPress={() => openDirections({ latitude: item.latitude!, longitude: item.longitude! })} />
          ) : null}
          {item.can_join ? <Button label="🤝 Göreve Katıl" onPress={join} loading={busy} /> : null}
          {item.my_status ? (
            <>
              <Message text="Bu göreve katıldın. Bitirince Görevlerim ekranından teslim et." />
              <Button label="Görevlerime Git" onPress={() => navigate("tasks")} />
            </>
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}
