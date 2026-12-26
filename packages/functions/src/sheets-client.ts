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
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/${path}`,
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
    `values/${encodeURIComponent(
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
  request(spreadsheetId, "values:batchUpdate", {
    method: "POST",
    body: JSON.stringify({
      valueInputOption: "RAW",
      data: cells.map(({ range, value }) => ({ range, values: [[value]] }))
    })
  });
