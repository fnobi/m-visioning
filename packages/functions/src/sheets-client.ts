import { type ExportTab } from "@m-visioning/core/util/export-sheet";
import { GoogleAuth } from "google-auth-library";

const auth = new GoogleAuth({
  scopes: ["https://www.googleapis.com/auth/spreadsheets"]
});

const request = async <T>(
  spreadsheetId: string,
  path: string,
  init: { method: "GET" | "POST"; body?: string }
): Promise<T> => {
  const token = await auth.getAccessToken();
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}${path}`,
    {
      ...init,
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json"
      }
    }
  );
  if (!res.ok) {
    // 明細を残さないよう、ログに出すのはステータスだけにする
    throw new Error(`sheets api responded ${res.status}`);
  }
  return (await res.json()) as T;
};

export const fetchSheetValues = async (
  spreadsheetId: string,
  range: string
): Promise<unknown[][]> => {
  const { values } = await request<{ values?: unknown[][] }>(
    spreadsheetId,
    `/values/${encodeURIComponent(
      range
    )}?valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=FORMATTED_STRING`,
    { method: "GET" }
  );
  return values ?? [];
};

export const updateSheetCells = (
  spreadsheetId: string,
  cells: { range: string; value: string }[]
) =>
  request(spreadsheetId, "/values:batchUpdate", {
    method: "POST",
    body: JSON.stringify({
      valueInputOption: "RAW",
      data: cells.map(({ range, value }) => ({ range, values: [[value]] }))
    })
  });

type SheetProperties = { sheetId: number; title: string };

const HEADER_FORMAT = {
  textFormat: { bold: true },
  backgroundColorStyle: { rgbColor: { red: 0.87, green: 0.9, blue: 0.97 } }
};

/**
 * タブの中身を丸ごと置き換える。batchUpdateは全部成功するか全部失敗するかなので、
 * 書きかけの状態を読まれることはない
 */
export const replaceSheetTabs = async (
  spreadsheetId: string,
  tabs: ExportTab[]
) => {
  const { sheets } = await request<{
    sheets: { properties: SheetProperties }[];
  }>(spreadsheetId, "?fields=sheets.properties(sheetId,title)", {
    method: "GET"
  });
  const current = sheets.map(s => s.properties);
  let nextId = Math.max(0, ...current.map(s => s.sheetId)) + 1;

  const requests = tabs.flatMap(({ title, rows }) => {
    const found = current.find(s => s.title === title);
    const sheetId = found ? found.sheetId : nextId;
    if (!found) {
      nextId += 1;
    }
    const columnCount = Math.max(...rows.map(r => r.length));
    const gridProperties = {
      // 見出しを固定するには、2行以上必要
      rowCount: Math.max(rows.length, 2),
      columnCount,
      frozenRowCount: 1
    };
    return [
      found
        ? {
            updateSheetProperties: {
              properties: { sheetId, gridProperties },
              fields:
                "gridProperties.rowCount,gridProperties.columnCount,gridProperties.frozenRowCount"
            }
          }
        : { addSheet: { properties: { sheetId, title, gridProperties } } },
      {
        updateCells: {
          range: { sheetId },
          fields: "userEnteredValue",
          rows: rows.map(cells => ({
            values: cells.map(v => ({
              userEnteredValue:
                typeof v === "number" ? { numberValue: v } : { stringValue: v }
            }))
          }))
        }
      },
      {
        repeatCell: {
          range: { sheetId, startRowIndex: 0, endRowIndex: 1 },
          cell: { userEnteredFormat: HEADER_FORMAT },
          fields:
            "userEnteredFormat.textFormat.bold,userEnteredFormat.backgroundColorStyle"
        }
      }
    ];
  });

  await request(spreadsheetId, ":batchUpdate", {
    method: "POST",
    body: JSON.stringify({ requests })
  });
};
