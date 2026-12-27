import {
  buildExportTabs,
  type ExportSource
} from "@m-visioning/core/util/export-sheet";

const at = (y: number, m: number, d: number, h = 0) =>
  new Date(y, m - 1, d, h).getTime();

const bank = { type: "bank", bankId: "b1" } as const;

const source: ExportSource = {
  bankList: [
    { id: "b2", data: { label: "未使用", order: 2 } },
    { id: "b1", data: { label: "メイン", order: 1 } }
  ],
  cardList: [
    {
      id: "c1",
      data: {
        label: "カードA",
        // 12/5〜1/4の利用分が2/4に落ちる
        startDay: 5,
        paymentDay: 4,
        paymentMonthOffset: 2,
        bankId: "b1",
        order: 1,
        minAmount: 0
      }
    }
  ],
  planList: [
    {
      id: "p1",
      data: {
        label: "家賃",
        price: 80000,
        from: bank,
        to: { type: "output" },
        year: 2026,
        month: 1,
        day: 28,
        repeat: "month",
        category: ""
      }
    },
    {
      id: "p2",
      data: {
        label: "サブスク",
        price: 1000,
        from: { type: "card", cardId: "c1" },
        to: { type: "output" },
        year: 2026,
        month: 1,
        day: 30,
        repeat: "month",
        category: "subscription"
      }
    }
  ],
  bankSnapshotList: [
    {
      id: "s0",
      data: { bankId: "b1", timestamp: at(2026, 11, 1), amount: 1, detail: [] }
    },
    {
      id: "s1",
      data: {
        bankId: "b1",
        timestamp: at(2026, 12, 26, 22),
        amount: 500000,
        detail: [{ label: "=給与", price: 300000, date: at(2026, 12, 25) }]
      }
    }
  ],
  // Firestoreからはドキュメントの順で届くので、時系列とは限らない
  cardSnapshotList: [
    { id: "k0", timestamp: at(2026, 12, 20), amount: -15000 },
    { id: "k1", timestamp: at(2026, 12, 27, 2), amount: -20000 },
    { id: "k2", timestamp: at(2026, 12, 10), amount: -5000 }
  ].map(({ id, timestamp, amount }) => ({
    id,
    data: { cardId: "c1", timestamp, amount, detail: [] }
  }))
};

const tabs = buildExportTabs(source, at(2026, 12, 27, 10));
const rowsOf = (title: string) =>
  (tabs.find(t => t.title === title)?.rows ?? []).slice(1);

describe("export sheet", () => {
  it("has rows matching the header width in every tab", () => {
    tabs.forEach(({ rows }) =>
      rows.forEach(r => expect(r).toHaveLength(rows[0].length))
    );
  });
  it("maps a payment date to its card term", () => {
    // 12/30のサブスクはログより後なので、予測額に足される
    expect(rowsOf("カード引き落とし")).toContainEqual([
      "カードA",
      "2027-02-04",
      "メイン",
      "2026-12-05",
      "2027-01-04",
      "2026-12-27 02:00",
      -20000,
      21000
    ]);
  });
  it("forecasts from the last log, including card payments", () => {
    expect(rowsOf("残高予測").slice(0, 4)).toEqual([
      ["メイン", "2026-12-28", "家賃", -80000, 420000, ""],
      ["メイン", "2027-01-04", "カードA", -1000, 419000, ""],
      ["メイン", "2027-01-28", "家賃", -80000, 339000, ""],
      ["メイン", "2027-02-04", "カードA", -21000, 318000, ""]
    ]);
  });
  it("lists accounts in order and leaves accounts without logs blank", () => {
    const rows = rowsOf("口座一覧");
    expect(rows[0].slice(0, 3)).toEqual(["メイン", "2026-12-26 22:00", 500000]);
    expect(rows[1]).toEqual(["未使用", "", "", "", ""]);
  });
});
