declare namespace Cloudflare {
  interface Env {
    DB?: D1Database;
    BUCKET?: R2Bucket;
    GOOGLE_SHEETS_BRIDGE_URL?: string;
    GOOGLE_SHEETS_BRIDGE_SECRET?: string;
  }
}
