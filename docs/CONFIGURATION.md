# Configuration Guide

MCP Server Notifier supports multiple configuration methods and webhook providers.

## Configuration Methods

You can configure the notifier using either:

1. Environment variables
2. JSON configuration file

### Environment Variables

Basic configuration:
```bash
env WEBHOOK_URL="https://your-webhook-url" WEBHOOK_TYPE="discord" npx -y mcp-server-notifier
```

To enable local uploads from a source checkout, run `npm run build`, create `$HOME/notify-images`, then start the notifier.
```bash
env WEBHOOK_URL="https://your-webhook-url" WEBHOOK_TYPE="discord" \
  IMGUR_CLIENT_ID="your-client-id" IMGUR_IMAGE_DIR="$HOME/notify-images" \
  node build/index.js
```

All supported environment variables:

| Variable | Description | Required |
|----------|-------------|----------|
| `WEBHOOK_URL` | The URL of your webhook | Yes |
| `WEBHOOK_TYPE` | Type of webhook (`discord`, `slack`, `teams`, `feishu`, `ntfy`, `generic`, `custom`) | No (defaults to `generic`) |
| `IMGUR_CLIENT_ID` | Imgur API client ID | For local uploads |
| `IMGUR_IMAGE_DIR` | Absolute path to a dedicated image directory | For local uploads |
| `IMGUR_API_URL` | Trusted custom upload endpoint (redirects are rejected) | No |

### JSON Configuration

The notifier loads `webhook-config.json` from the working directory first. If absent, it looks for `~/.config/mcp-notifier/webhook-config.json`. Environment variables override the selected file.

This example enables local uploads in **`~/.config/mcp-notifier/webhook-config.json`**. Replace the path with your own absolute directory path.

```json
{
  "webhook": {
    "type": "discord",
    "url": "https://discord.com/api/webhooks/your-webhook-url",
    "name": "My Notifier"
  },
  "imgur": {
    "clientId": "your-imgur-client-id",
    "imageDir": "/home/alex/notify-images"
  }
}
```

### Local image uploads

As of 2.3.1, local uploads require both an Imgur client ID and an explicit image directory. Remote `imageUrl` links go straight to the webhook without an upload.

- **Working directory config** — You can set `imgur.clientId` here. Set the directory through `IMGUR_IMAGE_DIR`. Move any custom `imgur.apiUrl` to `IMGUR_API_URL` to keep uploads enabled. A project file cannot grant access to a directory or choose an upload endpoint.
- **User config** — When the home directory file is loaded, you can set `imgur.clientId`, `imgur.imageDir` and optional `imgur.apiUrl` there. The two files are never merged.

Create a dedicated directory that only trusted users can write to. Keep only images you intend to share there. The notifier accepts regular PNG, JPEG, GIF and WebP files up to 10 MiB with matching extensions and file signatures. The image path must stay within the directory and cannot use symbolic links or hard links.

### Ntfy Advanced Configuration

When using the `ntfy` webhook type, you can specify additional configuration options:

```json
{
  "webhook": {
    "type": "ntfy",
    "url": "https://ntfy.sh/your-topic",
    "token": "your-auth-token", // Optional: Bearer token for authentication
    "defaultPriority": 4,       // Optional: Default priority (1-5)
    "templates": {                // Optional: Templates for message formatting
      "title": "[P{priority}] {title}",
      "message": "{body}\n\nAttachments: {attachments}"
    },
    "defaultActions": [{          // Optional: Default actions
      "action": "view",
      "label": "Open Dashboard",
      "url": "https://example.com"
    }]
  }
}
```

You can also configure these via environment variables:
- `NTFY_TOKEN`
- `NTFY_DEFAULT_PRIORITY`
- `NTFY_TEMPLATE_TITLE`
- `NTFY_TEMPLATE_MESSAGE`

## Supported Webhook Types

### Discord

```