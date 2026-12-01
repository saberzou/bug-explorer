// The catalog the iOS app syncs from: GET /catalog/bugs.json.
// Built as a static file at deploy time, so it's served from Vercel's CDN and
// always matches the deployed site (instead of the app reading raw GitHub).
import bugs from "../../../../data/bugs.json";

export const dynamic = "force-static";

export function GET() {
  return Response.json(bugs);
}
