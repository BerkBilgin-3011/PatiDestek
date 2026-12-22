import React, { ReactNode } from "react";
import { Text } from "react-native";
import { Badge, Body, Button, Card, Muted, Row } from "../../components/ui";
import { createStyles, tones } from "../../theme";
import type { AssignedTask } from "../../types";
import { openDirections } from "../../utils/device";
import { formatDate, parseDate, priorityLabels, taskStatus, taskTypeLabels } from "../../utils/labels";

export default function TaskCard({ task, showAssignee, children }: {
  task: AssignedTask; showAssignee?: boolean; children?: ReactNode;
}) {
  const styles = useStyles();
  const open = task.status === "pending" || task.status === "in_progress" || task.status === "rejected";
  const late = open && task.due_date && parseDate(task.due_date) < new Date();
  const important = task.priority === "high" || task.priority === "urgent";
  const { latitude, longitude } = task;

  return (
    <Card>
      <Text style={styles.title}>{task.title}</Text>
      <Row style={{ marginTop: 8 }}>
        <Badge label={taskStatus[task.status]?.label ?? task.status} color={taskStatus[task.status]?.color} />
        <Badge label={taskTypeLabels[task.task_type] ?? task.task_type} />
        {important ? <Badge label={`Öncelik: ${priorityLabels[task.priority]}`} color={tones.red} /> : null}
      </Row>
      <Body>{task.description}</Body>
      {task.location_name ? <Body>📍 {task.location_name}</Body> : null}
      {task.due_date ? <Body>{late ? "⚠️ Süresi geçti: " : "🗓️ Son tarih: "}{formatDate(task.due_date)}</Body> : null}
      <Muted>
        {showAssignee ? `Gönüllü: ${task.assigned_to_name ?? "-"} · ` : ""}
        Atayan: {task.assigned_by_name ?? "-"} · {formatDate(task.created_at)}
      </Muted>
      {task.completion_note ? <Body>Teslim notu: {task.completion_note}</Body> : null}
      {task.review_note ? <Body>İnceleme notu: {task.review_note}</Body> : null}
      {latitude != null && longitude != null ? (
        <Button label="Yol Tarifi Al" kind="secondary" onPress={() => openDirections({ latitude, longitude })} />
      ) : null}
      {children}
    </Card>
  );
}

const useStyles = createStyles((colors) => ({ title: { fontSize: 16, fontWeight: "800", color: colors.text } }));
