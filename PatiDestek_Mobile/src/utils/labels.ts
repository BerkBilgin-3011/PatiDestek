import { markers, tones } from "../theme";

export type Option = { value: string; label: string };

const toMap = (options: Option[]) => Object.fromEntries(options.map((o) => [o.value, o.label]));

export const animalOptions: Option[] = [
  { value: "cat", label: "🐱 Kedi" },
  { value: "dog", label: "🐶 Köpek" },
  { value: "mixed", label: "🐾 Karma" },
];
export const needOptions: Option[] = [
  { value: "food", label: "Mama" },
  { value: "water", label: "Su" },
  { value: "both", label: "Mama ve su" },
  { value: "nest", label: "Yuva" },
];
export const taskTypeOptions: Option[] = [
  { value: "food", label: "🥣 Mama" },
  { value: "water", label: "💧 Su" },
  { value: "nest", label: "🏠 Yuva" },
  { value: "health", label: "🩺 Sağlık" },
  { value: "transport", label: "🚗 Nakil" },
  { value: "shelter", label: "🏥 Barınak" },
  { value: "cleaning", label: "🧹 Temizlik" },
  { value: "other", label: "📋 Diğer" },
];
export const priorityOptions: Option[] = [
  { value: "low", label: "Düşük" },
  { value: "normal", label: "Normal" },
  { value: "high", label: "Yüksek" },
  { value: "urgent", label: "Acil" },
];
export const roleOptions: Option[] = [
  { value: "volunteer", label: "Gönüllü" },
  { value: "moderator", label: "Moderatör" },
  { value: "admin", label: "Yönetici" },
  { value: "super_admin", label: "Süper Yönetici" },
];
export const trustOptions: Option[] = [
  { value: "1", label: "Yeni" },
  { value: "2", label: "Doğrulanmış" },
  { value: "3", label: "Güvenilir" },
  { value: "4", label: "Üst düzey" },
];
export const levelOptions: Option[] = ["Yeni Gönüllü", "Aktif", "Destekçi", "Kahraman", "Öncü"].map((v) => ({
  value: v,
  label: v,
}));
export const reportReasons: Option[] = ["Yanlış konum", "Uygunsuz içerik", "Hayvan artık orada değil", "Diğer"].map(
  (v) => ({ value: v, label: v }),
);

export const animalLabels = toMap(animalOptions);
export const needLabels = toMap(needOptions);
/** "feeding" yalnızca eski görevlerde bulunur. */
export const taskTypeLabels: Record<string, string> = { ...toMap(taskTypeOptions), feeding: "🥣 Besleme" };
export const priorityLabels = toMap(priorityOptions);
export const roleLabels = toMap(roleOptions);
export const trustLabels = toMap(trustOptions);

export const incidentOptions: Option[] = [
  { value: "injured", label: "🩹 Yaralı" },
  { value: "accident", label: "🚗 Trafik kazası" },
  { value: "sick", label: "🤒 Hasta" },
  { value: "trapped", label: "🕳️ Mahsur kalmış" },
  { value: "orphan", label: "🍼 Annesiz yavru" },
  { value: "abuse", label: "✋ Kötü muamele" },
  { value: "other", label: "❗ Diğer" },
];
export const urgencyOptions: Option[] = [
  { value: "critical", label: "Hayati tehlike" },
  { value: "high", label: "Yüksek" },
  { value: "medium", label: "Orta" },
  { value: "low", label: "Düşük" },
];
export const incidentLabels = toMap(incidentOptions);
export const urgencyLabels = toMap(urgencyOptions);

type Status = { label: string; color: string };

export const pointStatus: Record<string, Status & { marker: string }> = {
  needed: { label: "Yardım bekliyor", color: tones.orange, marker: markers.orange },
  claimed: { label: "Üstlenildi", color: tones.blue, marker: markers.blue },
  fed: { label: "Tamamlandı", color: tones.green, marker: markers.green },
  hidden: { label: "Gizli", color: tones.gray, marker: markers.gray },
  expired: { label: "Süresi doldu", color: tones.gray, marker: markers.gray },
};
export const taskStatus: Record<string, Status> = {
  pending: { label: "Bekliyor", color: tones.orange },
  in_progress: { label: "Devam ediyor", color: tones.blue },
  submitted: { label: "İncelemede", color: tones.purple },
  approved: { label: "Onaylandı", color: tones.green },
  rejected: { label: "Reddedildi", color: tones.red },
};
export const reportStatus: Record<string, Status> = {
  open: { label: "Açık", color: tones.orange },
  resolved: { label: "Çözüldü", color: tones.green },
  dismissed: { label: "Geçersiz", color: tones.gray },
};

export const emergencyStatus: Record<string, Status> = {
  open: { label: "Yardım bekliyor", color: tones.red },
  in_progress: { label: "Yardım yolda", color: tones.blue },
  resolved: { label: "Çözüldü", color: tones.green },
  cancelled: { label: "İptal edildi", color: tones.gray },
};
export const campaignStatus: Record<string, Status> = {
  draft: { label: "Taslak", color: tones.gray },
  published: { label: "Yayında", color: tones.green },
  closed: { label: "Kapandı", color: tones.orange },
};

/** Sunucu tarihleri UTC'dir; saat dilimi yazmayan değerler de UTC sayılır. */
export function parseDate(value: string): Date {
  return new Date(/(Z|[+-]\d{2}:\d{2})$/.test(value) ? value : `${value}Z`);
}

export function timeAgo(value: string): string {
  const minutes = Math.max(0, Math.round((Date.now() - parseDate(value).getTime()) / 60000));
  if (minutes < 1) return "şimdi";
  if (minutes < 60) return `${minutes} dk önce`;
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)} sa önce`;
  if (minutes < 7 * 24 * 60) return `${Math.floor(minutes / 1440)} gün önce`;
  return formatDate(value);
}

export function formatDate(value?: string | null, withTime = false): string {
  if (!value) return "";
  const date = parseDate(value);
  return withTime
    ? date.toLocaleString("tr-TR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })
    : date.toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" });
}
