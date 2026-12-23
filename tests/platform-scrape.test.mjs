import test from 'node:test'
import assert from 'node:assert/strict'
import { detectPlatform, parseSocialProfile } from '../netlify/functions/_shared/platformScrape.ts'

test('recognizes only supported profile hosts and paths', () => {
  assert.deepEqual(detectPlatform('https://www.tiktok.com/@artist'), { platform: 'tiktok', profileId: 'artist' })
  assert.deepEqual(detectPlatform('https://www.youtube.com/@artist'), { platform: 'youtube', profileId: '@artist' })
  assert.deepEqual(detectPlatform('https://open.spotify.com/artist/06HL4z0CvFAxyc27GXpf02'), { platform: 'spotify', profileId: '06HL4z0CvFAxyc27GXpf02' })
  assert.equal(detectPlatform('https://evil.example/?url=https://www.tiktok.com/@artist'), null)
  assert.equal(detectPlatform('https://www.tiktok.com/@artist/video/123'), null)
  assert.equal(detectPlatform('https://www.instagram.com/accounts/'), null)
})

test('reads visible counts without inventing missing metrics', () => {
  assert.deepEqual(parseSocialProfile('1.2M followers, 850 following, 23K likes'), {
    followers: 1200000, following: 850, likes: 23000, views: null,
  })
  assert.equal(parseSocialProfile('Log into Instagram').followers, null)
})
