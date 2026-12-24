/**
 * The small copy of a stored photo, for cards and lists: /media/…/x.webp → /media/…/x.webp?size=small.
 * Made when first asked for and then kept by the CDN, so it takes no storage. Previews and other
 * addresses are unchanged.
 */
export function smallPhoto(url: string) {
  return url.startsWith("/media/") && url.endsWith(".webp") ? `${url}?size=small` : url;
}
