// Real-life Wikimedia photos per bug, for the iOS app: GET /catalog/bug_photos.json.
// Static at deploy time, like /catalog/bugs.json.
import photos from "../../../../data/bug_photos.json";

export const dynamic = "force-static";

export function GET() {
  return Response.json(photos);
}
