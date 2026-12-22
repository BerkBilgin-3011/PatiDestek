import React, { useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { Badge, Body, Button, Card, Chips, Field, Heading, LoadState, Message, Muted, Screen } from "../../components/ui";
import { apiRequest } from "../../services/api";
import { createStyles, tones, useColors } from "../../theme";
import { formatDate } from "../../utils/labels";
import { useLoad } from "../../utils/useLoad";

type Topic = { question: string; answer: string };
type Line = { id: number; from: "me" | "bot"; text: string; needsHuman?: boolean };
type Request = { id: number; message: string; reply: string | null; status: string; created_at: string; replied_at: string | null };

const tabs = [
  { value: "ask", label: "💡 Soru Sor" },
  { value: "team", label: "✉️ Ekibe Yaz" },
];

/** Yanıt bildiriminden gelindiğinde doğrudan mesajlar açılır. */
export default function SupportScreen({ showMessages }: { showMessages: boolean }) {
  const [tab, setTab] = useState(showMessages ? "team" : "ask");
  const [lines, setLines] = useState<Line[]>([]);
  return (
    <Screen title="Yardım ve Destek" subtitle="Cevabı hemen bul veya destek ekibine yaz.">
      <View style={{ height: 14 }} />
      <Chips options={tabs} value={tab} onChange={setTab} />
      {tab === "ask" ? <Ask lines={lines} setLines={setLines} onWrite={() => setTab("team")} /> : <Team />}
    </Screen>
  );
}

function Ask({ lines, setLines, onWrite }: {
  lines: Line[]; setLines: React.Dispatch<React.SetStateAction<Line[]>>; onWrite: () => void;
}) {
  const colors = useColors();
  const styles = useStyles();
  const { data, loading, error, reload } = useLoad<Topic[]>(() => apiRequest("/support/faq"), []);
  const [question, setQuestion] = useState("");
  const [open, setOpen] = useState<number | null>(null);
  const [asking, setAsking] = useState(false);
  const [failure, setFailure] = useState("");

  const ask = async () => {
    const text = question.trim();
    if (text.length < 2 || asking) return;
    setAsking(true);
    setFailure("");
    setQuestion("");
    setLines((old) => [...old, { id: old.length, from: "me", text }]);
    try {
      const result = await apiRequest<{ answer: string; needs_human: boolean }>("/support/chat", "POST", { message: text });
      setLines((old) => [...old, { id: old.length, from: "bot", text: result.answer, needsHuman: result.needs_human }]);
    } catch (e: any) {
      setFailure(e?.message || "Yanıt alınamadı.");
    } finally {
      setAsking(false);
    }
  };

  return (
    <>
      <Card>
        {lines.length === 0 ? <Muted>Merak ettiğini kendi cümlenle yaz. Yanıtlar otomatik gelir.</Muted> : null}
        {lines.map((line) => (
          <View key={line.id} style={[styles.bubble, line.from === "me" ? styles.mine : styles.theirs]}>
            <Text style={line.from === "me" ? styles.mineText : styles.theirsText}>{line.text}</Text>
          </View>
        ))}
        {asking ? <ActivityIndicator color={colors.accent} style={{ alignSelf: "flex-start", margin: 12 }} /> : null}
        <Message text={failure} kind="error" />
        {lines.length && lines[lines.length - 1].needsHuman ? <Button label="Ekibe Yaz" kind="secondary" onPress={onWrite} /> : null}
        <Field label="Sorun" value={question} onChangeText={setQuestion} maxLength={1500} placeholder="Örneğin: Nasıl rozet kazanırım?" onSubmitEditing={ask} returnKeyType="send" submitBehavior="submit" />
        <Button label="Sor" onPress={ask} loading={asking} disabled={question.trim().length < 2} />
      </Card>

      <Heading>Sık Sorulanlar</Heading>
      <LoadState loading={loading && !data} error={error} onRetry={reload} />
      {data?.map((topic, index) => (
        <Pressable key={topic.question} onPress={() => setOpen(open === index ? null : index)} accessibilityRole="button"
          accessibilityState={{ expanded: open === index }} style={styles.topic}>
          <View style={styles.topicTop}>
            <Text style={styles.topicTitle}>{topic.question}</Text>
            <Text style={styles.topicSign}>{open === index ? "−" : "+"}</Text>
          </View>
          {open === index ? <Body>{topic.answer}</Body> : null}
        </Pressable>
      ))}
    </>
  );
}

function Team() {
  const styles = useStyles();
  const { data, loading, error, reload } = useLoad<Request[]>(() => apiRequest("/support/requests/mine"), []);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState("");
  const [failure, setFailure] = useState("");

  const send = async () => {
    setSending(true);
    setMessage("");
    setFailure("");
    try {
      await apiRequest("/support/requests", "POST", { message: text.trim() });
      setText("");
      setMessage("Mesajın ekibe ulaştı. Yanıtlandığında bildirim alacaksın.");
      reload();
    } catch (e: any) {
      setFailure(e?.message || "Mesaj gönderilemedi.");
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      <Card>
        <Muted>Acil bir hayvan için buradan yazma, Acil Durum bölümünü kullan.</Muted>
        <Field label="Mesajın" value={text} onChangeText={setText} multiline maxLength={1500} placeholder="Sorununu veya önerini anlat." />
        <Button label="Gönder" onPress={send} loading={sending} disabled={text.trim().length < 10} />
        <Message text={message} />
        <Message text={failure} kind="error" />
      </Card>
      <Heading>Mesajlarım</Heading>
      <LoadState loading={loading && !data} error={error} onRetry={reload} empty={data?.length === 0 && "Henüz ekibe yazmadın."} />
      {data?.map((item) => (
        <Card key={item.id}>
          <Badge label={item.reply ? "Yanıtlandı" : "Yanıt bekliyor"} color={item.reply ? tones.green : tones.orange} />
          <Body>{item.message}</Body>
          <Muted>{formatDate(item.created_at)}</Muted>
          {item.reply ? (
            <View style={styles.reply}>
              <Text style={styles.replyTitle}>Destek ekibi</Text>
              <Body>{item.reply}</Body>
              <Muted>{formatDate(item.replied_at)}</Muted>
            </View>
          ) : null}
        </Card>
      ))}
    </>
  );
}

const useStyles = createStyles((colors) => ({
  bubble: { maxWidth: "88%", borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10, marginTop: 8 },
  mine: { alignSelf: "flex-end", backgroundColor: colors.accent, borderBottomRightRadius: 4 },
  theirs: { alignSelf: "flex-start", backgroundColor: colors.raised, borderBottomLeftRadius: 4 },
  mineText: { color: colors.onAccent, lineHeight: 20, fontSize: 14 },
  theirsText: { color: colors.text, lineHeight: 20, fontSize: 14 },
  topic: { backgroundColor: colors.surface, borderRadius: 14, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 15, paddingVertical: 13, marginBottom: 8 },
  topicTop: { flexDirection: "row", alignItems: "center", gap: 12 },
  topicTitle: { flex: 1, color: colors.text, fontWeight: "800", fontSize: 14, lineHeight: 20 },
  topicSign: { color: colors.accentText, fontSize: 22, fontWeight: "700", width: 18, textAlign: "center" },
  reply: { backgroundColor: colors.raised, borderRadius: 12, padding: 12, marginTop: 12 },
  replyTitle: { color: colors.accentText, fontWeight: "800", fontSize: 13 },
}));
