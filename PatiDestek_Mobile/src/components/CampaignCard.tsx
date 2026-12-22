import React, { ReactNode } from "react";
import { Text } from "react-native";
import { createStyles, tones } from "../theme";
import type { Campaign } from "../types";
import { formatDate, priorityLabels, taskTypeLabels } from "../utils/labels";
import { Badge, Body, Card, Muted, Row } from "./ui";

export default function CampaignCard({ item, badge, onPress, children }: {
  item: Campaign; badge?: ReactNode; onPress?: () => void; children?: ReactNode;
}) {
  const styles = useStyles();
  const important = item.priority === "high" || item.priority === "urgent";
  return (
    <Card onPress={onPress}>
      <Text style={styles.title}>{item.title}</Text>
      <Row style={{ marginTop: 8 }}>
        {badge}
        <Badge label={taskTypeLabels[item.task_type] ?? item.task_type} />
        {important ? <Badge label={`Öncelik: ${priorityLabels[item.priority]}`} color={tones.red} /> : null}
        {item.my_status ? <Badge label="Katıldın" color={tones.blue} /> : null}
      </Row>
      <Body>{item.description}</Body>
      {item.location_name ? <Body>📍 {item.location_name}</Body> : null}
      <Muted>
        👥 {item.participants}{item.capacity ? `/${item.capacity}` : ""} katılımcı
        {item.due_date ? ` · Son tarih: ${formatDate(item.due_date)}` : ""}
      </Muted>
      {children}
    </Card>
  );
}

const useStyles = createStyles((colors) => ({ title: { fontSize: 16, fontWeight: "800", color: colors.text } }));
