import { create } from "zustand";
import {
  type SnapshotDraftList,
  type SnapshotDraftResolution
} from "@m-visioning/core/schema/SnapshotDraft";
import { extractClientError } from "~/feature/client-error-utils";
import { type AppErrorParameter } from "~/feature/AppErrorParameter";
import {
  fetchSnapshotDraftList,
  resolveSnapshotDraft
} from "~/feature/snapshot-draft-functions";

type SnapshotDraftStore = {
  loadedUserId: string | null;
  isLoading: boolean;
  draftList: SnapshotDraftList | null;
  // 下書きが読めなくても他の画面は使えるので、下書き画面の中だけで表示する
  loadError: AppErrorParameter | null;
  /** ユーザーごとに1回だけ読む。読み直すときは reloadDraftList */
  loadDraftList: (userId: string) => Promise<void>;
  reloadDraftList: () => Promise<void>;
  resolveDraft: (
    id: string,
    resolution: SnapshotDraftResolution
  ) => Promise<void>;
};

const useSnapshotDraftStore = create<SnapshotDraftStore>((set, get) => ({
  loadedUserId: null,
  isLoading: false,
  draftList: null,
  loadError: null,
  loadDraftList: async userId => {
    if (get().loadedUserId === userId) {
      return;
    }
    set({ loadedUserId: userId, draftList: null });
    await get().reloadDraftList();
  },
  reloadDraftList: async () => {
    const userId = get().loadedUserId;
    set({ isLoading: true, loadError: null });
    try {
      const draftList = await fetchSnapshotDraftList();
      if (get().loadedUserId === userId) {
        set({ draftList, isLoading: false });
      }
    } catch (e) {
      if (get().loadedUserId === userId) {
        set({ loadError: extractClientError(e), isLoading: false });
      }
    }
  },
  resolveDraft: async (id, resolution) => {
    await resolveSnapshotDraft(id, resolution);
    const { draftList } = get();
    if (draftList) {
      set({
        draftList: {
          drafts: draftList.drafts.filter(d => d.id !== id),
          invalidDrafts: draftList.invalidDrafts.filter(d => d.id !== id)
        }
      });
    }
  }
}));

export default useSnapshotDraftStore;
