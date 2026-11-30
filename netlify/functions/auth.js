const handler = require('../../api/auth');
const { createNetlifyHandler } = require('./_adapter');

exports.handler = createNetlifyHandler(handler);
