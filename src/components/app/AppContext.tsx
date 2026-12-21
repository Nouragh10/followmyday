"use client";

import { createContext, useCallback, useContext, useState } from "react";
import { useRouter } from "next/navigation";
import type { Goal, MiniProfile, Profile, Space, Task } from "@/lib/types";

export type CreateKind = "task" | "event" | "habit" | "goal" | "note" | "routine";
export type CreateRequest = { kind: CreateKind; defaults?: Record<string, unknown>; editId?: string; editTask?: Task };

interface Ctx {
  profile: Profile;
  spaces: Space[];
  goals: Pick<Goal, "id" | "title">[];
  friends: MiniProfile[];
  create: CreateRequest | null;
  openCreate: (r: CreateRequest) => void;
  closeCreate: () => void;
  refresh: () => void;
  /** bumps whenever data changes; client data hooks re-fetch on change */
  version: number;
}

const AppCtx = createContext<Ctx | null>(null);
export const useApp = () => {
  const c = useContext(AppCtx);
  if (!c) throw new Error("useApp outside AppProvider");
  return c;
};

export function AppProvider({ children, profile, spaces, goals, friends }: {
  children: React.ReactNode; profile: Profile; spaces: Space[]; goals: Pick<Goal, "id" | "title">[]; friends: MiniProfile[];
}) {
  const router = useRouter();
  const [create, setCreate] = useState<CreateRequest | null>(null);
  const [version, setVersion] = useState(0);
  const refresh = useCallback(() => { setVersion((v) => v + 1); router.refresh(); }, [router]);
  return (
    <AppCtx.Provider value={{ profile, spaces, goals, friends, create, openCreate: setCreate, closeCreate: () => setCreate(null), refresh, version }}>
      {children}
    </AppCtx.Provider>
  );
}
