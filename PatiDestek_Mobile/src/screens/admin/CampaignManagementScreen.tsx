import React, { useState } from "react";
import CampaignCard from "../../components/CampaignCard";
import { Badge, Button, ConfirmModal, LoadState, Message, Row, Screen } from "../../components/ui";
import { apiRequest } from "../../services/api";
import type { Campaign, Navigate } from "../../types";
import { campaignStatus } from "../../utils/labels";
import { useLoad } from "../../utils/useLoad";

type Action = "publish" | "close" | "delete";

export default function CampaignManagementScreen({ navigate }: { navigate: Navigate }) {
  const { data, loading, error, reload } = useLoad<{ audience: number; campaigns: Campaign[] }>(() => apiRequest("/admin/campaigns"), []);
  const [pending, setPending] = useState<{ item: Campaign; action: Action } | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  const [message, setMessage] = useState("");

  const dialogs: Record<Action, { title: string; text: string; label: string }> = {
    publish: { title: "Görevi yayınla", label: "Yayınla", text: `${data?.audience ?? 0} kullanıcıya bildirim gidecek. Yayınlanan görev sonradan değiştirilemez.` },
    close: { title: "Görevi kapat", label: "Kapat", text: "Yeni kimse katılamaz. Katılanlar görevlerini teslim etmeye devam edebilir." },
    delete: { title: "Taslağı sil", label: "Sil", text: "Taslak kalıcı olarak silinir, geri alınamaz." },
  };

  const apply = async () => {
    if (!pending) return;
    const { item, action } = pending;
    setBusy(true);
    setFailure("");
    setMessage("");
    try {
      const path = `/admin/campaigns/${item.id}`;
      const result = action === "delete" ? await apiRequest(path, "DELETE") : await apiRequest(`${path}/${action}`, "POST");
      setMessage(action === "publish" ? `Görev yayınlandı, ${result.notified} kullanıcıya bildirim gitti.` : action === "close" ? "Görev kapatıldı." : "Taslak silindi.");
    } catch (e: any) {
      setFailure(e?.message || "İşlem tamamlanamadı.");
    } finally {
      setBusy(false);
      setPending(null);
      reload();
    }
  };

  const dialog = pending ? dialogs[pending.action] : null;

  return (
    <Screen title="Yayınlanan Görevler 📣" subtitle="Herkese açık görev hazırla. Yayınladığında tüm kullanıcılara bildirim gider.">
      <Button label="📣 Yeni Herkese Açık Görev" onPress={() => navigate("createTask")} />
      <Message text={message} />
      <Message text={failure} kind="error" />
      <LoadState loading={loading && !data} error={error} onRetry={reload} empty={data?.campaigns.length === 0 && "Henüz herkese açık görev yok."} />
      {data?.campaigns.map((item) => (
        <CampaignCard key={item.id} item={item} badge={<Badge label={campaignStatus[item.status].label} color={campaignStatus[item.status].color} />}>
          {item.status === "draft" ? (
            <>
              <Button label="📣 Yayınla" onPress={() => setPending({ item, action: "publish" })} disabled={busy} />
              <Row>
                <Button label="Düzenle" kind="secondary" onPress={() => navigate("createTask", { id: item.id })} disabled={busy} style={{ flex: 1 }} />
                <Button label="Sil" kind="secondary" onPress={() => setPending({ item, action: "delete" })} disabled={busy} style={{ flex: 1 }} />
              </Row>
            </>
          ) : null}
          {item.status === "published" ? <Button label="Görevi Kapat" kind="secondary" onPress={() => setPending({ item, action: "close" })} disabled={busy} /> : null}
        </CampaignCard>
      ))}
      <ConfirmModal visible={!!dialog} title={dialog?.title ?? ""} text={dialog?.text ?? ""} confirmLabel={dialog?.label ?? ""}
        danger={pending?.action === "delete"} loading={busy} onConfirm={apply} onCancel={() => setPending(null)} />
    </Screen>
  );
}
