import { httpsCallable } from "firebase/functions";
import { firebaseFunctions } from "~/common/firebase-app";
import { FUNCTION_NAME } from "@m-visioning/core/util/functions-config";
import {
  parseSnapshotDraftList,
  type SnapshotDraftResolution
} from "@m-visioning/core/schema/SnapshotDraft";

export const fetchSnapshotDraftList = async () => {
  const { data } = await httpsCallable(
    firebaseFunctions(),
    FUNCTION_NAME.LIST_SNAPSHOT_DRAFTS
  )();
  return parseSnapshotDraftList(data);
};

export const resolveSnapshotDraft = (
  id: string,
  resolution: SnapshotDraftResolution
) =>
  httpsCallable(
    firebaseFunctions(),
    FUNCTION_NAME.RESOLVE_SNAPSHOT_DRAFT
  )({ id, resolution });
