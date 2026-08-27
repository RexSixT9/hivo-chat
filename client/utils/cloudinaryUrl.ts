// Builds an optimized Cloudinary URL (thumbnail size + auto format/quality).
// Falls back to the original URL if it isn't a Cloudinary address.
export function withImageWidth(url: string, width: number): string {
  if (!url || !url.includes("cloudinary.com/")) return url;
  try {
    return url.replace(
      /(\/(?:image|video)\/upload\/)([^/]+)$/,
      `$1w_${width},q_auto,f_auto/$2`,
    );
  } catch {
    return url;
  }
}