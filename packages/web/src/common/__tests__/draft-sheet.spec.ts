import {
  DRAFT_SHEET_HEADER,
  findOpenDraftRowNumbers,
  parseDraftSheet,
  parseJstDate,
  parseSheetPrice
} from "@m-visioning/core/util/draft-sheet";
import {
  calcCardTermStart,
  calcUnknownAmount,
  splitDuplicatedDetail
} from "@m-visioning/core/util/draft-reconcile";

const header = [...DRAFT_SHEET_HEADER];
const cardRow = (
  id: string,
  status: string,
  detail: unknown[],
  amount: unknown = -4500
) => [id, status, "カード", "メイン", "2026-12-26 21:00", amount, ...detail];
const food = ["2026-12-24", "スーパー", -1500, "食費"];
const train = ["2026/12/25", "電車", "-3,000", "transport"];

describe("draft sheet", () => {
  it("reads dates as JST and rejects impossible ones", () => {
    expect(parseJstDate("2026-12-26 21:00")).toBe(
      Date.parse("2026-12-26T21:00:00+09:00")
    );
    expect(parseJstDate("2026/1/5")).toBe(
      Date.parse("2026-01-05T00:00:00+09:00")
    );
    expect(parseJstDate("2026-02-30")).toBeNull();
    expect(parseJstDate("12/26")).toBeNull();
  });
  it("does not turn unreadable prices into 0", () => {
    expect(parseSheetPrice("¥1,234円")).toBe(1234);
    expect(parseSheetPrice("0")).toBe(0);
    expect(parseSheetPrice("")).toBeNull();
    expect(parseSheetPrice("12.5")).toBeNull();
    expect(parseSheetPrice("1O0")).toBeNull();
  });
  it("groups rows into one draft", () => {
    const { drafts, invalidDrafts } = parseDraftSheet([
      header,
      cardRow("a-1", "未確定", food),
      cardRow("a-1", "未確定", train)
    ]);
    expect(invalidDrafts).toEqual([]);
    expect(drafts).toHaveLength(1);
    expect(drafts[0]).toMatchObject({ target: "card", amount: -4500 });
    expect(drafts[0].detail.map(d => [d.price, d.category])).toEqual([
      [-1500, "food"],
      [-3000, "transport"]
    ]);
  });
  it("accepts a balance without detail", () => {
    const { drafts } = parseDraftSheet([
      header,
      ["b-1", "", "口座", "銀行", "2026-12-26 21:00", 100000]
    ]);
    expect(drafts[0]).toMatchObject({ target: "bank", detail: [] });
  });
  it("skips resolved drafts", () => {
    expect(
      parseDraftSheet([
        header,
        cardRow("a-1", "確定", food),
        cardRow("a-2", "破棄", food)
      ])
    ).toEqual({ drafts: [], invalidDrafts: [] });
  });
  it("reports broken drafts instead of dropping them", () => {
    const { drafts, invalidDrafts } = parseDraftSheet([
      header,
      cardRow("a-1", "", ["2026-12-24", "店", "", "食費"]),
      cardRow("a-2", "", food, 4500),
      cardRow("a-3", "", ["2026-12-24", "店", -1, "謎"]),
      cardRow("a-4", "", food, -1),
      cardRow("a-4", "", food, -2)
    ]);
    expect(drafts).toEqual([]);
    expect(invalidDrafts.map(d => d.rowNumber)).toEqual([2, 3, 4, 5]);
  });
  it("rejects an id already used by a resolved draft", () => {
    const values = [
      header,
      cardRow("a-1", "確定", food),
      cardRow("a-2", "", food),
      cardRow("a-1", "", train)
    ];
    const { drafts, invalidDrafts } = parseDraftSheet(values);
    expect(drafts.map(d => d.id)).toEqual(["a-2"]);
    expect(invalidDrafts.map(d => d.id)).toEqual(["a-1"]);
    expect(findOpenDraftRowNumbers(values, "a-1")).toEqual([4]);
  });
  it("keeps sheet row numbers across blank rows", () => {
    expect(
      findOpenDraftRowNumbers([header, [], cardRow("a-1", "", food)], "a-1")
    ).toEqual([3]);
  });
});

describe("draft reconcile", () => {
  const at = (day: number, hour = 0) => new Date(2026, 11, day, hour).getTime();
  it("marks only as many duplicates as already saved", () => {
    const detail = [
      { date: at(24), price: -500 },
      { date: at(24), price: -500 },
      { date: at(25), price: -500 }
    ];
    const { fresh, duplicated } = splitDuplicatedDetail(detail, [
      { date: at(24, 13), price: -500 }
    ]);
    expect(duplicated).toEqual([detail[0]]);
    expect(fresh).toEqual([detail[1], detail[2]]);
  });
  it("calculates the unexplained amount", () => {
    expect(
      calcUnknownAmount({
        previousAmount: -1000,
        amount: -4500,
        detail: [{ price: -1500 }, { price: -1800 }]
      })
    ).toBe(-200);
  });
  it("finds the start of the card term", () => {
    expect(calcCardTermStart(at(26), 16)).toBe(at(16));
    expect(calcCardTermStart(at(10), 16)).toBe(
      new Date(2026, 10, 16).getTime()
    );
    expect(calcCardTermStart(new Date(2027, 0, 5).getTime(), 16)).toBe(at(16));
  });
});
