import {
  type CallableRequest,
  HttpsError,
  onCall
} from "firebase-functions/v2/https";
import { onDocumentWritten } from "firebase-functions/v2/firestore";
import { onSchedule } from "firebase-functions/v2/scheduler";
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
import { buildExportTabs } from "@m-visioning/core/util/export-sheet";
import coalesce from "./coalesce";
import fetchExportSource from "./export-source";
import {
  fetchSheetValues,
  replaceSheetTabs,
  updateSheetCells
} from "./sheets-client";

// 締め日や予定の日付をWebと同じ日本時間で計算する
process.env.TZ = "Asia/Tokyo";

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

const exportToSheet = coalesce(async () => {
  const source = await fetchExportSource(ownerUid.value());
  await replaceSheetTabs(
    spreadsheetId.value(),
    buildExportTabs(source, Date.now())
  );
});

export const exportOnWrite = onDocumentWritten(
  "users/{userId}/{collectionId}/{docId}",
  async event => {
    if (event.params.userId === ownerUid.value()) {
      await exportToSheet();
    }
  }
);

// 予測は日付が変わると動く。更新時の書き出しに失敗したときの取り直しも兼ねる
export const exportDaily = onSchedule(
  { schedule: "7 0 * * *", timeZone: "Asia/Tokyo", retryCount: 3 },
  () => exportToSheet()
);
