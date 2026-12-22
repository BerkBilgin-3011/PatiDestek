import React, { useEffect, useRef, useState } from "react";
import { Linking, StyleSheet } from "react-native";
import { WebView, WebViewMessageEvent } from "react-native-webview";
import { MAP_BASE_URL, MAP_HTML } from "./mapDocument";
import type { PointsMapProps } from "./pointsMapTypes";

export default function PointsMap({ markers, selectedId, userLocation, picked, onSelect, onPick }: PointsMapProps) {
  const webView = useRef<WebView<object>>(null);
  const [ready, setReady] = useState(0);
  const state = JSON.stringify({ markers, selectedId: selectedId ?? null, userLocation, picked }).replace(/</g, "\\u003c");

  useEffect(() => {
    if (ready) webView.current?.injectJavaScript(`window.updateMap(${state});true;`);
  }, [ready, state]);

  const onMessage = (event: WebViewMessageEvent) => {
    const message = JSON.parse(event.nativeEvent.data);
    if (message.type === "ready") setReady((count) => count + 1);
    if (message.type === "select") onSelect?.(message.id);
    if (message.type === "pick") onPick?.({ latitude: message.latitude, longitude: message.longitude });
  };

  return (
    <WebView<object>
      ref={webView}
      source={{ html: MAP_HTML, baseUrl: MAP_BASE_URL }}
      originWhitelist={["*"]}
      onMessage={onMessage}
      // Harita içindeki bağlantılar uygulamanın içinde değil tarayıcıda açılır.
      onShouldStartLoadWithRequest={(request) => {
        if (request.url === MAP_BASE_URL || request.url.startsWith("about:") || request.url.startsWith("data:")) return true;
        Linking.openURL(request.url);
        return false;
      }}
      style={StyleSheet.absoluteFill}
    />
  );
}
