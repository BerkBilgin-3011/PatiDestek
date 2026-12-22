import React, { useState } from "react";
import { Body, Button, Card, ConfirmModal, Field, Heading, Message, Muted, Screen } from "../components/ui";
import { apiRequest } from "../services/api";
import { authService } from "../services/auth";
import type { CurrentUser } from "../types";

type Notice = { section: string; text: string; kind: "info" | "error" };

export default function AccountScreen({ user, onChanged, onDeleted }: {
  user: CurrentUser; onChanged: () => void; onDeleted: () => void;
}) {
  const [name, setName] = useState(user.full_name);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [repeat, setRepeat] = useState("");
  const [password, setPassword] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState<Notice | null>(null);

  const run = async (section: string, action: () => Promise<string>) => {
    setBusy(section);
    setNotice(null);
    try {
      setNotice({ section, text: await action(), kind: "info" });
    } catch (e: any) {
      setNotice({ section, text: e?.message || "İşlem tamamlanamadı.", kind: "error" });
    } finally {
      setBusy("");
      setConfirming(false);
    }
  };
  const show = (section: string) => (notice?.section === section ? <Message text={notice.text} kind={notice.kind} /> : null);

  const saveName = () => run("name", async () => {
    await apiRequest("/users/me", "PATCH", { full_name: name.trim() });
    onChanged();
    return "Adın güncellendi.";
  });

  const savePassword = () => run("password", async () => {
    if (next.length < 10) throw new Error("Yeni şifren en az 10 karakter olmalı.");
    if (next !== repeat) throw new Error("Yeni şifreler birbirinin aynısı değil.");
    await authService.changePassword(current, next);
    setCurrent("");
    setNext("");
    setRepeat("");
    return "Şifren değiştirildi. Diğer cihazlardaki oturumların kapandı.";
  });

  const remove = () => run("delete", async () => {
    await apiRequest("/users/me/delete", "POST", { password });
    onDeleted();
    return "";
  });

  return (
    <Screen title="Hesap Ayarları" subtitle={user.email}>
      <Card>
        <Heading first>Ad Soyad</Heading>
        <Field label="Görünen adın" value={name} onChangeText={setName} maxLength={100} autoCapitalize="words" autoComplete="name" />
        <Button label="Adı Kaydet" onPress={saveName} loading={busy === "name"} disabled={!!busy || name.trim().length < 2 || name.trim() === user.full_name} />
        {show("name")}
      </Card>

      <Card>
        <Heading first>Şifre Değiştir</Heading>
        <Field label="Şu anki şifren" value={current} onChangeText={setCurrent} secureTextEntry autoCapitalize="none" autoComplete="current-password" />
        <Field label="Yeni şifren" hint="En az 10 karakter" value={next} onChangeText={setNext} secureTextEntry autoCapitalize="none" autoComplete="new-password" />
        <Field label="Yeni şifren (tekrar)" value={repeat} onChangeText={setRepeat} secureTextEntry autoCapitalize="none" autoComplete="new-password" />
        <Button label="Şifreyi Değiştir" onPress={savePassword} loading={busy === "password"} disabled={!!busy || !current || !next || !repeat} />
        {show("password")}
      </Card>

      <Card>
        <Heading first>Hesabı Sil</Heading>
        <Body>Adın, e-postan, rozetlerin, bildirimlerin ve destek mesajların silinir. Eklediğin noktalar ve beslemeler isimsiz olarak kalır.</Body>
        <Muted>Bu işlem geri alınamaz.</Muted>
        <Field label="Onaylamak için şifreni yaz" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoComplete="current-password" />
        <Button label="Hesabımı Sil" kind="danger" onPress={() => setConfirming(true)} disabled={!!busy || !password} />
        {show("delete")}
      </Card>

      <ConfirmModal
        visible={confirming} danger loading={busy === "delete"} title="Hesabın kalıcı olarak silinsin mi?"
        text="Kişisel bilgilerin ve rozetlerin geri getirilemez." confirmLabel="Kalıcı Olarak Sil"
        onConfirm={remove} onCancel={() => setConfirming(false)}
      />
    </Screen>
  );
}
