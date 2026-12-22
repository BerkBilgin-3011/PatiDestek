import React, { useState } from "react";
import { Badge, Body, Button, Card, Chips, Field, LoadState, Message, Muted, Screen } from "../../components/ui";
import { apiRequest } from "../../services/api";
import { tones } from "../../theme";
import { formatDate } from "../../utils/labels";
import { useLoad } from "../../utils/useLoad";

type Request = {
  id: number; user_name: string; message: string; reply: string | null; replied_by_name: string | null;
  status: string; created_at: string; replied_at: string | null;
};

const statuses = [
  { value: "open", label: "Yanıt bekleyen" },
  { value: "answered", label: "Yanıtlanan" },
  { value: "all", label: "Tümü" },
];

export default function SupportRequestsScreen() {
  const [status, setStatus] = useState("open");
  const { data, loading, error, reload } = useLoad<Request[]>(() => apiRequest(`/moderation/support?status=${status}`), [status]);
  const [active, setActive] = useState<number | null>(null);
  const [reply, setReply] = useState("");
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState("");
  const [failure, setFailure] = useState("");

  const choose = (id: number | null) => {
    setActive(id);
    setReply("");
    setMessage("");
    setFailure("");
  };

  const send = async (item: Request) => {
    setSending(true);
    setFailure("");
    try {
      await apiRequest(`/moderation/support/${item.id}/reply`, "POST", { reply: reply.trim() });
      choose(null);
      setMessage(`Yanıtın ${item.user_name} adlı kullanıcıya gönderildi.`);
    } catch (e: any) {
      setFailure(e?.message || "Yanıt gönderilemedi.");
    } finally {
      setSending(false);
      reload();
    }
  };

  return (
    <Screen title="Destek Mesajları" subtitle="Kullanıcıların ekibe yazdıkları">
      <Card style={{ marginBottom: 4 }}><Chips options={statuses} value={status} onChange={(value) => { choose(null); setStatus(value); }} /></Card>
      <Message text={message} />
      <Message text={failure} kind="error" />
      <LoadState loading={loading && !data} error={error} onRetry={reload} empty={data?.length === 0 && "Bu durumda mesaj yok."} />
      {data?.map((item) => (
        <Card key={item.id}>
          <Badge label={item.reply ? "Yanıtlandı" : "Yanıt bekliyor"} color={item.reply ? tones.green : tones.orange} />
          <Body>{item.message}</Body>
          <Muted>{item.user_name} · {formatDate(item.created_at, true)}</Muted>
          {item.reply ? (
            <>
              <Body>↳ {item.reply}</Body>
              <Muted>{item.replied_by_name} · {formatDate(item.replied_at, true)}</Muted>
            </>
          ) : active === item.id ? (
            <>
              <Field label="Yanıtın" value={reply} onChangeText={setReply} multiline maxLength={1500} />
              <Button label="Yanıtı Gönder" onPress={() => send(item)} loading={sending} disabled={reply.trim().length < 2} />
              <Button label="Vazgeç" kind="secondary" onPress={() => choose(null)} disabled={sending} />
            </>
          ) : <Button label="Yanıtla" kind="secondary" onPress={() => choose(item.id)} disabled={sending} />}
        </Card>
      ))}
    </Screen>
  );
}
