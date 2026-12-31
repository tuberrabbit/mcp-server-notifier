import fs from 'fs';
import path from 'path';
import { Config, ImgurConfig, WebhookType } from './types.js';

const defaultImgurUrl = 'https://api.imgur.com/3/image';
type FileConfig = Omit<Config, 'imgur'> & { imgur?: Partial<ImgurConfig> };
type ConfigSource = 'project' | 'user' | 'env';

function loadImgurConfig(source: ConfigSource, file?: Partial<ImgurConfig>): ImgurConfig | undefined {
  // A project's auto-discovered JSON must not grant filesystem access or
  // redirect uploads. Only the process environment and user config can do so.
  const clientId = process.env.IMGUR_CLIENT_ID ?? file?.clientId;
  const imageDir = process.env.IMGUR_IMAGE_DIR ?? (source === 'user' ? file?.imageDir : undefined);
  if (typeof clientId !== 'string' || !clientId.trim() ||
      typeof imageDir !== 'string' || !path.isAbsolute(imageDir)) {
    return undefined;
  }

  const apiUrl = process.env.IMGUR_API_URL ?? file?.apiUrl ?? defaultImgurUrl;
  if (typeof apiUrl !== 'string' || !apiUrl.trim()) return undefined;
  if (source === 'project' && !process.env.IMGUR_API_URL && apiUrl !== defaultImgurUrl) {
    return undefined;
  }

  return { clientId: clientId.trim(), imageDir, apiUrl };
}

/**
 * Load configuration from environment variables and/or JSON file
 */
export function loadConfig(): Config {
  // Default configuration
  const defaultConfig: Config = {
    webhook: {
      type: WebhookType.GENERIC,
      url: '',
    },
  };

  try {
    // Check for config file in current directory
    const configPath = path.resolve(process.cwd(), 'webhook-config.json');
    
    if (fs.existsSync(configPath)) {
      const fileConfig = JSON.parse(fs.readFileSync(configPath, 'utf8')) as FileConfig;
      return mergeWithEnvVars(fileConfig, 'project');
    }
    
    // Check for config in home directory
    const home = process.env.HOME || process.env.USERPROFILE;
    const homeConfigPath = home && path.isAbsolute(home)
      ? path.join(home, '.config', 'mcp-notifier', 'webhook-config.json')
      : undefined;
    
    if (homeConfigPath && fs.existsSync(homeConfigPath)) {
      const fileConfig = JSON.parse(fs.readFileSync(homeConfigPath, 'utf8')) as FileConfig;
      return mergeWithEnvVars(fileConfig, 'user');
    }
  } catch (error) {
    console.error('Error loading configuration file:', error);
  }

  // If no config file found, use environment variables
  return loadFromEnv(defaultConfig);
}

/**
 * Load configuration from environment variables
 */
function loadFromEnv(defaultConfig: Config): Config {
  const config = { ...defaultConfig };
  
  // Support for new WEBHOOK_URL and WEBHOOK_TYPE
  if (process.env.WEBHOOK_URL) {
    config.webhook = {
      // Casting because WebhookConfig now has optional ntfy fields
      ...(config.webhook as any), 
      type: (process.env.WEBHOOK_TYPE as WebhookType) || WebhookType.GENERIC,
      url: process.env.WEBHOOK_URL,
    };
  }

  // If the webhook type is ntfy, load ntfy-specific variables
  if (config.webhook.type === WebhookType.NTFY) {
    if (process.env.NTFY_TOKEN) {
      config.webhook.token = process.env.NTFY_TOKEN;
    }
    // Support optional Bearer token via WEBHOOK_TOKEN (overrides NTFY_TOKEN if set)
    if (process.env.WEBHOOK_TOKEN) {
      config.webhook.token = process.env.WEBHOOK_TOKEN;
    }
    if (process.env.NTFY_DEFAULT_PRIORITY) {
      const priority = parseInt(process.env.NTFY_DEFAULT_PRIORITY, 10);
      if (!isNaN(priority)) {
        config.webhook.defaultPriority = priority;
      }
    }
    if (process.env.NTFY_TEMPLATE_TITLE) {
      config.webhook.templates = {
        ...(config.webhook.templates || {}),
        title: process.env.NTFY_TEMPLATE_TITLE
      };
    }
    if (process.env.NTFY_TEMPLATE_MESSAGE) {
      config.webhook.templates = {
        ...(config.webhook.templates || {}),
        message: process.env.NTFY_TEMPLATE_MESSAGE
      };
    }
    // Note: Default actions from ENV is too complex, skipped for now.
  }

  config.imgur = loadImgurConfig('env');
  return config;
}

/**
 * Merge configuration from file with environment variables
 * Environment variables take precedence over file configuration
 */
function mergeWithEnvVars(fileConfig: FileConfig, source: 'project' | 'user'): Config {
  const config: Config = { ...fileConfig, imgur: loadImgurConfig(source, fileConfig.imgur) };
  
  // Override webhook URL and type from environment if provided
  if (process.env.WEBHOOK_URL) {
    config.webhook.url = process.env.WEBHOOK_URL;
  }
  
  if (process.env.WEBHOOK_TYPE) {
    config.webhook.type = process.env.WEBHOOK_TYPE as WebhookType;
  }

  // Override ntfy specific config from environment if provided
  if (config.webhook.type === WebhookType.NTFY) {
     if (process.env.NTFY_TOKEN) {
      config.webhook.token = process.env.NTFY_TOKEN;
    }
    if (process.env.NTFY_DEFAULT_PRIORITY) {
      const priority = parseInt(process.env.NTFY_DEFAULT_PRIORITY, 10);
      if (!isNaN(priority)) {
        config.webhook.defaultPriority = priority;
      }
    }
    if (process.env.NTFY_TEMPLATE_TITLE) {
      config.webhook.templates = {
        ...(config.webhook.templates || {}),
        title: process.env.NTFY_TEMPLATE_TITLE
      };
    }
    if (process.env.NTFY_TEMPLATE_MESSAGE) {
      config.webhook.templates = {
        ...(config.webhook.templates || {}),
        message: process.env.NTFY_TEMPLATE_MESSAGE
      };
    }
    // Note: Default actions from ENV is too complex, skipped for now.
  }

  return config;
}
