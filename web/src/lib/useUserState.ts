import { useCallback, useEffect, useState } from "react";
import type { ResearchItem, UserItemMeta, UserState } from "./types";

const STORAGE_KEY = "rr-user-state-v1";

const EMPTY_META: UserItemMeta = {
  status: "",
  starred: false,
  notes: "",
  collections: [],
};

function loadInitial(defaultCollections: string[]): UserState {
  const fallback: UserState = {
    itemsMeta: {},
    collections: defaultCollections.length
      ? defaultCollections
      : ["Core Reading", "Policy Architectures", "Sim-to-Real & Lab", "Implement Next"],
    customItems: [],
  };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return {
      itemsMeta: parsed.itemsMeta && typeof parsed.itemsMeta === "object" ? parsed.itemsMeta : {},
      collections: Array.isArray(parsed.collections) && parsed.collections.length ? parsed.collections : fallback.collections,
      customItems: Array.isArray(parsed.customItems) ? parsed.customItems : [],
    };
  } catch {
    return fallback;
  }
}

export function useUserState(defaultCollections: string[]) {
  const [userState, setUserState] = useState<UserState>(() => loadInitial(defaultCollections));

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(userState));
    } catch {
      // ignore storage quota
    }
  }, [userState]);

  const getItemMeta = useCallback(
    (id: string): UserItemMeta => userState.itemsMeta[id] || EMPTY_META,
    [userState.itemsMeta]
  );

  const updateItemMeta = useCallback((id: string, patch: Partial<UserItemMeta>) => {
    setUserState((prev) => {
      const cur = prev.itemsMeta[id] || EMPTY_META;
      return {
        ...prev,
        itemsMeta: {
          ...prev.itemsMeta,
          [id]: {
            status: patch.status !== undefined ? patch.status : cur.status,
            starred: patch.starred !== undefined ? patch.starred : cur.starred,
            notes: patch.notes !== undefined ? patch.notes : cur.notes,
            collections: patch.collections !== undefined ? patch.collections : [...cur.collections],
          },
        },
      };
    });
  }, []);

  const toggleCollectionOnItem = useCallback((id: string, collectionName: string) => {
    setUserState((prev) => {
      const cur = prev.itemsMeta[id] || EMPTY_META;
      const set = new Set(cur.collections);
      if (set.has(collectionName)) set.delete(collectionName);
      else set.add(collectionName);
      return {
        ...prev,
        itemsMeta: {
          ...prev.itemsMeta,
          [id]: { ...cur, collections: [...set] },
        },
      };
    });
  }, []);

  const createCollection = useCallback((name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    setUserState((prev) =>
      prev.collections.includes(trimmed)
        ? prev
        : { ...prev, collections: [...prev.collections, trimmed] }
    );
  }, []);

  const addCustomItem = useCallback((item: ResearchItem) => {
    setUserState((prev) => ({
      ...prev,
      customItems: [item, ...prev.customItems],
    }));
  }, []);

  const deleteCustomItem = useCallback((id: string) => {
    setUserState((prev) => ({
      ...prev,
      customItems: prev.customItems.filter((x) => x.id !== id),
    }));
  }, []);

  const importBackup = useCallback((parsed: Partial<UserState>) => {
    setUserState((prev) => {
      const existingIds = new Set(prev.customItems.map((x) => x.id));
      const addedCustom = Array.isArray(parsed.customItems)
        ? parsed.customItems.filter((x) => x && x.id && !existingIds.has(x.id))
        : [];
      return {
        itemsMeta: { ...prev.itemsMeta, ...(parsed.itemsMeta || {}) },
        collections: [...new Set([...prev.collections, ...(parsed.collections || [])])],
        customItems: [...addedCustom, ...prev.customItems],
      };
    });
  }, []);

  const resetUserState = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY);
    setUserState(loadInitial(defaultCollections));
  }, [defaultCollections]);

  return {
    userState,
    getItemMeta,
    updateItemMeta,
    toggleCollectionOnItem,
    createCollection,
    addCustomItem,
    deleteCustomItem,
    importBackup,
    resetUserState,
  };
}
