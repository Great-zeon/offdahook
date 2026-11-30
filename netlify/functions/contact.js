const handler = require('../../api/contact');
const { createNetlifyHandler } = require('./_adapter');

exports.handler = createNetlifyHandler(handler);
