# MCP 服务器通知工具

轻量 Node.js 服务器，向webhook发送通知。适合开发者用 AI 代理（如 Cursor）开发多项目，任务完成后自动通知，提升效率。支持 webhook 通知、任务提醒、多项目开发、AI 集成，易安装配置，优化开发者工具与自动化工作流。

## 从 1.0.5 升级

启动命令仍为 `npx -y mcp-server-notifier`。飞书用户请将 `FEISHU_WEBHOOK_URL` 改名为 `WEBHOOK_URL`，增加 `WEBHOOK_TYPE=feishu`，并将客户端规则中的 `notify-feishu` 改成 `notify`。`message` 参数保持不变。更新后重启 MCP 服务。

## 安装

设置 BrowserTools MCP 工具:
1. 进入 'Cursor 设置'
2. 进入功能区，滚动到 MCP 服务器并点击 '添加新 MCP 服务器'
![MCP 服务器设置](/docs/guide.jpg)

3. 配置服务器:
   - 名称: `mcp-server-notifier` (或任何唯一名称)
   - 类型: `command`
   - 命令: `env WEBHOOK_URL=[您的Webhook地址] WEBHOOK_TYPE=[提供商] npx -y mcp-server-notifier`

   查看[配置](#配置)部分了解更多可用的webhook类型。

## 使用

- 告诉代理当任务完成时通过自定义消息通知您
- 将其配置为 Cursor 规则，无需每次重复设置 (推荐)

## 配置

默认情况下，通知工具支持多种webhook类型。您可以通过环境变量指定webhook类型和URL：

```bash
env WEBHOOK_URL="https://your-webhook-url" WEBHOOK_TYPE="discord" npx -y mcp-server-notifier
```

## 图片通知

从 2.3.1 起，`imageUrl` 会将 HTTP 或 HTTPS 图片链接直接交给通知平台。平台自行决定是否获取图片，通知工具不再下载或转存。

使用 `image` 上传本地图片时，需同时配置 Imgur 客户端 ID 和图片专用目录。已有客户端 ID 的用户升级后，请补充目录配置。请提前创建仅允许可信用户写入的目录，只存放可以分享的图片。

在 Cursor 的 MCP 配置中设置 `IMGUR_CLIENT_ID` 和 `IMGUR_IMAGE_DIR`，目录需填写完整的绝对路径。从源码运行时，可在 `npm run build` 后用以下命令启动。

```bash
env WEBHOOK_URL="https://your-webhook-url" WEBHOOK_TYPE="discord" \
  IMGUR_CLIENT_ID="your-client-id" IMGUR_IMAGE_DIR="$HOME/notify-images" \
  node build/index.js
```

`image` 可填写相对于该目录的路径，如 `screenshot.png`，也可填写目录内的绝对路径。支持不超过 10 MiB 且扩展名与文件特征相符的 PNG、JPEG、GIF 和 WebP，禁止使用符号链接和硬链接。未启用上传、文件被拒绝或上传失败时，仍会发送文字通知。

工作目录中的 `webhook-config.json` 优先于用户主目录下的配置文件。项目配置可提供 `imgur.clientId`，图片目录和自定义上传地址请通过环境变量指定。详见[图片上传配置](./CONFIGURATION.md#local-image-uploads)。
