import type SnapshotDraft from "@m-visioning/core/schema/SnapshotDraft";
import {
  type InvalidSnapshotDraft,
  type SnapshotDraftDetail,
  type SnapshotDraftList,
  type SnapshotDraftResolution
} from "@m-visioning/core/schema/SnapshotDraft";
import { SPENDING_CATEGORIES } from "@m-visioning/core/schema/SpendingCategory";
import { uniq } from "@m-visioning/core/util/array-util";

export const DRAFT_SHEET_NAME = "下書き";

/** 1行 = 内訳1件。同じ下書きIDの連続した行が1つの下書きになる */
export const DRAFT_SHEET_HEADER = [
  "下書きID",
  "状態",
  "種別",
  "口座・カード名",
  "日時",
  "金額",
  "明細日付",
  "明細内容",
  "明細金額",
  "カテゴリ",
  "メモ"
] as const;

export const DRAFT_STATUS_COLUMN = "B";

export const DRAFT_STATUS_LABEL: Record<
  "open" | SnapshotDraftResolution,
  string
> = {
  open: "未確定",
  confirmed: "確定",
  discarded: "破棄"
};

type SheetRow = {
  rowNumber: number;
  id: string;
  status: string;
  target: string;
  accountLabel: string;
  timestamp: string;
  amount: string;
  detailDate: string;
  detailLabel: string;
  detailPrice: string;
  category: string;
  note: string;
};

const JST_OFFSET = 9 * 60 * 60 * 1000;

/** 実行環境のタイムゾーンによらず、日本時間として読む */
export const parseJstDate = (src: string): number | null => {
  const m = src.match(
    /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/
  );
  if (!m) {
    return null;
  }
  const [year, month, day, hour, minute, second] = m
    .slice(1)
    .map(s => Number(s || 0));
  const utc = Date.UTC(year, month - 1, day);
  const d = new Date(utc);
  const isValid =
    d.getUTCFullYear() === year &&
    d.getUTCMonth() === month - 1 &&
    d.getUTCDate() === day &&
    hour < 24 &&
    minute < 60 &&
    second < 60;
  return isValid
    ? utc + ((hour * 60 + minute) * 60 + second) * 1000 - JST_OFFSET
    : null;
};

export const parseSheetPrice = (src: string): number | null => {
  const s = src.replace(/[,¥￥円\s]/g, "");
  return /^-?\d+$/.test(s) ? Number(s) : null;
};

const toRows = (values: unknown[][]): SheetRow[] =>
  values
    .slice(1)
    .map((cells, i) => {
      const [
        id,
        status,
        target,
        accountLabel,
        timestamp,
        amount,
        detailDate,
        detailLabel,
        detailPrice,
        category,
        note
      ] = DRAFT_SHEET_HEADER.map((h, c) => String(cells[c] ?? "").trim());
      return {
        rowNumber: i + 2,
        id,
        status,
        target,
        accountLabel,
        timestamp,
        amount,
        detailDate,
        detailLabel,
        detailPrice,
        category,
        note
      };
    })
    .filter(r => Object.entries(r).some(([k, v]) => k !== "rowNumber" && v));

const toBlocks = (rows: SheetRow[]) =>
  rows.reduce<SheetRow[][]>((blocks, row) => {
    const last = blocks[blocks.length - 1];
    if (last && last[0].id === row.id) {
      last.push(row);
    } else {
      blocks.push([row]);
    }
    return blocks;
  }, []);

const isResolved = (rows: SheetRow[]) =>
  rows.some(
    r =>
      r.status === DRAFT_STATUS_LABEL.confirmed ||
      r.status === DRAFT_STATUS_LABEL.discarded
  );

const parseTarget = (src: string): SnapshotDraft["target"] | null => {
  if (src === "カード") {
    return "card";
  }
  return src === "口座" ? "bank" : null;
};

const parseCategory = (src: string) =>
  SPENDING_CATEGORIES.find(c => c.label === src || c.value === src)?.value ??
  null;

const parseBlock = (rows: SheetRow[]) => {
  const [head] = rows;
  const messages: string[] = [];

  if (!/^[\w-]{1,64}$/.test(head.id)) {
    messages.push("下書きIDは半角英数字とハイフンで入れてください");
  }
  (["target", "accountLabel", "timestamp", "amount"] as const).forEach(k => {
    if (uniq(rows.map(r => r[k])).length > 1) {
      messages.push("種別・名前・日時・金額が行によって違います");
    }
  });

  const target = parseTarget(head.target);
  if (!target) {
    messages.push("種別は「カード」か「口座」にしてください");
  }
  const timestamp = parseJstDate(head.timestamp);
  if (timestamp === null) {
    messages.push(`日時を読めません: ${head.timestamp || "空"}`);
  }
  const amount = parseSheetPrice(head.amount);
  if (amount === null) {
    messages.push(`金額を読めません: ${head.amount || "空"}`);
  } else if (target === "card" && amount > 0) {
    messages.push("カードの金額はマイナスで入れてください");
  }

  const detail: SnapshotDraftDetail[] = [];
  rows.forEach(r => {
    if (!r.detailDate && !r.detailLabel && !r.detailPrice) {
      return;
    }
    const date = parseJstDate(r.detailDate);
    const price = parseSheetPrice(r.detailPrice);
    const category = r.category ? parseCategory(r.category) : "";
    if (date === null || price === null || !r.detailLabel) {
      messages.push(`${r.rowNumber}行目の明細を読めません`);
      return;
    }
    if (category === null) {
      messages.push(`${r.rowNumber}行目のカテゴリがありません: ${r.category}`);
      return;
    }
    detail.push({ label: r.detailLabel, price, date, category });
  });

  return {
    messages: uniq(messages),
    draft:
      target && timestamp !== null && amount !== null
        ? {
            id: head.id,
            target,
            accountLabel: head.accountLabel,
            timestamp,
            amount,
            detail,
            note: uniq(rows.map(r => r.note).filter(n => n)).join("\n")
          }
        : null
  };
};

export const isDraftSheetHeader = (row: unknown[] | undefined) =>
  !!row && DRAFT_SHEET_HEADER.every((h, i) => String(row[i] ?? "") === h);

export const parseDraftSheet = (values: unknown[][]): SnapshotDraftList => {
  const blocks = toBlocks(toRows(values));
  const drafts: SnapshotDraft[] = [];
  const invalidDrafts: InvalidSnapshotDraft[] = [];
  blocks
    .filter(b => !isResolved(b))
    .forEach(b => {
      const [{ id, rowNumber }] = b;
      const { draft, messages } = parseBlock(b);
      // IDは保存先のドキュメントIDになるので、使い回すと既存ログを上書きしてしまう
      if (blocks.filter(bb => bb[0].id === id).length > 1) {
        messages.push("同じ下書きIDが別の場所でも使われています");
      }
      if (draft && !messages.length) {
        drafts.push(draft);
      } else {
        invalidDrafts.push({ id, rowNumber, messages });
      }
    });
  return { drafts, invalidDrafts };
};

/** 状態を書き換える対象の行番号（1始まり）。処理済みの行は含めない */
export const findOpenDraftRowNumbers = (values: unknown[][], id: string) =>
  toBlocks(toRows(values))
    .filter(b => b[0].id === id && !isResolved(b))
    .flat()
    .map(r => r.rowNumber);
