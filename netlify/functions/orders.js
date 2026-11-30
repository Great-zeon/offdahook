const handler = require('../../api/orders');
const { createNetlifyHandler } = require('./_adapter');

exports.handler = createNetlifyHandler(handler);
