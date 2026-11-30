const handler = require('../../api/products');
const { createNetlifyHandler } = require('./_adapter');

exports.handler = createNetlifyHandler(handler);
