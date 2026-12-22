import React, { useState } from "react";
import { Badge, Body, Button, Card, Chips, ConfirmModal, LoadState, Message, Muted, Row, Screen } from "../../components/ui";
import { apiRequest } from "../../services/api";
import type { Navigate, Permissions } from "../../types";
import { formatDate, pointStatus, reportStatus } from "../../utils/labels";
import { useLoad } from "../../utils/useLoad";

type Report = {
  id: number; reason: string; details: string | null; status: string; created_at: string;
  reporter_name: string | null; reported_user_id: number | null; reported_user_name: string | null;
  point_id: number | null; point_description: string | null; point_status: string | null;
};

export default function ReportsScreen({ permissions, navigate }: {
  permissions: Permissions; navigate: Navigate;
}) {
  const [status, setStatus] = useState("open");
  const { data, loading, error, reload } = useLoad<Report[]>(() => apiRequest(`/moderation/reports?status=${status}`), [status]);
  const [busy, setBusy] = useState(false);
  const [hiding, setHiding] = useState<Report | null>(null);
  const [failure, setFailure] = useState("");
  const [message, setMessage] = useState("");

  const run = async (action: () => Promise<unknown>, done: string) => {
    setBusy(true);
    setFailure("");
    setMessage("");
    try {
      await action();
      setMessage(done);
    } catch (e: any) {
      setFailure(e?.message || "İşlem tamamlanamadı.");
    } finally {
      setBusy(false);
      setHiding(null);
      reload();
    }
  };

  const review = (report: Report, result: "resolved" | "dismissed") =>
    run(() => apiRequest(`/moderation/reports/${report.id}`, "PATCH", { status: result }),
      result === "resolved" ? "Şikâyet çözüldü olarak kapatıldı." : "Şikâyet geçersiz olarak kapatıldı.");

  return (
    <Screen title="Şikâyetler" subtitle="Kullanıcıların bildirdiği sorunlar">
      <Row style={{ marginTop: 14 }}>
        <Chips value={status} onChange={setStatus} options={[
          { value: "open", label: "Açık" }, { value: "resolved", label: "Çözülen" },
          { value: "dismissed", label: "Geçersiz" }, { value: "all", label: "Tümü" },
        ]} />
      </Row>
      <Message text={message} />
      <Message text={failure} kind="error" />
      <LoadState loading={loading} error={error} onRetry={reload} empty={data?.length === 0 && "Bu durumda şikâyet yok."} />
      {!loading && !error ? data?.map((r) => (
        <Card key={r.id}>
          <Row>
            <Badge label={reportStatus[r.status]?.label ?? r.status} color={reportStatus[r.status]?.color} />
            <Muted>{formatDate(r.created_at, true)}</Muted>
          </Row>
          <Body>{r.reason}</Body>
          {r.details ? <Muted>{r.details}</Muted> : null}
          {r.point_id ? (
            <Body>📍 Nokta #{r.point_id}: {r.point_description || "Açıklama yok"} ({pointStatus[r.point_status ?? ""]?.label ?? "Silinmiş"})</Body>
          ) : null}
          {r.reported_user_id ? <Body>👤 {r.reported_user_name}</Body> : null}
          <Muted>Bildiren: {r.reporter_name ?? "-"}</Muted>

          {r.point_id && r.point_status && r.point_status !== "hidden" && permissions.can_manage_feeding_points ? (
            <Button label="Noktayı Gizle" kind="secondary" onPress={() => setHiding(r)} disabled={busy} />
          ) : null}
          {r.reported_user_id && permissions.can_view_users ? (
            <Button label="Kullanıcıyı Aç" kind="secondary" onPress={() => navigate("userDetail", { id: r.reported_user_id! })} />
          ) : null}
          {r.status === "open" ? (
            <Row>
              <Button label="Geçersiz" kind="secondary" onPress={() => review(r, "dismissed")} disabled={busy} style={{ flex: 1 }} />
              <Button label="Çözüldü" onPress={() => review(r, "resolved")} disabled={busy} style={{ flex: 1 }} />
            </Row>
          ) : null}
        </Card>
      )) : null}
      <ConfirmModal
        visible={!!hiding} title="Noktayı gizle" confirmLabel="Gizle" danger loading={busy}
        text="Nokta haritadan kaldırılır. Besleme Noktaları ekranından yeniden açabilirsin."
        onCancel={() => setHiding(null)}
        onConfirm={() => run(() => apiRequest(`/moderation/points/${hiding!.point_id}/hide`, "POST"), "Nokta gizlendi.")}
      />
    </Screen>
  );
}
