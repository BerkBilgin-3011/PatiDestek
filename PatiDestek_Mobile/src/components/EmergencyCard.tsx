import React from "react";
import { Text } from "react-native";
import { createStyles, tones, useColors } from "../theme";
import type { Emergency } from "../types";
import { animalLabels, emergencyStatus, incidentLabels, timeAgo, urgencyLabels } from "../utils/labels";
import { Badge, Body, Card, Muted, Row } from "./ui";

export default function EmergencyCard({ item, onPress }: { item: Emergency; onPress: () => void }) {
  const colors = useColors();
  const styles = useStyles();
  const status = emergencyStatus[item.status];
  const important = item.urgency === "critical" || item.urgency === "high";
  return (
    <Card onPress={onPress} style={item.status === "open" && styles.open}>
      <Text style={styles.title}>{incidentLabels[item.incident_type]} · {animalLabels[item.animal_type] ?? "Bilinmiyor"}</Text>
      <Row style={{ marginTop: 8 }}>
        <Badge label={status.label} color={status.color} />
        <Badge label={urgencyLabels[item.urgency]} color={important ? colors.red : tones.orange} />
        {item.is_mine ? <Badge label="Senin çağrın" /> : null}
        {item.is_responder ? <Badge label="Sen gidiyorsun" color={tones.blue} /> : null}
      </Row>
      <Body>{item.description}</Body>
      <Muted>{timeAgo(item.created_at)}{item.has_photo ? " · 📷 Fotoğraflı" : ""}</Muted>
    </Card>
  );
}

const useStyles = createStyles((colors) => ({
  open: { borderColor: colors.red, borderWidth: 1.5 },
  title: { fontSize: 16, fontWeight: "800", color: colors.text },
}));
