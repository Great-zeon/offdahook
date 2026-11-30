const handler = require('../../api/checkout');
const { createNetlifyHandler } = require('./_adapter');

exports.handler = createNetlifyHandler(handler);
