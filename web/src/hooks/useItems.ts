import { useCallback, useEffect, useState } from "react";
import { api, errorMessage, type IngestRequest, type Item } from "../api/client.ts";

export function useItems() {
  const [items, setItems] = useState<Item[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      setItems((await api.listItems()).items);
    } catch (error) {
      setLoadError(errorMessage(error));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  /** Rejects on failure so the form can show the error next to the input. */
  const addItem = useCallback(async (request: IngestRequest) => {
    const { item } = await api.ingest(request);
    setItems((current) => [item, ...current]);
  }, []);

  return { items, isLoading, loadError, reload, addItem };
}
