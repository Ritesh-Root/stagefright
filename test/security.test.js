import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { isAllowedRequest } from '../src/main/security.js';

const root = '/apps/stagefright';
const file = (p) => pathToFileURL(p).href;

test('allows only app files and local schemes', () => {
  assert.ok(isAllowedRequest(file('/apps/stagefright/dist/app.js'), root));
  assert.ok(isAllowedRequest('blob:file:///abc', root));
  assert.ok(isAllowedRequest('data:font/woff2;base64,AA', root));
  assert.ok(!isAllowedRequest('https://example.com/x.js', root));
  assert.ok(!isAllowedRequest(file('/etc/passwd'), root));
  assert.ok(!isAllowedRequest(file('/apps/stagefright-evil/x.js'), root));
  assert.ok(!isAllowedRequest('file:///apps/stagefright/../secret', root));
  assert.ok(!isAllowedRequest('not a url', root));
});
