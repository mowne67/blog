// Cloudflare's static assets ignore Range requests. Apple requires them for video on iOS.
export default {
  async fetch(request, env) {
    const asset = await env.ASSETS.fetch(request);
    const match = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get("range") ?? "");
    if (asset.status !== 200 || !asset.body || !match || (!match[1] && !match[2])) return asset;

    // ponytail: buffers the whole file, fine at 4 MB. Move to R2 for anything near the 128 MB Worker limit.
    const file = await asset.arrayBuffer();
    const size = file.byteLength;
    const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
    const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
    const headers = new Headers(asset.headers);
    headers.set("accept-ranges", "bytes");
    headers.delete("content-length");
    if (start > end) {
      headers.set("content-range", `bytes */${size}`);
      return new Response(null, { status: 416, headers });
    }
    headers.set("content-range", `bytes ${start}-${end}/${size}`);
    return new Response(file.slice(start, end + 1), { status: 206, headers });
  },
};
