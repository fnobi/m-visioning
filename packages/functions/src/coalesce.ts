/**
 * 実行中に重なった呼び出しを、次の1回にまとめる。
 * 後から呼ばれた分は、その後に始まる実行の完了を待つので、最新のデータが必ず反映される
 */
const coalesce = (fn: () => Promise<void>) => {
  let running: Promise<void> | null = null;
  let next: Promise<void> | null = null;

  const start = () => {
    const p = fn().finally(() => {
      if (running === p) {
        running = null;
      }
    });
    running = p;
    return p;
  };

  return (): Promise<void> => {
    if (!running) {
      return start();
    }
    if (!next) {
      next = running
        .catch(() => {})
        .then(() => {
          next = null;
          return start();
        });
    }
    return next;
  };
};

export default coalesce;
