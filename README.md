# Todoko

轻量、离线优先的个人待办胶囊清单 PWA。

Todoko 与同系列的 [Moneko](https://github.com/lemoeJuice/Moneko) 一脉相承：纯前端单页应用，不需要账号、后端或云端数据库，所有待办事项保存在本机浏览器 IndexedDB 中。

详细功能说明见 [`feature.md`](./feature.md)。

## 技术栈

- Vue 3、TypeScript、Vite
- Pinia
- Dexie + IndexedDB
- vite-plugin-pwa + Workbox
- Canvas 汽水波浪进度条 + FLIP 排行榜动画

## 快速开始

需要 Node.js 20+ 和 npm。

```bash
npm ci
npm run dev
```

开发服务器默认地址是 `http://localhost:5173/`。如果需要让同一局域网内的手机访问：

```bash
npm run dev -- --host 0.0.0.0
```

生产构建与本地预览：

```bash
npm run build
npm run preview
```

## 数据与隐私

- 待办事项使用 Dexie 保存在当前浏览器的 IndexedDB 中；期限快捷栏配置与主题偏好保存在 `localStorage` 中。
- 应用没有登录、账号、服务器、远程 API 或云同步。
- 清除浏览器站点数据会清除本机待办记录，建议在右上角设置中定期导出 JSON 备份。
- JSON 恢复会先验证版本和数据结构；已有数据时会要求确认覆盖。

## GitHub Pages 自部署

项目已经包含可直接使用的 [GitHub Actions workflow](./.github/workflows/deploy.yml)。

1. 在 GitHub 创建仓库，并将项目推送到 `main` 或 `master` 分支。
2. 打开仓库 `Settings` → `Pages`。
3. 将 `Build and deployment` 的 `Source` 设置为 `GitHub Actions`。
4. 推送代码或在 Actions 页面手动运行 `Deploy to GitHub Pages`。
5. 构建时工作流会通过 `actions/configure-pages` 自动注入 `VITE_BASE_PATH`（并兼容 `GITHUB_REPOSITORY` 回退），自动适配子路径 `/<repo>/`、根域名或自定义域名。

## 开发约定

- 业务数据通过 `src/data/todoRepository.ts` 访问 IndexedDB，业务组件不直接操作数据库。
- 日期分组、排序与备份校验逻辑集中在 `src/utils/`。
- 配色常量与默认期限集中在 `src/constants/`。
