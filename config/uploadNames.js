// F24 (24 Dec 2026): uploaded file names are read as UTF-8, everywhere.
// multer (2.x) reads the name in each upload as latin1 unless told otherwise, so "AI Bot – guide.pdf", a ₹ or a Hindi
// name was kept garbled ("â€“"). The server has ~37 upload setups; instead of the option on each, this sets the
// default once: any multer instance that didn't choose a charset reads names as UTF-8. It must be imported before any
// route file (index.js imports it first). Names saved before the fix: scripts/fixUploadNames.mjs.
import multer from 'multer';

const proto = Object.getPrototypeOf(multer({}));
const utf8 = (fn) => function patched(...args) {
  if (this.defParamCharset === 'latin1') this.defParamCharset = 'utf8'; // multer's own default; nobody here sets latin1
  return fn.apply(this, args);
};
if (typeof proto._makeMiddleware === 'function' && typeof proto.any === 'function') {
  proto._makeMiddleware = utf8(proto._makeMiddleware); // single / array / fields / none
  proto.any = utf8(proto.any);
} else {
  console.warn('[uploads] multer changed: file names may be read as latin1 again (config/uploadNames.js)');
}
