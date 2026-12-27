import { type TypedCollectionList } from "@m-visioning/core/util/DataStoreAgent";
import { sortBy } from "@m-visioning/core/util/array-util";
import {
  calcCardPaymentPlanList,
  calcCardPaymentPrice,
  calcCardTerms,
  calcRows
} from "@m-visioning/core/util/simulator";
import {
  formatDatetimeValue,
  formatDateValue
} from "@m-visioning/core/util/string-util";
import type BankSnapshot from "@m-visioning/core/schema/BankSnapshot";
import type CardSnapshot from "@m-visioning/core/schema/CardSnapshot";
import type MoneyBankAccount from "@m-visioning/core/schema/MoneyBankAccount";
import type MoneyCardAccount from "@m-visioning/core/schema/MoneyCardAccount";
import type MoneyPlan from "@m-visioning/core/schema/MoneyPlan";
import { getCategoryLabel } from "@m-visioning/core/schema/SpendingCategory";

export type ExportSource = {
  bankList: TypedCollectionList<MoneyBankAccount>;
  cardList: TypedCollectionList<MoneyCardAccount>;
  planList: TypedCollectionList<MoneyPlan>;
  bankSnapshotList: TypedCollectionList<BankSnapshot>;
  cardSnapshotList: TypedCollectionList<CardSnapshot>;
};

type ExportCell = string | number;

export type ExportTab = { title: string; rows: ExportCell[][] };

const FORECAST_MONTHS = 3;
const LOG_MONTHS = 13;

const REPEAT_LABEL = { year: "毎年", month: "毎月", week: "毎週" } as const;

const addMonths = (timestamp: number, months: number) => {
  const d = new Date(timestamp);
  return new Date(
    d.getFullYear(),
    d.getMonth() + months,
    d.getDate()
  ).getTime();
};

const formatDateTime = (t: number) => formatDatetimeValue(t).replace("T", " ");

const categoryLabel = (c: string) => (c ? getCategoryLabel(c) : "");

const latest = <T extends { timestamp: number }>(list: { data: T }[]) =>
  list.reduce<T | null>(
    (prev, { data }) =>
      !prev || prev.timestamp < data.timestamp ? data : prev,
    null
  );

/** 最後のログの翌日から先を予測する。ログがない口座は起点がないので予測しない */
const calcForecast = (src: ExportSource, bankId: string, endDate: number) => {
  const last = latest(
    src.bankSnapshotList.filter(s => s.data.bankId === bankId)
  );
  if (!last) {
    return null;
  }
  const cardTerms = calcCardTerms({
    bankId,
    startDate: last.timestamp,
    endDate,
    cardList: src.cardList,
    cardSnapshotList: src.cardSnapshotList
  });
  const { rows } = calcRows({
    termStart: last.timestamp,
    termEnd: endDate,
    snapshotList: [{ id: "last", data: { ...last, detail: [] } }],
    baseSnapshot: { amount: last.amount },
    nodeFilter: { type: "bank", bankId },
    sourcePlanList: [
      ...src.planList,
      ...calcCardPaymentPlanList({ bankId, cardTerms, planList: src.planList })
    ]
  });
  return { last, rows };
};

/** 日付は実行環境のタイムゾーンで計算する。Functionsでは日本時間にしておくこと */
export const buildExportTabs = (
  source: ExportSource,
  now: number
): ExportTab[] => {
  const src: ExportSource = {
    ...source,
    bankList: sortBy(source.bankList, b => b.data.order),
    cardList: sortBy(source.cardList, c => c.data.order),
    // calcRowsは新しい順に並んでいる前提で、最後のログの金額を起点にする
    bankSnapshotList: sortBy(source.bankSnapshotList, s => -s.data.timestamp),
    cardSnapshotList: sortBy(source.cardSnapshotList, s => -s.data.timestamp)
  };
  const endDate = addMonths(now, FORECAST_MONTHS);
  const logStart = addMonths(now, -LOG_MONTHS);

  const bankLabel = (id: string) =>
    src.bankList.find(b => b.id === id)?.data.label ?? "";
  const cardLabel = (id: string) =>
    src.cardList.find(c => c.id === id)?.data.label ?? "";

  const nodeLabel = (n: MoneyPlan["from"] | MoneyPlan["to"]) => {
    if (n.type === "bank") {
      return bankLabel(n.bankId);
    }
    return n.type === "card" ? cardLabel(n.cardId) : "";
  };

  const forecasts = src.bankList.map(bank => ({
    bank,
    forecast: calcForecast(src, bank.id, endDate)
  }));

  const cardTerms = src.cardList
    .map(card =>
      calcCardTerms({
        bankId: card.data.bankId,
        startDate: now,
        endDate,
        cardList: [card],
        cardSnapshotList: src.cardSnapshotList
      }).map(term => ({ card, term }))
    )
    .flat();

  const logs = sortBy(
    [
      ...src.bankSnapshotList.map(({ data }) => ({
        type: "口座",
        name: bankLabel(data.bankId),
        timestamp: data.timestamp,
        amount: data.amount,
        detail: data.detail.map(d => ({ ...d, category: "" }))
      })),
      ...src.cardSnapshotList.map(({ data }) => ({
        type: "カード",
        name: cardLabel(data.cardId),
        timestamp: data.timestamp,
        amount: data.amount,
        detail: data.detail
      }))
    ].filter(l => l.timestamp >= logStart),
    l => -l.timestamp
  );

  return [
    {
      title: "更新情報",
      rows: [
        ["項目", "値"],
        ["最終更新", formatDateTime(now)],
        ["予測の終わり", formatDateValue(endDate)],
        ["ログの始まり", formatDateValue(logStart)]
      ]
    },
    {
      title: "口座一覧",
      rows: [
        [
          "口座名",
          "最終ログ日時",
          "最終ログ残高",
          "予測の最低残高",
          "最低になる日"
        ],
        ...forecasts.map(({ bank, forecast }) => {
          if (!forecast) {
            return [bank.data.label, "", "", "", ""];
          }
          const { last, rows } = forecast;
          const lowest = rows.reduce(
            (prev, r) =>
              r.amount < prev.amount
                ? { amount: r.amount, date: r.date }
                : prev,
            { amount: last.amount, date: last.timestamp }
          );
          return [
            bank.data.label,
            formatDateTime(last.timestamp),
            last.amount,
            lowest.amount,
            formatDateValue(lowest.date)
          ];
        })
      ]
    },
    {
      title: "カード一覧",
      rows: [
        [
          "カード名",
          "引き落とし口座",
          "締め期間の開始日",
          "引き落とし日",
          "最終ログ日時",
          "最終ログ金額"
        ],
        ...src.cardList.map(({ id, data }) => {
          const last = latest(
            src.cardSnapshotList.filter(s => s.data.cardId === id)
          );
          return [
            data.label,
            bankLabel(data.bankId),
            data.startDay,
            data.paymentDay,
            last ? formatDateTime(last.timestamp) : "",
            last ? last.amount : ""
          ];
        })
      ]
    },
    {
      title: "カード引き落とし",
      rows: [
        [
          "カード名",
          "引き落とし日",
          "引き落とし口座",
          "締め期間の開始",
          "締め期間の終わり",
          "期間内の最終ログ日時",
          "期間内の最終ログ金額",
          "引き落とし予測額"
        ],
        ...cardTerms.map(({ card, term }) => {
          const last = latest(term.snapshotList);
          const { year, month, day } = term.paymentDate;
          return [
            card.data.label,
            formatDateValue(new Date(year, month - 1, day)),
            bankLabel(card.data.bankId),
            formatDateValue(term.termStart),
            formatDateValue(term.termEnd - 1),
            last ? formatDateTime(last.timestamp) : "",
            last ? last.amount : "",
            calcCardPaymentPrice(term, src.planList)
          ];
        })
      ]
    },
    {
      title: "残高予測",
      rows: [
        ["口座名", "日付", "内容", "金額", "予測残高", "カテゴリ"],
        ...forecasts
          .map(({ bank, forecast }) =>
            (forecast?.rows ?? []).map(r => [
              bank.data.label,
              formatDateValue(r.date),
              r.label,
              r.price,
              r.amount,
              r.source?.type === "plan" ? categoryLabel(r.source.category) : ""
            ])
          )
          .flat()
      ]
    },
    {
      title: "予定",
      rows: [
        [
          "内容",
          "金額",
          "出どころ",
          "行き先",
          "基準日",
          "繰り返し",
          "カテゴリ"
        ],
        ...src.planList.map(({ data }) => [
          data.label,
          data.price,
          nodeLabel(data.from),
          nodeLabel(data.to),
          formatDateValue(new Date(data.year, data.month - 1, data.day)),
          data.repeat ? REPEAT_LABEL[data.repeat] : "単発",
          categoryLabel(data.category)
        ])
      ]
    },
    {
      title: "ログ",
      rows: [
        ["種別", "名前", "日時", "金額"],
        ...logs.map(l => [
          l.type,
          l.name,
          formatDateTime(l.timestamp),
          l.amount
        ])
      ]
    },
    {
      title: "明細",
      rows: [
        ["種別", "名前", "ログ日時", "明細日付", "内容", "金額", "カテゴリ"],
        ...logs
          .map(l =>
            l.detail.map(d => [
              l.type,
              l.name,
              formatDateTime(l.timestamp),
              formatDateValue(d.date),
              d.label,
              d.price,
              categoryLabel(d.category)
            ])
          )
          .flat()
      ]
    }
  ];
};
