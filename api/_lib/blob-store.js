// Storage on Vercel: Vercel Blob (needs a *public* Blob store connected to the project, which adds
// the BLOB_READ_WRITE_TOKEN environment variable).
import { get, head, put, BlobNotFoundError, BlobPreconditionFailedError } from '@vercel/blob'
import { Conflict, makeApi, safe } from './core.js'
import { redisStats } from './stats.js'

const CATALOG = 'catalog.json'
const plain = (t) => (t || '').replace(/^W\//, '') // W/"abc" → "abc"
const bare = (t) => plain(t).replace(/"/g, '') // "abc" → abc

const blobStore = {
  async getCatalog() {
    try {
      const r = await get(CATALOG, { access: 'public', useCache: false })
      if (!r || r.statusCode !== 200) return null
      // The read can come back with a "weak" ETag (W/"…") because the response is compressed; saving
      // compares against the plain form, so hand out the plain one.
      return { text: await new Response(r.stream).text(), etag: plain(r.blob.etag) }
    } catch (e) {
      if (e instanceof BlobNotFoundError) return null
      throw e
    }
  },
  async putCatalog(text, etag) {
    const save = (ifMatch) => put(CATALOG, text, {
      access: 'public', contentType: 'application/json', addRandomSuffix: false, cacheControlMaxAge: 60,
      ...(ifMatch ? { ifMatch } : { allowOverwrite: false }), // only overwrite the version the admin loaded
    })
    try {
      return plain((await save(etag && plain(etag))).etag)
    } catch (e) {
      if (e instanceof BlobPreconditionFailedError && etag) {
        // Double-check with the store's own ETag before calling it a conflict (formats can differ).
        const cur = await head(CATALOG).catch(() => null)
        if (cur && bare(cur.etag) === bare(etag)) return plain((await save(cur.etag)).etag)
        throw new Conflict()
      }
      if (e instanceof BlobPreconditionFailedError || /already exists/i.test(e.message)) throw new Conflict()
      throw e
    }
  },
  async putImage(name, buf) {
    const r = await put(`products/${name}.jpg`, buf, { access: 'public', contentType: 'image/jpeg', addRandomSuffix: true })
    return r.url
  },
}

const api = makeApi(blobStore, process.env, redisStats(process.env))
export const handlers = Object.fromEntries(Object.entries(api).map(([k, fn]) => [k, safe(fn)]))
