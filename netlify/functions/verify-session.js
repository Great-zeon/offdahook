const handler = require('../../api/verify-session');
const { createNetlifyHandler } = require('./_adapter');

exports.handler = createNetlifyHandler(handler);
