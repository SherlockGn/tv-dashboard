/* 视频缩略图的 guid：相对 videos/ 的路径 → 确定性 uuid（md5 派生）。
 *
 * 前后端都要用同一套算法：
 *   - tools/videothumbs.js  按它把缩略图写到 videos/.thumb/<guid>.jpg
 *   - tools/serve.js        按它把每个视频的缩略图地址发给网页
 * 同一路径永远得到同一个 guid，所以查找是 O(1)：直接拼 .thumb/<guid>.jpg，不用索引文件。
 */
const crypto = require('crypto');

function videoGuid(rel) {
    const h = crypto.createHash('md5').update(rel.split('\\').join('/')).digest('hex');
    return h.slice(0, 8) + '-' + h.slice(8, 12) + '-5' + h.slice(13, 16) + '-' +
        ((parseInt(h[16], 16) & 3) | 8).toString(16) + h.slice(17, 20) + '-' + h.slice(20, 32);
}

module.exports = { videoGuid };
