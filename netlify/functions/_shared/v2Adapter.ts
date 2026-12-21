/**
 * Runs an existing (event → { statusCode, body }) handler as a modern v2
 * Netlify Function (`export default async (req) => Response`).
 *
 * v2 functions get Netlify AI Gateway credentials injected at runtime and
 * keep the same /.netlify/functions/<name> URL, so converting a file is just
 * `export default toV2(handler)` with no change to its logic.
 */
import type { Handler, HandlerContext, HandlerEvent, HandlerResponse } from '@netlify/functions'

export function toV2(handler: Handler) {
  return async (req: Request): Promise<Response> => {
    const url = new URL(req.url)

    const headers: Record<string, string> = {}
    const multiValueHeaders: Record<string, string[]> = {}
    req.headers.forEach((value, key) => {
      headers[key] = value
      multiValueHeaders[key] = value.split(', ')
    })

    const queryStringParameters: Record<string, string> = {}
    const multiValueQueryStringParameters: Record<string, string[]> = {}
    url.searchParams.forEach((value, key) => {
      queryStringParameters[key] = value
      ;(multiValueQueryStringParameters[key] ??= []).push(value)
    })

    const hasBody = req.method !== 'GET' && req.method !== 'HEAD'
    const body = hasBody ? await req.text() : null

    const event: HandlerEvent = {
      rawUrl: req.url,
      rawQuery: url.search.replace(/^\?/, ''),
      path: url.pathname,
      httpMethod: req.method,
      headers,
      multiValueHeaders,
      queryStringParameters,
      multiValueQueryStringParameters,
      body: body || null,
      isBase64Encoded: false,
    }

    const result = (await handler(event, {} as HandlerContext, () => {})) as HandlerResponse | void
    if (!result) return new Response(null, { status: 204 })

    const out = new Headers()
    for (const [k, v] of Object.entries(result.headers ?? {})) out.set(k, String(v))
    for (const [k, values] of Object.entries(result.multiValueHeaders ?? {})) {
      for (const v of values) out.append(k, String(v))
    }

    const status = result.statusCode ?? 200
    const nullBody = status === 204 || status === 304 || req.method === 'HEAD'
    const responseBody = nullBody || result.body == null
      ? null
      : result.isBase64Encoded ? Buffer.from(result.body, 'base64') : result.body

    return new Response(responseBody, { status, headers: out })
  }
}
