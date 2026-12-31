import { ImgurConfig } from '../config/types.js';
import { readLocalImage } from './local-image.js';

export class ImgurUploader {
  constructor(private readonly config: ImgurConfig) {}

  async uploadImageFromFile(filePath: string): Promise<string> {
    const image = await readLocalImage(this.config.imageDir, filePath);
    const response = await fetch(this.config.apiUrl, {
      method: 'POST',
      redirect: 'error',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Client-ID ${this.config.clientId}`,
      },
      body: JSON.stringify({
        image: image.toString('base64'),
        type: 'base64',
        name: 'notification-image',
      }),
    });

    if (!response.ok) {
      throw new Error(`Imgur upload failed: ${response.status}`);
    }
    const result = await response.json();
    if (!result.success || typeof result.data?.link !== 'string') {
      throw new Error('Invalid Imgur upload response');
    }
    return result.data.link;
  }
}
