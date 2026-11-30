const handler = require('../../api/notifications-retry');
const { createNetlifyHandler } = require('./_adapter');

exports.handler = createNetlifyHandler(handler);
