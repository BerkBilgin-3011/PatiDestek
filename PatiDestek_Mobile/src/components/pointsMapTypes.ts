import type { Coordinates } from "../utils/device";

export type MapMarker = Coordinates & { id: string; color: string; icon?: string; title: string };

export type PointsMapProps = {
  markers: MapMarker[];
  selectedId?: string | null;
  userLocation?: Coordinates | null;
  /** Haritaya dokunularak seçilen konum. */
  picked?: Coordinates | null;
  onSelect?: (id: string) => void;
  onPick?: (location: Coordinates) => void;
};

export const DEFAULT_CENTER: Coordinates = { latitude: 39, longitude: 35 };
