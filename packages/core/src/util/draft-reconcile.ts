import { type SnapshotDraftDetail } from "@m-visioning/core/schema/SnapshotDraft";
import { sumBy } from "@m-visioning/core/util/array-util";

type DetailBase = Pick<SnapshotDraftDetail, "date" | "price">;

const detailKey = ({ date, price }: DetailBase) =>
  [new Date(date).toDateString(), price].join("_");

/** timestampを含む締め期間の開始日時 */
export const calcCardTermStart = (timestamp: number, startDay: number) => {
  const d = new Date(timestamp);
  const start = new Date(d.getFullYear(), d.getMonth(), startDay);
  if (start.getTime() > timestamp) {
    return new Date(d.getFullYear(), d.getMonth() - 1, startDay).getTime();
  }
  return start.getTime();
};

/**
 * 同じ日・同じ金額の明細が登録済みなら、重複の候補として分ける。
 * 同額の買い物が複数ある日のため、登録済みの件数分だけを候補にする。
 */
export const splitDuplicatedDetail = <T extends DetailBase>(
  detail: T[],
  savedDetail: DetailBase[]
) => {
  const rest = new Map<string, number>();
  savedDetail.forEach(d => {
    const k = detailKey(d);
    rest.set(k, (rest.get(k) ?? 0) + 1);
  });
  const fresh: T[] = [];
  const duplicated: T[] = [];
  detail.forEach(d => {
    const k = detailKey(d);
    const count = rest.get(k) ?? 0;
    if (count > 0) {
      rest.set(k, count - 1);
      duplicated.push(d);
    } else {
      fresh.push(d);
    }
  });
  return { fresh, duplicated };
};

/** 前回の金額 + 内訳 では説明できない差額。0なら一致 */
export const calcUnknownAmount = ({
  previousAmount,
  amount,
  detail
}: {
  previousAmount: number;
  amount: number;
  detail: { price: number }[];
}) => amount - previousAmount - sumBy(detail, d => d.price);
