import type { ImagePickerAsset } from "expo-image-picker";
import React, { useState } from "react";
import { Image, Platform, View } from "react-native";
import { pickPhoto } from "../utils/device";
import { Button, Message, Row } from "./ui";
import { createStyles } from "../theme";

export default function PhotoPicker({ photo, onChange }: {
  photo: ImagePickerAsset | null; onChange: (photo: ImagePickerAsset | null) => void;
}) {
  const styles = useStyles();
  const [error, setError] = useState("");

  const pick = async (source: "library" | "camera") => {
    setError("");
    try {
      const asset = await pickPhoto(source);
      if (asset) onChange(asset);
    } catch (e: any) {
      setError(e?.message || "Fotoğraf seçilemedi.");
    }
  };

  return (
    <View>
      {photo ? <Image source={{ uri: photo.uri }} style={styles.preview} resizeMode="cover" /> : null}
      <Row>
        {photo ? (
          <Button label="Fotoğrafı Kaldır" kind="secondary" onPress={() => onChange(null)} style={styles.button} />
        ) : (
          <>
            {Platform.OS !== "web" ? (
              <Button label="📷 Fotoğraf Çek" kind="secondary" onPress={() => pick("camera")} style={styles.button} />
            ) : null}
            <Button label="🖼️ Galeriden Seç" kind="secondary" onPress={() => pick("library")} style={styles.button} />
          </>
        )}
      </Row>
      <Message text={error} kind="error" />
    </View>
  );
}

const useStyles = createStyles((colors) => ({
  preview: { width: "100%", height: 200, borderRadius: 13, backgroundColor: colors.raised },
  button: { flex: 1 },
}));
