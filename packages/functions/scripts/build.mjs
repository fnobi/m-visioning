// workspace:* はCloud Buildで解決できないので、coreをバンドルして
// 外部パッケージだけを書いたpackage.jsonと一緒にdistへ出す
import { build } from "esbuild";
import { fileURLToPath } from "node:url";
import { rm, readFile, symlink, writeFile } from "node:fs/promises";

// firebase deployからはリポジトリのルートで呼ばれるので、場所を合わせる
const packageDir = fileURLToPath(new URL("..", import.meta.url));
process.chdir(packageDir);

const pkg = JSON.parse(await readFile("package.json", "utf8"));
const { "@m-visioning/core": core, ...dependencies } = pkg.dependencies;

await build({
  absWorkingDir: packageDir,
  entryPoints: ["src/index.ts"],
  outfile: "dist/index.js",
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  external: Object.keys(dependencies)
});

await writeFile(
  "dist/package.json",
  JSON.stringify(
    {
      name: "m-visioning-functions",
      private: true,
      type: "module",
      main: "index.js",
      engines: { node: "22" },
      dependencies
    },
    null,
    2
  )
);

// firebase-toolsは関数の一覧を調べるとき、source直下のnode_modulesからSDKを探す。
// firebase.jsonのignoreに入っているので、アップロードはされない
await rm("dist/node_modules", { recursive: true, force: true });
await symlink("../node_modules", "dist/node_modules", "dir");
