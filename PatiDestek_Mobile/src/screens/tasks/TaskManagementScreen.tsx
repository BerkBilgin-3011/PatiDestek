import React, { useState } from "react";
import { Button, Chips, Field, LoadState, Message, Row, Screen } from "../../components/ui";
import { apiRequest } from "../../services/api";
import type { AssignedTask, Navigate, Permissions } from "../../types";
import { useLoad } from "../../utils/useLoad";
import TaskCard from "./TaskCard";

const filters: Record<string, string[] | null> = {
  submitted: ["submitted"],
  open: ["pending", "in_progress", "rejected"],
  approved: ["approved"],
  all: null,
};

export default function TaskManagementScreen({ userId, permissions, navigate }: {
  userId: number; permissions: Permissions; navigate: Navigate;
}) {
  const { data, loading, error, reload } = useLoad<AssignedTask[]>(() => apiRequest("/moderator/tasks"), []);
  const [filter, setFilter] = useState("all");
  const [rejectingId, setRejectingId] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const [busyId, setBusyId] = useState<number | null>(null);
  const [failure, setFailure] = useState("");
  const [message, setMessage] = useState("");

  const statuses = filters[filter];
  const tasks = (data ?? []).filter((t) => !statuses || statuses.includes(t.status));
  const count = (key: string) => (data ?? []).filter((t) => !filters[key] || filters[key]!.includes(t.status)).length;

  const review = async (task: AssignedTask, approved: boolean) => {
    setBusyId(task.id);
    setFailure("");
    setMessage("");
    try {
      await apiRequest(`/moderator/tasks/${task.id}/review`, "PATCH", { approved, review_note: approved ? null : note.trim() });
      setRejectingId(null);
      setNote("");
      setMessage(`“${task.title}” ${approved ? "onaylandı" : "reddedildi"}.`);
      await reload();
    } catch (e: any) {
      setFailure(e?.message || "İnceleme kaydedilemedi.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Screen title="Görev Yönetimi" subtitle="Atanan görevleri izle, teslim edilenleri incele.">
      {permissions.can_assign_tasks ? <Button label="📋 Yeni Görev" onPress={() => navigate("createTask")} /> : null}
      <Row style={{ marginTop: 16 }}>
        <Chips
          value={filter} onChange={setFilter}
          options={[
            { value: "all", label: `Tümü (${count("all")})` },
            { value: "submitted", label: `İncelemede (${count("submitted")})` },
            { value: "open", label: `Açık (${count("open")})` },
            { value: "approved", label: `Onaylanan (${count("approved")})` },
          ]}
        />
      </Row>
      <Message text={message} />
      <Message text={failure} kind="error" />
      <LoadState loading={loading && !data} error={error} onRetry={reload} empty={!tasks.length && "Bu durumda görev yok."} />
      {tasks.map((task) => (
        <TaskCard key={task.id} task={task} showAssignee>
          {task.status === "submitted" && permissions.can_review_tasks && task.assigned_to === userId ? (
            <Message text="Bu senin görevin. Başka bir yetkili incelemeli." />
          ) : task.status === "submitted" && permissions.can_review_tasks ? (
            rejectingId === task.id ? (
              <>
                <Field label="Reddetme nedeni" value={note} onChangeText={setNote} multiline maxLength={1000} placeholder="Gönüllünün neyi düzeltmesi gerektiğini yaz." />
                <Row>
                  <Button label="Vazgeç" kind="secondary" onPress={() => setRejectingId(null)} style={{ flex: 1 }} />
                  <Button label="Reddet" kind="danger" onPress={() => review(task, false)} loading={busyId === task.id} disabled={note.trim().length < 3} style={{ flex: 1 }} />
                </Row>
              </>
            ) : (
              <Row>
                <Button label="Reddet" kind="secondary" onPress={() => { setRejectingId(task.id); setNote(""); }} disabled={busyId !== null} style={{ flex: 1 }} />
                <Button label="Onayla" onPress={() => review(task, true)} loading={busyId === task.id} disabled={busyId !== null} style={{ flex: 1 }} />
              </Row>
            )
          ) : null}
        </TaskCard>
      ))}
    </Screen>
  );
}
