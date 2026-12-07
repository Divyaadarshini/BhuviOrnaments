// Storage on Vercel: Vercel Blob (needs a *public* Blob store connected to the project, which adds
// the BLOB_READ_WRITE_TOKEN environment variable).
import { get, put, BlobNotFoundError, BlobPreconditionFailedError } from '@vercel/blob'
import { Conflict, makeApi, safe } from './core.js'

const CATALOG = 'catalog.json'

const blobStore = {
  async getCatalog() {
    try {
      const r = await get(CATALOG, { access: 'public', useCache: false })
      if (!r || r.statusCode !== 200) return null
      return { text: await new Response(r.stream).text(), etag: r.blob.etag }
    } catch (e) {
      if (e instanceof BlobNotFoundError) return null
      throw e
    }
  },
  async putCatalog(text, etag) {
    try {
      const r = await put(CATALOG, text, {
        access: 'public', contentType: 'application/json', addRandomSuffix: false, cacheControlMaxAge: 60,
        ...(etag ? { ifMatch: etag } : { allowOverwrite: false }), // only overwrite the version the admin loaded
      })
      return r.etag
    } catch (e) {
      if (e instanceof BlobPreconditionFailedError || /already exists/i.test(e.message)) throw new Conflict()
      throw e
    }
  },
  async putImage(name, buf) {
    const r = await put(`products/${name}.jpg`, buf, { access: 'public', contentType: 'image/jpeg', addRandomSuffix: true })
    return r.url
  },
}

const api = makeApi(blobStore, process.env)
export const handlers = Object.fromEntries(Object.entries(api).map(([k, fn]) => [k, safe(fn)]))
