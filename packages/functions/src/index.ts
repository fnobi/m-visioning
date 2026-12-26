import {
  type CallableRequest,
  HttpsError,
  onCall
} from "firebase-functions/v2/https";
import { setGlobalOptions } from "firebase-functions/v2";
import { defineString } from "firebase-functions/params";
import {
  DRAFT_SHEET_NAME,
  DRAFT_STATUS_COLUMN,
  DRAFT_STATUS_LABEL,
  findOpenDraftRowNumbers,
  isDraftSheetHeader,
  parseDraftSheet
} from "@m-visioning/core/util/draft-sheet";
import { type SnapshotDraftResolution } from "@m-visioning/core/schema/SnapshotDraft";
import { FUNCTIONS_REGION } from "@m-visioning/core/util/functions-config";
import {
  parseString,
  parseStringUnion
} from "@m-visioning/core/util/parser-helper";
import { fetchSheetValues, updateSheetCells } from "./sheets-client";

const ownerUid = defineString("OWNER_UID");
const spreadsheetId = defineString("DRAFT_SPREADSHEET_ID");

setGlobalOptions({ region: FUNCTIONS_REGION, maxInstances: 1 });

// シートは1人分しかないので、ログイン済みでも持ち主以外には見せない
const assertOwner = (req: CallableRequest) => {
  if (!req.auth) {
    throw new HttpsError("unauthenticated", "login required");
  }
  if (!ownerUid.value() || req.auth.uid !== ownerUid.value()) {
    throw new HttpsError("permission-denied", "owner only");
  }
};

const fetchDraftValues = async () => {
  const values = await fetchSheetValues(
    spreadsheetId.value(),
    `${DRAFT_SHEET_NAME}!A:K`
  );
  if (!isDraftSheetHeader(values[0])) {
    throw new HttpsError("failed-precondition", "unexpected sheet header");
  }
  return values;
};

export const listSnapshotDrafts = onCall(async req => {
  assertOwner(req);
  return parseDraftSheet(await fetchDraftValues());
});

export const resolveSnapshotDraft = onCall(async req => {
  assertOwner(req);
  const id = parseString(req.data?.id);
  const resolution = parseStringUnion<SnapshotDraftResolution>(
    req.data?.resolution,
    ["confirmed", "discarded"]
  );
  if (!id || !resolution) {
    throw new HttpsError("invalid-argument", "invalid id or resolution");
  }
  const rowNumbers = findOpenDraftRowNumbers(await fetchDraftValues(), id);
  if (rowNumbers.length) {
    await updateSheetCells(
      spreadsheetId.value(),
      rowNumbers.map(n => ({
        range: `${DRAFT_SHEET_NAME}!${DRAFT_STATUS_COLUMN}${n}`,
        value: DRAFT_STATUS_LABEL[resolution]
      }))
    );
  }
  return { updated: rowNumbers.length };
});
