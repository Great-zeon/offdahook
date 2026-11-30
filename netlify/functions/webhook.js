const handler = require('../../api/webhook');
const { createNetlifyHandler } = require('./_adapter');

exports.handler = createNetlifyHandler(handler);
