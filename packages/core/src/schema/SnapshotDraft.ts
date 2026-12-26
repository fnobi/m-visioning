import {
  parseArray,
  parseNumber,
  parseObject,
  parseString
} from "@m-visioning/core/util/parser-helper";

export type SnapshotDraftDetail = {
  label: string;
  price: number;
  date: number;
  category: string;
};

/** シートに積まれた、確定前の口座ログ・カードログ */
type SnapshotDraft = {
  id: string;
  target: "bank" | "card";
  accountLabel: string;
  timestamp: number;
  amount: number;
  detail: SnapshotDraftDetail[];
  note: string;
};

/** 読み取れなかった下書き。黙って捨てず、画面に理由を出すためのもの */
export type InvalidSnapshotDraft = {
  id: string;
  rowNumber: number;
  messages: string[];
};

export type SnapshotDraftList = {
  drafts: SnapshotDraft[];
  invalidDrafts: InvalidSnapshotDraft[];
};

export type SnapshotDraftResolution = "confirmed" | "discarded";

const parseSnapshotDraft = (src: unknown) =>
  parseObject<SnapshotDraft>(
    src,
    ({ id, target, accountLabel, timestamp, amount, detail, note }) => ({
      id: parseString(id),
      target: target === "card" ? "card" : "bank",
      accountLabel: parseString(accountLabel),
      timestamp: parseNumber(timestamp),
      amount: parseNumber(amount),
      detail: parseArray(detail, d =>
        parseObject<SnapshotDraftDetail>(
          d,
          ({ label, price, date, category }) => ({
            label: parseString(label),
            price: parseNumber(price),
            date: parseNumber(date),
            category: parseString(category)
          })
        )
      ),
      note: parseString(note)
    })
  );

export const parseSnapshotDraftList = (src: unknown) =>
  parseObject<SnapshotDraftList>(src, ({ drafts, invalidDrafts }) => ({
    drafts: parseArray(drafts, parseSnapshotDraft),
    invalidDrafts: parseArray(invalidDrafts, i =>
      parseObject<InvalidSnapshotDraft>(i, ({ id, rowNumber, messages }) => ({
        id: parseString(id),
        rowNumber: parseNumber(rowNumber),
        messages: parseArray(messages, m => parseString(m))
      }))
    )
  }));

export default SnapshotDraft;
