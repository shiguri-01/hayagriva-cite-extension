# Hayagriva Citation Clipper

開いている Web ページから、Typst の参考文献形式である **Hayagriva YAML (`.yml`)** の引用アイテムを取得してコピーできる Chrome 拡張機能（Manifest V3）です。

## 主な機能

- **メタデータ自動抽出**: `citation_*`、Open Graph (`og:*`)、JSON-LD、Dublin Core、`<time datetime>`、GitHub / YouTube / arXiv のページ情報からタイトル・著者・公開日・サイト名・DOI・arXiv ID を自動取得します。
- **直接編集できるシンプルな UI**: ポップアップを開くと生成された YAML がそのまま表示され、必要に応じてタイプ変更・アクセス日の有無・テキスト編集をしてワンクリック（または `Ctrl/Cmd + Enter`）でコピーできます。
- **最小権限設計**: `activeTab` と `scripting` のみを使用し、アイコンをクリックしたタブに対してのみ動作します。

## Chrome へのインストール手順

1. 配布 ZIP を解凍します（または本リポジトリのディレクトリを使用します）。
2. Chrome で `chrome://extensions/` を開きます。
3. 右上の **「デベロッパー モード」** をオンにします。
4. 左上の **「パッケージ化されていない拡張機能を読み込む」** をクリックし、`manifest.json` が含まれるフォルダを選択します。

## テストの実行

```bash
npm test
```
