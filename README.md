# 部屋の家具配置シミュレーター

[![CI](https://github.com/akaka63/room-layout/actions/workflows/ci.yml/badge.svg)](https://github.com/akaka63/room-layout/actions/workflows/ci.yml)

**デモ：** https://akaka63.github.io/room-layout/

家具を動かす前に、収まりや通路の幅を平面図で確認するためのアプリです。
インストール・ログイン不要で、PC・スマートフォンのブラウザで動きます。

## 主な機能

- 部屋の寸法設定と 50cm 方眼の平面図（SVG）
- 家具のプリセット12種と任意寸法での追加
- ドラッグで移動、90°回転、矢印キーで微調整
- 家具どうしの重なり・部屋からのはみ出しの表示
- 選択中の家具から壁・家具までの上下左右の距離
- 2点間の距離の計測と、必要な通路幅に満たない箇所の警告

## 技術構成

- **TypeScript**（`strict` モード）／ フレームワークは使わず DOM API を直接操作
- **Vite**：開発サーバーと静的サイトのビルド
- **Vitest**：単体テスト
- **GitHub Actions**：push ごとに型チェック・テスト・ビルドを自動実行

## 構成

```
├── index.html          画面の構造
├── public/             アイコン
└── src/
    ├── main.ts         画面の操作（DOM の読み書き・イベント処理）
    ├── logic.ts        計算・判定（DOM に依存しない純粋な関数）
    ├── logic.test.ts   logic.ts の単体テスト
    ├── dom.ts          DOM の小さな補助関数
    ├── base.css        共通のスタイル（ライト／ダークモード対応）
    └── style.css       このアプリ固有のスタイル
```

計算・判定の部分は `logic.ts` に分け、ブラウザ無しでテストできるようにしています。テストしている主な処理：

- 回転を考慮した家具の外形計算
- 長方形どうしの重なり判定
- 上下左右で最も近い障害物までの距離
- 中心を保った回転と移動単位への吸着

## データの扱い

データベース・LocalStorage・Cookie・外部APIは使用しません。入力内容はページを開いている間のメモリにだけ保持され、再読み込みやタブを閉じると消えます。

## 動かし方

Node.js 20 以上が必要です。

```bash
npm install
npm run dev        # 開発サーバー（http://localhost:5173）
npm test           # 単体テスト
npm run typecheck  # 型チェック
npm run build      # dist/ に静的サイトを出力
```
