// GitHub Issues と style.scss から、dist/ にサイトを作る。
//   npm run build   実際のIssueから作る
//   npm run sample  見本データで作る(見た目の確認用)
import { execFileSync } from "node:child_process";
import { cp, mkdir, rm, writeFile } from "node:fs/promises";
import { marked } from "marked";
import * as sass from "sass";

const TITLE = "playlog";
const DESCRIPTION = "by arisaito";
const SITE_URL = "https://www.arisaito.com/";

const PER_PAGE = 15; // 1ページの件数

const sample = [
  {
    number: 2,
    title: "sample2",
    created_at: "2026-12-02T12:00:00Z",
    labels: [{ name: "ゲームA" }],
    body: "hi",
  },
  {
    number: 1,
    title: "sample1",
    created_at: "2026-11-30T15:30:00Z",
    labels: [{ name: "ゲームA" }, { name: "クリア" }],
    body: "1行目\n2行目",
  },
  // ページ送りの確認用
  ...Array.from({ length: 35 }, (_, i) => ({
    number: 1001 + i,
    title: `過去の日記${i + 1}`,
    created_at: new Date(Date.UTC(2026, 10, 29 - i, 3)).toISOString(),
    labels: [],
    body: "ページ送りの確認用です。",
  })),
];

const esc = (s) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const gh = (...args) => execFileSync("gh", args, { encoding: "utf8" }).trim();

async function fetchIssues() {
  const repo =
    process.env.GITHUB_REPOSITORY ||
    gh("repo", "view", "--json", "nameWithOwner", "-q", ".nameWithOwner");
  const token = process.env.GITHUB_TOKEN || gh("auth", "token");
  const owner = repo.split("/")[0];
  const issues = [];
  for (let page = 1; ; page++) {
    const query = new URLSearchParams({
      state: "open",
      creator: owner,
      per_page: 100,
      page,
    });
    const res = await fetch(
      `https://api.github.com/repos/${repo}/issues?${query}`,
      {
        headers: {
          Accept: "application/vnd.github+json",
          Authorization: `Bearer ${token}`,
        },
      },
    );
    if (!res.ok)
      throw new Error(`Issueの取得に失敗: ${res.status} ${await res.text()}`);
    const items = await res.json();
    issues.push(...items);
    if (items.length < 100) break;
  }
  // 他人のIssueとPull Requestは載せない
  return issues.filter(
    (i) =>
      !i.pull_request && i.user.login.toLowerCase() === owner.toLowerCase(),
  );
}

const formatDate = (iso) =>
  new Intl.DateTimeFormat("ja-JP", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(iso));

// 投稿日時(日本時間)をURLにする。例: 20261201-213045
const JST_OFFSET = 9 * 60 * 60 * 1000;
const makeSlug = (iso) =>
  new Date(Date.parse(iso) + JST_OFFSET)
    .toISOString()
    .slice(0, 19)
    .replace(/[-:]/g, "")
    .replace("T", "-");

const renderPost = (i, root) => `
    <article>
      <p class="meta"><a href="${root}posts/${i.slug}/"><time datetime="${i.created_at}">${formatDate(i.created_at)}</time></a>${i.labels.map((l) => ` <span class="label">${esc(l.name)}</span>`).join("")}</p>
      <h2>${esc(i.title)}</h2>
      ${marked.parse(i.body ?? "", { breaks: true })}
    </article>`;

const posts = process.argv.includes("--sample") ? sample : await fetchIssues();
posts.sort(
  (a, b) => b.created_at.localeCompare(a.created_at) || b.number - a.number,
);

// 同じ秒に投稿されたときだけ、後のほうにIssue番号を足して重ならないようにする
const usedSlugs = new Set();
for (const post of posts.toReversed()) {
  const slug = makeSlug(post.created_at);
  post.slug = usedSlugs.has(slug) ? `${slug}-${post.number}` : slug;
  usedSlugs.add(post.slug);
}

// 1ページ目は /、2ページ目以降は /page/2/ のようになる
const pageCount = Math.max(1, Math.ceil(posts.length / PER_PAGE));

// 最初・最後・今のページの前後だけ番号を出し、離れたところは … にする
const pageNumbers = (page) => {
  const shown = [1, page - 1, page, page + 1, pageCount].filter(
    (p, i, all) => p >= 1 && p <= pageCount && all.indexOf(p) === i,
  );
  return shown.flatMap((p, i) => {
    const gap = i === 0 ? 1 : p - shown[i - 1];
    if (gap === 1) return [p];
    return [gap === 2 ? p - 1 : "…", p];
  });
};

const renderPager = (page, root) => {
  if (pageCount === 1) return "";
  const href = (p) => (p === 1 ? root || "./" : `${root}page/${p}/`);
  const newer =
    page > 1
      ? `<a class="newer" href="${href(page - 1)}" rel="prev">← 新しい日記</a>`
      : "";
  const older =
    page < pageCount
      ? `<a class="older" href="${href(page + 1)}" rel="next">前の日記 →</a>`
      : "";
  const numbers = pageNumbers(page)
    .map((p) => {
      if (p === "…") return `<span class="gap">…</span>`;
      const current = p === page ? ` aria-current="page"` : "";
      return `<a href="${href(p)}" aria-label="${p}ページ目"${current}>${p}</a>`;
    })
    .join("");
  return `
  <nav class="pager" aria-label="ページ送り">${newer}<div class="pages">${numbers}</div>${older}</nav>`;
};

const renderLayout = ({ title, root, main, nav }) => `<!doctype html>
<html lang="ja">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="description" content="${esc(DESCRIPTION)}">
  <title>${esc(title)}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@400;700&amp;display=swap">
  <link rel="stylesheet" href="${root}style.css">
  <link rel="icon" href="${root}favicon.png" type="image/png">
  <link rel="apple-touch-icon" href="${root}apple-touch-icon.png">
</head>
<body>
  <header>
    <button class="site-logo" type="button" aria-label="木を回す">
      <span class="tree-tilt">
        <span class="tree-whirl">
          <span class="tree">
            <img class="tree-plane" src="${root}tree.png" alt="">
            <img class="tree-plane" src="${root}tree.png" alt="">
            <span class="tree-shadow"></span>
          </span>
        </span>
      </span>
    </button>
    <h1 class="site-title"><a href="${root}">${esc(TITLE)}</a></h1>
    <a class="site-link" href="${esc(SITE_URL)}">${esc(DESCRIPTION)}</a>
  </header>
  <main>${main}
  </main>${nav}
  <script>
    // 木をクリックすると、くるくる回る(連打すると回転が重なる)
    const whirl = document.querySelector(".tree-whirl");
    document.querySelector(".site-logo").addEventListener("click", () => {
      whirl.animate(
        [{ transform: "rotateY(0deg)" }, { transform: "rotateY(1080deg)" }],
        { duration: 1500, easing: "cubic-bezier(0.2, 0.8, 0.3, 1)", composite: "add" },
      );
    });
  </script>
</body>
</html>
`;

// 一覧
const renderPage = (page) => {
  const root = page === 1 ? "" : "../../";
  const items = posts.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  return renderLayout({
    title: page === 1 ? TITLE : `${TITLE} (${page}ページ目)`,
    root,
    main:
      items.map((i) => renderPost(i, root)).join("") ||
      "\n    <p>まだ日記はありません。</p>",
    nav: renderPager(page, root),
  });
};

// 記事ごとのページ。URLは投稿日時なので、編集しても変わらない
const renderSingle = (post) => {
  const root = "../../";
  return renderLayout({
    title: `${post.title} | ${TITLE}`,
    root,
    main: renderPost(post, root),
    nav: `
  <nav class="pager"><a href="${root}">← 一覧へ</a></nav>`,
  });
};

// SCSSのエラーなら、ここで止まって前回のdistを残す
const { css } = sass.compile("style.scss");

// 件数が減ったときに古いページが残らないよう、作り直す
await rm("dist", { recursive: true, force: true });
for (let page = 1; page <= pageCount; page++) {
  const dir = page === 1 ? "dist" : `dist/page/${page}`;
  await mkdir(dir, { recursive: true });
  await writeFile(`${dir}/index.html`, renderPage(page));
}
for (const post of posts) {
  const dir = `dist/posts/${post.slug}`;
  await mkdir(dir, { recursive: true });
  await writeFile(`${dir}/index.html`, renderSingle(post));
}
await writeFile("dist/style.css", css);
// public/ の中身(ファビコンなど)はそのまま置く
await cp("public", "dist", {
  recursive: true,
  filter: (src) => !src.endsWith(".DS_Store"),
});
console.log(
  `${posts.length}件の日記から一覧${pageCount}ページと記事ページを dist/ に作りました`,
);
