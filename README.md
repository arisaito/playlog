# playlog

ゲームのひとこと日記。GitHub Issuesに書くと、GitHub Pagesに公開されます。

## 書き方

| したいこと | 操作 |
|---|---|
| 書く | Issueを作る(タイトル + 本文) |
| 直す | Issueを編集する |
| サイトから消す | Issueをcloseする(GitHub上では読める) |
| 完全に消す | Issueを削除する(復元できない) |
| ゲーム名を付ける | ラベルを付ける |

載るのはリポジトリの持ち主が書いたIssueだけです。

## 開発

```bash
npm install
npm run dev      # 見た目を確認(http://localhost:3000、保存で自動更新)
npm run sample   # 見本データで作る
npm run build    # 実際のIssueから作る
open dist/index.html
```

一覧は1ページ15件です(`build.mjs` の `PER_PAGE`)。
日付のリンク先が記事ごとのページです(`/posts/20261201-213045/` のような投稿日時)。
ファビコンなど、そのまま公開したいファイルは `public/` に置きます。
サイト名は `build.mjs` の先頭、見た目は `style.scss` で変えられます。
`main` にpushすると公開されます。

## 最初の設定

リポジトリの Settings → Pages → Source を「GitHub Actions」にします。
