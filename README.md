# 哦！日历

基于 Vue 3、TypeScript、Vite 和 UnoCSS 的全年日历 PWA。界面与全年日历的交互思路参考 [ZenCalendar](https://github.com/ciaoca/ZenCalendar)，代码为独立实现。

## 在线体验

[打开哦！日历](https://iulo.github.io/oCalendar/) · 手机也可以扫描二维码访问，并通过浏览器安装为 PWA。

<img src="docs/images/qrcode.png" width="180" alt="哦！日历在线地址二维码" />

## 界面预览

桌面日历，宽屏每行最多显示三个月：

![桌面日历](docs/images/desktop.png)

连续滚动，跨年分隔、年份主题色与诗句：

![连续滚动](docs/images/continuous.png)

手机端：

<img src="docs/images/mobile.png" width="320" alt="手机端日历" />

## 功能

- 全年 12 个月浏览、年份切换、回到今天
- 默认连续滚动，可切换全年总览；支持 1900–2100 年
- 年份主题色与跨年诗句，每十年循环
- 农历、常见节日和二十四节气
- 中国休假与调休标记，每周自动同步上游数据，失败时保留旧数据
- 周起始日、相邻月份日期、周数、固定行数与显示样式设置
- 手机和桌面响应式布局，离线访问及安装为 PWA
- 打印布局
- 每三小时检查新版本，点击提示刷新；每个版本的更新说明已读后不再重复弹出

节假日数据来自 [china-holiday-calender](https://github.com/lanceliao/china-holiday-calender)。未覆盖的年份会提示暂无休假和调休数据。

## 更新说明维护

在 `src/releaseNotes.ts` 中维护版本编号、标题和更新条目。发布功能改动时更新编号；常规节假日数据同步无需更改编号。更新说明随应用打包，打开时不需要请求 GitHub。

## 本地开发

```bash
pnpm install
pnpm dev
pnpm build
```

## GitHub Pages

推送到 `main` 后，`.github/workflows/deploy.yml` 会构建并发布 `dist`。首次使用时，在仓库 **Settings → Pages → Build and deployment** 中将 Source 设为 **GitHub Actions**。发布地址为 <https://iulo.github.io/oCalendar/>。

如需部署到其他仓库路径，修改 `vite.config.ts` 中的 `base`、PWA `start_url`、`scope` 与图标路径，以及 `index.html` 中的图标路径。
