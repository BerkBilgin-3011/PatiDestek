import React from "react";
import { Body, Card, Screen } from "../components/ui";

export default function ComingSoonScreen({ title }: { title: string }) {
  return (
    <Screen title={title}>
      <Card><Body>Bu bölüm hazırlanıyor, yakında kullanıma açılacak.</Body></Card>
    </Screen>
  );
}
