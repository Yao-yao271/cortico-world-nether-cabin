// Check the literal authority too. WHATWG normalizes aliases such as 127.1 and integer hosts.
export function loopbackHttp(value) {
  if (typeof value !== 'string' || /[\s\\\p{Cc}]/u.test(value) ||
      !/^http:\/\/(?:127\.0\.0\.1|localhost)(?::[0-9]{1,5})?(?:[/?#]|$)/i.test(value) ||
      !URL.canParse(value)) return null;
  const url = new URL(value);
  return url.port === '0' ? null : url;
}
