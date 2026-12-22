import React, { useState } from "react";
import Avatar from "../../components/Avatar";
import BadgeShowcase from "../../components/BadgeShowcase";
import { Badge, Body, Button, Card, Chips, ConfirmModal, Heading, LoadState, Message, Muted, Row, Screen, Stat } from "../../components/ui";
import { apiRequest } from "../../services/api";
import { tones, useColors } from "../../theme";
import type { AppUser, CurrentUser, Permissions, Role } from "../../types";
import { formatDate, levelOptions, roleLabels, roleOptions, taskStatus, trustOptions } from "../../utils/labels";
import { useLoad } from "../../utils/useLoad";

type Detail = AppUser & {
  created_points: number;
  reports_against: number;
  recent_tasks: { id: number; title: string; status: string; created_at: string }[];
};
type Change = { title: string; text: string; label: string; danger?: boolean; path: string; method?: string; body?: object };

const rank: Record<Role, number> = { volunteer: 0, moderator: 1, admin: 2, super_admin: 3 };

export default function UserDetailScreen({ id, me, permissions }: {
  id: number; me: CurrentUser; permissions: Permissions;
}) {
  const colors = useColors();
  const { data: user, loading, error, reload } = useLoad<Detail>(() => apiRequest(`/moderator/users/${id}`), [id]);
  const [change, setChange] = useState<Change | null>(null);
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState("");
  const [message, setMessage] = useState("");

  if (!user) {
    return (
      <Screen title="Kullanıcı">
        <LoadState loading={loading} error={error} onRetry={reload} />
      </Screen>
    );
  }

  const isMe = user.id === me.id;
  const canManage = !isMe && (me.role === "super_admin" || rank[user.role] < rank[me.role]);
  const name = user.full_name;

  const apply = async () => {
    if (!change) return;
    setSaving(true);
    setFailure("");
    setMessage("");
    try {
      await apiRequest(change.path, change.method ?? "PATCH", change.body);
      setMessage("Değişiklik kaydedildi.");
      await reload();
    } catch (e: any) {
      setFailure(e?.message || "Değişiklik kaydedilemedi.");
    } finally {
      setSaving(false);
      setChange(null);
    }
  };

  return (
    <Screen title={name} subtitle={user.email} leading={<Avatar name={user.avatar} size={76} />}>
      <Row style={{ marginTop: 12 }}>
        <Badge label={roleLabels[user.role]} />
        <Badge label={user.is_active ? "Aktif" : "Pasif"} color={user.is_active ? tones.green : colors.red} />
        <Badge label={user.is_verified ? "E-posta doğrulandı" : "E-posta doğrulanmadı"} color={user.is_verified ? tones.green : tones.orange} />
      </Row>
      <Muted>Kayıt: {formatDate(user.created_at)}</Muted>
      <Message text={message} />
      <Message text={failure} kind="error" />

      <Row style={{ marginTop: 16 }}>
        <Stat value={user.points} label="Puan" />
        <Stat value={user.completed_feedings} label="Besleme" />
        <Stat value={user.created_points} label="Eklenen nokta" />
      </Row>
      <Row style={{ marginTop: 8 }}>
        <Stat value={user.pending_assigned_tasks} label="Açık görev" />
        <Stat value={user.completed_assigned_tasks} label="Onaylanan görev" />
        <Stat value={user.reports_against} label="Hakkında şikâyet" />
      </Row>

      <Heading>Rozetleri</Heading>
      <BadgeShowcase badges={user.badges} emptyText="Bu kullanıcının henüz rozeti yok." />

      <Heading>Son Görevler</Heading>
      {user.recent_tasks.length === 0 ? <Muted>Bu kullanıcıya görev atanmamış.</Muted> : null}
      {user.recent_tasks.map((task) => (
        <Card key={task.id}>
          <Body>{task.title}</Body>
          <Row style={{ marginTop: 6 }}>
            <Badge label={taskStatus[task.status]?.label ?? task.status} color={taskStatus[task.status]?.color} />
            <Muted>{formatDate(task.created_at)}</Muted>
          </Row>
        </Card>
      ))}

      {isMe ? <Message text="Bu senin hesabın. Kendi rolünü, seviyeni ve hesap durumunu değiştiremezsin." /> : null}
      {!isMe && !canManage ? <Message text="Bu hesabın rolü seninkiyle aynı veya daha yüksek olduğu için değişiklik yapamazsın." /> : null}

      {canManage && !permissions.can_manage_levels && !permissions.can_manage_users
        ? <Message text="Bu hesabı görüntüleyebilirsin. Değişiklik yapmak için süper yöneticinin sana izin vermesi gerekir." /> : null}

      {canManage && permissions.can_manage_users && !user.is_verified ? (
        <>
          <Heading>E-posta Onayı</Heading>
          <Muted>Bu kişi doğrulanmadığı için nokta ekleyemez ve üstlenemez.</Muted>
          <Button label="Hesabı Onayla" disabled={saving} onPress={() => setChange({
            title: "Hesabı onayla", label: "Onayla", path: `/admin/users/${id}/verify`, method: "POST",
            text: `${name} adlı kullanıcının e-postası doğrulanmış sayılacak. Yalnızca tanıdığın veya kimliğinden emin olduğun kişileri onayla.`,
          })} />
        </>
      ) : null}

      {canManage && permissions.can_manage_levels ? (
        <>
          <Heading>Gönüllü Seviyesi</Heading>
          <Chips options={levelOptions} value={user.volunteer_level} disabled={saving} onChange={(level) => level !== user.volunteer_level && setChange({
            title: "Seviyeyi değiştir", label: "Değiştir", path: `/moderator/users/${id}/level`, body: { level },
            text: `${name} adlı kullanıcının seviyesi "${level}" olacak. Bundan sonra seviyesi puanına göre kendiliğinden değişmez.`,
          })} />
        </>
      ) : null}

      {canManage && permissions.can_manage_users ? (
        <>
          <Heading>Güven Seviyesi</Heading>
          <Chips options={trustOptions} value={String(user.trust_level)} disabled={saving} onChange={(value) => value !== String(user.trust_level) && setChange({
            title: "Güven seviyesini değiştir", label: "Değiştir", path: `/admin/users/${id}/trust`, body: { trust_level: Number(value) },
            text: `${name} adlı kullanıcının güven seviyesi "${trustOptions[Number(value) - 1].label}" olacak.${value === "1" ? " Bu seviyede nokta ekleyemez ve üstlenemez." : ""}`,
          })} />
        </>
      ) : null}

      {canManage && me.role === "super_admin" ? (
        <>
          <Heading>Rol</Heading>
          <Chips options={roleOptions} value={user.role} disabled={saving} onChange={(role) => role !== user.role && setChange({
            title: "Rolü değiştir", label: "Rolü Değiştir", danger: rank[role as Role] >= 2, path: `/admin/users/${id}/role`, body: { role },
            text: `${name} artık "${roleLabels[role]}" olacak.${
              role === "moderator" ? " Kayıtlı kullanıcıları görebilecek. Diğer izinlerini Moderatör Yetkileri ekranından açabilirsin."
                : rank[role as Role] >= 2 ? " Bu rol tüm yönetim işlemlerine erişir."
                : user.role === "moderator" ? " Moderatör izinleri silinir." : ""}`,
          })} />
        </>
      ) : null}

      {canManage && permissions.can_manage_users ? (
        <>
          <Heading>Hesap Durumu</Heading>
          <Button
            label={user.is_active ? "Hesabı Pasif Yap" : "Hesabı Aktif Yap"}
            kind={user.is_active ? "danger" : "primary"} disabled={saving} style={{ marginTop: 0 }}
            onPress={() => setChange({
              title: user.is_active ? "Hesabı pasif yap" : "Hesabı aktif yap",
              label: user.is_active ? "Pasif Yap" : "Aktif Yap", danger: user.is_active,
              path: `/admin/users/${id}/active`, body: { is_active: !user.is_active },
              text: user.is_active
                ? `${name} uygulamaya giremez. Üstlendiği besleme noktaları başka gönüllülere açılır. Hesabı sonra yeniden aktif yapabilirsin.`
                : `${name} uygulamaya yeniden girebilir.`,
            })}
          />
        </>
      ) : null}

      <ConfirmModal
        visible={!!change} title={change?.title ?? ""} text={change?.text ?? ""} confirmLabel={change?.label ?? ""}
        danger={change?.danger} loading={saving} onConfirm={apply} onCancel={() => setChange(null)}
      />
    </Screen>
  );
}
