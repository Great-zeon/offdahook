const handler = require('../../api/resend-webhook');
const { createNetlifyHandler } = require('./_adapter');

exports.handler = createNetlifyHandler(handler);
