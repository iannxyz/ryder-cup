// Where scores are stored: a Firebase Realtime Database. Its address is not a secret; the key in the link is.
// On this Mac's test server (localhost) the page keeps using the test data.
globalThis.RC_DB = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? '' : 'https://golf-weekend-789a2-default-rtdb.firebaseio.com';
