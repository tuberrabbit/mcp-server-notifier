# Usage Guide

MCP Server Notifier provides MCP tools for sending notifications to various webhook providers.

## Available Tools

The notifier provides one main tool:

1. `notify` - Flexible notification tool with support for text, links, and images

## Basic Usage

After setting up the MCP server in Cursor (see [Installation](../README.md#installation)), you can use it with your AI agent.

### Simple Notification

```
Please use the notify tool to send me a message when you're done with this task.
```

The AI agent can then call:

```
await run("notify", { message: "Task completed successfully!" });
```

### Rich Notifications

```
Please notify me when you're done with a nice summary and include a link to the documentation.
```

The AI agent can then call:

```
await run("notify", { 
  title: "Task Completed", 
  message: "I've successfully implemented the feature you requested.", 
  link: "https://github.com/your-repo/docs"
});
```

### With Remote Images

Use `imageUrl` for an HTTP or HTTPS image link. The notifier forwards the link to the webhook without downloading or re-uploading the image. The notification provider decides whether to fetch it. No Imgur configuration is needed.

```
Please notify me when the chart is generated and include it in the notification.
```

The AI agent can then call:

```
await run("notify", { 
  title: "Chart Generated", 
  message: "Here's the performance chart you requested.", 
  imageUrl: "https://example.com/chart.png"
});
```

### With Local Image Files

First [enable local uploads](./CONFIGURATION.md#local-image-uploads) and save the screenshot in the configured directory.

```
Please notify me with a screenshot of the current view.
```

The AI agent can then call:

```
await run("notify", { 
  title: "Current View", 
  message: "Here's a screenshot of the current application state.", 
  image: "screenshot.png"
});
```

The notifier resolves relative paths from the upload directory. Absolute paths must also point inside that directory. A successful upload supplies the image link for the notification. If uploads are disabled, the file is rejected, or the upload fails, the notifier still sends the text.

### Advanced Ntfy Features

When using the `ntfy` provider, you can leverage additional features:

```javascript
await run("notify", {
  message: "Disk usage is high!",
  title: "Server Alert",
  priority: 5, // Set ntfy priority (1=min, 5=max)
  attachments: [
    "https://example.com/disk_usage_chart.png"
  ],
  actions: [
    {
      action: "view", // Add a 'view' action button
      label: "Open Grafana",
      url: "https://grafana.example.com/d/abcdefg"
    },
    {
      action: "http", // Add an 'http' action button
      label: "Clear Cache",
      url: "https://api.example.com/clear-cache",
      method: "POST",
      headers: {"X-API-Key": "secret-key"},
      clear: true // Clear notification after action
    }
  ]
});
```

This allows setting message priority, attaching files by URL, and adding custom action buttons to the notification.

## Setting up as a Cursor Rule

For consistent usage, you can configure this as a rule in Cursor:

1. Open Cursor Settings
2. Go to Rules
3. Create a new rule like:

```
When task is complete, notify me using the MCP Server Notifier with a summary of what was done.
```
