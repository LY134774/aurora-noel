# 极光圣诞树 · Aurora Noël

一个可在手机和电脑上游玩的 3D 圣诞树网页。场景包括极光、飘雪、灯串、礼盒和逐张出现的照片相框。公开版使用程序绘制的示例图。


**[在线体验](https://ly134774.github.io/aurora-noel/)** · **[下载 HTML，双击打开](https://github.com/LY134774/aurora-noel/releases/latest/download/Aurora-Noel.html)**

![实录动图，展示封面飘落、树的旋转与绽放、相框翻出](docs/aurora-noel-demo.gif)

## 直接使用

- **手机与电脑** · 点「在线体验」，在浏览器中打开。手机允许摄像头后可使用手势。
- **电脑单文件** · 下载 `Aurora-Noel.html`，双击或用 Chrome、Edge 打开，立即体验圣诞树和示例相册。摄像头手势需要联网，手机建议用在线入口。

## 本地运行

需要 Node.js 22.12+ 和 pnpm。在项目目录执行：

```sh
pnpm install --frozen-lockfile
pnpm dev
```

打开终端显示的地址。首次进入时，封面和花瓣会先显示，网页会在后台准备 3D 场景。在手机上访问部署好的网页时，摄像头权限取决于浏览器，建议使用 HTTPS。

## 操作

- 拖动画面旋转树，手机双指或电脑滚轮缩放。
- 点「查看照片」浏览相册。普通入口可以添加自己的照片，照片保存在当前浏览器。
- 手机上点树旁相框可以让照片翻到前面，滑动屏幕即可收回。
- 手机端允许摄像头后，张开手掌让树散开，握拳将树收回，张掌左右挥动让树跟着转。视频帧在浏览器里处理。
- 链接加上 `?lite` 可启用轻量渲染。

## 构建

```sh
pnpm build
pnpm preview
```

网页发布时上传整个 `dist/` 目录。运行 `pnpm build:single` 可生成 `dist-single/index.html`，单文件模式下摄像头手势仍需要联网下载模型。

仓库也保留了可选的 Cloudflare 和 Netlify 分享后端源码。默认静态构建可独立运行。使用 Cloudflare 时，在两个配置文件中填写自己的 KV 命名空间 ID。请把相册文件和分享链接保存在你自己的存储中。

## 许可与素材

- 代码使用 [MIT 许可](LICENSE)，保留原作者版权声明。
- 字体使用 SIL Open Font License，许可文本见 `public/fonts/`。
- 摄像头手势使用 MediaPipe Hands（Apache-2.0）。
- 默认音乐为外链 Ikson《Christmas》，备用音轨是本项目生成的《Silent Night》八音盒版本。
