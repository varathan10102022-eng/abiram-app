/** /media/…/x.webp → /photo/…/x.jpg (the same photo as JPEG, for WhatsApp). Other addresses unchanged. */
export function jpgPhotoUrl(url: string) {
  return url.startsWith("/media/") && url.endsWith(".webp") ? `/photo/${url.slice("/media/".length, -".webp".length)}.jpg` : url;
}
