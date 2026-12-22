import { useCallback, useEffect, useRef, useState } from "react";

/** Veriyi yükler; yükleniyor ve hata durumlarını tutar. Eski bir istek yeni sonucu ezmez. */
export function useLoad<T>(load: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const latest = useRef(0);

  const reload = useCallback(async () => {
    const id = ++latest.current;
    setLoading(true);
    setError("");
    try {
      const result = await load();
      if (id === latest.current) setData(result);
    } catch (e: any) {
      if (id === latest.current) setError(e?.message || "Bilgiler yüklenemedi.");
    } finally {
      if (id === latest.current) setLoading(false);
    }
  }, deps);

  useEffect(() => {
    reload();
    return () => {
      latest.current++;
    };
  }, [reload]);

  return { data, loading, error, reload };
}
